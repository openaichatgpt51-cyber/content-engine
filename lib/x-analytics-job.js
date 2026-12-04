import { supabaseAdmin } from './supabase-admin'
import { refreshXAccessToken } from './x-token'
import { chunk, buildXLookupUrl, mapXMetrics, describeXFailure, X_LOOKUP_BATCH } from './x-analytics'

// X: n8n stores each tweet's id on the post (posts.twitter_post_id). One lookup
// per connected account covers up to 100 tweets, using public_metrics.
export async function fetchXAnalytics({ olderThan, clientId = null }) {
  const out = []
  try {
    let query = supabaseAdmin
      .from('posts')
      .select('id, client_id, brand_id, twitter_post_id')
      .eq('twitter_posted', 'YES')
      .not('twitter_post_id', 'is', null)
      .lte('twitter_posted_at', olderThan)
      .order('twitter_posted_at', { ascending: false })
      .limit(100)
    if (clientId) query = query.eq('client_id', clientId)
    const { data: due, error } = await query
    if (error) return [{ status: 'query_error', error: error.message }]
    if (!due?.length) return out

    const { data: done } = await supabaseAdmin
      .from('post_analytics').select('post_id')
      .eq('platform', 'twitter').in('post_id', due.map(p => p.id))
    const have = new Set((done || []).map(r => r.post_id))
    const todo = due.filter(p => !have.has(p.id))

    // group by account so the token is refreshed once per brand
    const groups = new Map()
    for (const p of todo) {
      const key = `${p.client_id}:${p.brand_id}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(p)
    }

    for (const posts of groups.values()) {
      const { client_id, brand_id } = posts[0]
      const { data: acct } = await supabaseAdmin
        .from('platform_accounts').select('id, access_token, refresh_token')
        .eq('client_id', client_id).eq('brand_id', brand_id).eq('platform', 'twitter').maybeSingle()
      if (!acct) { posts.forEach(p => out.push({ post_id: p.id, status: 'no_account' })); continue }

      const tok = await refreshXAccessToken(acct)
      if (!tok.access_token) { posts.forEach(p => out.push({ post_id: p.id, status: 'token_error' })); continue }

      for (const batch of chunk(posts, X_LOOKUP_BATCH)) {
        const url = buildXLookupUrl(batch.map(p => p.twitter_post_id))
        if (!url) continue
        const res = await fetch(url, { headers: { Authorization: `Bearer ${tok.access_token}` } })
        if (!res.ok) { batch.forEach(p => out.push({ post_id: p.id, status: describeXFailure(res.status) })); continue }
        const body = await res.json().catch(() => ({}))
        const byId = Object.fromEntries((body.data || []).map(t => [t.id, t]))
        for (const p of batch) {
          const metrics = mapXMetrics(byId[p.twitter_post_id])
          if (!metrics) { out.push({ post_id: p.id, status: 'not_returned' }); continue }
          const { error: insErr } = await supabaseAdmin.from('post_analytics').insert({
            post_id: p.id, client_id: p.client_id, brand_id: p.brand_id, platform: 'twitter', ...metrics,
          })
          out.push({ post_id: p.id, status: insErr ? 'insert_error' : 'fetched', ...(insErr ? { error: insErr.message } : {}) })
        }
      }
    }
  } catch (err) {
    out.push({ status: 'error', error: err.message })
  }
  return out
}
