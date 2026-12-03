import { NextResponse } from 'next/server'
import { isCronAuthorized } from '../../../../lib/cron-auth'
import { supabaseAdmin } from '../../../../lib/supabase-admin'
import { refreshXAccessToken } from '../../../../lib/x-token'
import { chunk, buildXLookupUrl, mapXMetrics, describeXFailure, X_LOOKUP_BATCH } from '../../../../lib/x-analytics'

// Triggered by Vercel Cron, daily. Fetches engagement data for posts that
// went DONE roughly 24h+ ago (giving LinkedIn's algorithm time to actually
// distribute the post before measuring it) and don't have analytics yet.
export async function GET(request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }

  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const { data: duePosts, error } = await supabaseAdmin
    .from('posts')
    .select('id, client_id, brand_id, linkedin_post_urn, linkedin_posted_at')
    .eq('posting_status', 'DONE')
    .eq('linkedin_posted', 'YES')
    .not('linkedin_post_urn', 'is', null)
    .lte('linkedin_posted_at', oneDayAgo)
    .limit(50) // batch size per run — avoid one cron invocation running too long

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const results = []
  for (const post of duePosts || []) {
    // Skip posts we already have analytics for (idempotent — safe to
    // re-run this job without duplicating work).
    const { data: existing } = await supabaseAdmin
      .from('post_analytics')
      .select('id')
      .eq('post_id', post.id)
      .eq('platform', 'linkedin')
      .maybeSingle()
    if (existing) continue

    try {
      const { data: account } = await supabaseAdmin
        .from('platform_accounts')
        .select('access_token')
        .eq('client_id', post.client_id)
        .eq('brand_id', post.brand_id)
        .eq('platform', 'linkedin')
        .maybeSingle()
      if (!account?.access_token) { results.push({ post_id: post.id, status: 'no_token' }); continue }

      const params = new URLSearchParams({
        q:      'entity',
        entity: post.linkedin_post_urn,
      })
      const res = await fetch(`https://api.linkedin.com/rest/memberCreatorPostAnalytics?${params}`, {
        headers: {
          Authorization:      `Bearer ${account.access_token}`,
          'LinkedIn-Version': '202506',
          'X-Restli-Protocol-Version': '2.0.0',
        },
      })

      if (!res.ok) { results.push({ post_id: post.id, status: 'api_error', code: res.status }); continue }
      const body = await res.json()

      // Response shape: an array of metric entries — map the ones we
      // actually store. Field names per LinkedIn's current documentation;
      // worth re-checking if this ever comes back empty for everyone at
      // once, since this is exactly the kind of thing that shifts.
      const metrics = {}
      for (const entry of body.elements || []) {
        if (entry.type === 'IMPRESSION')      metrics.impressions     = entry.value
        if (entry.type === 'UNIQUE_IMPRESSION') metrics.members_reached = entry.value
        if (entry.type === 'REACTION')        metrics.reactions       = entry.value
        if (entry.type === 'COMMENT')         metrics.comments        = entry.value
        if (entry.type === 'REPOST' || entry.type === 'SHARE') metrics.reposts = entry.value
        if (entry.type === 'LINK_CLICKS')     metrics.clicks          = entry.value
      }

      await supabaseAdmin.from('post_analytics').insert({
        post_id:   post.id,
        client_id: post.client_id,
        brand_id:  post.brand_id,
        platform:  'linkedin',
        ...metrics,
      })
      results.push({ post_id: post.id, status: 'fetched' })

    } catch (err) {
      results.push({ post_id: post.id, status: 'error', error: err.message })
    }
  }

  const xResults = await fetchXAnalytics(oneDayAgo)

  return NextResponse.json({ checked: duePosts?.length || 0, results, x: xResults })
}

// X: n8n stores each tweet's id on the post (posts.twitter_post_id). One lookup
// per connected account covers up to 100 tweets, using public_metrics.
async function fetchXAnalytics(oneDayAgo) {
  const out = []
  try {
    const { data: due, error } = await supabaseAdmin
      .from('posts')
      .select('id, client_id, brand_id, twitter_post_id')
      .eq('twitter_posted', 'YES')
      .not('twitter_post_id', 'is', null)
      .lte('twitter_posted_at', oneDayAgo)
      .order('twitter_posted_at', { ascending: false })
      .limit(100)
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
