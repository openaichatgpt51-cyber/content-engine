import { createSupabaseServerClient } from '../../../lib/supabase-server'
import { loadBrandContext } from '../../../lib/brand'
import { MULTI_BRAND_ENABLED } from '../../../lib/featureFlags'
import { scopeBrand } from '../../../lib/brand-scope'
import RefreshAnalyticsButton from '../../../components/RefreshAnalyticsButton'

export default async function AnalyticsPage() {
  const supabase = await createSupabaseServerClient()

  const { data: { session } } = await supabase.auth.getSession()
  const ctx = session ? await loadBrandContext(supabase, session.user.id) : { activeBrandId: null }
  const { data: rows } = await scopeBrand(supabase
    .from('post_analytics')
    .select('*, posts(topic, linkedin_posted_at)'), MULTI_BRAND_ENABLED ? ctx.activeBrandId : null)
    .order('fetched_at', { ascending: false })
    .limit(100)

  const posts = rows || []
  const PLATFORMS = [
    { key: 'linkedin', label: 'LinkedIn' },
    { key: 'twitter',  label: 'X' },
  ]
  const byPlatform = PLATFORMS
    .map(pl => ({ ...pl, rows: posts.filter(p => p.platform === pl.key) }))
    .filter(pl => pl.rows.length > 0)

  return (
    <div style={{ padding: '32px 40px', maxWidth: 900 }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: 4 }}>Analytics</h1>
      <p style={{ color: 'var(--ink-20)', fontSize: '0.875rem', marginBottom: 28 }}>
        LinkedIn and X engagement — data appears roughly 24h after a post publishes.
      </p>

      <RefreshAnalyticsButton />

      {posts.length === 0 ? (
        <div style={{
          padding: '48px 24px', textAlign: 'center', background: 'var(--white)',
          border: '1px solid var(--fog-60)', borderRadius: 'var(--radius-lg)',
        }}>
          <p style={{ color: 'var(--ink-40)', fontSize: '0.875rem' }}>
            No data yet — check back once a few posts have been live for at least a day.
          </p>
        </div>
      ) : (
        <>
          {byPlatform.map(pl => <PlatformSection key={pl.key} label={pl.label} rows={pl.rows} />)}
        </>
      )}
    </div>
  )
}

function StatCard({ label, value }) {
  return (
    <div style={{
      flex: 1, padding: '18px 20px', background: 'var(--white)',
      border: '1px solid var(--fog-60)', borderRadius: 'var(--radius-lg)',
    }}>
      <div style={{ fontSize: '1.5rem', fontWeight: 700, fontFamily: 'var(--font-display)' }}>{value}</div>
      <div style={{ fontSize: '0.8125rem', color: 'var(--ink-40)', marginTop: 2 }}>{label}</div>
    </div>
  )
}

function PlatformSection({ label, rows }) {
  const engagement = p => (p.reactions || 0) + (p.comments || 0) + (p.reposts || 0)
  const totalImpressions = rows.reduce((sum, p) => sum + (p.impressions || 0), 0)
  const totalEngagement  = rows.reduce((sum, p) => sum + engagement(p), 0)
  const avgEngagementRate = totalImpressions > 0 ? ((totalEngagement / totalImpressions) * 100).toFixed(1) : '—'
  const topPosts = [...rows].sort((a, b) => engagement(b) - engagement(a)).slice(0, 5)

  return (
    <section style={{ marginBottom: 36 }}>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.125rem', marginBottom: 12 }}>{label}</h2>
      <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
        <StatCard label="Total impressions" value={totalImpressions.toLocaleString()} />
        <StatCard label="Total engagement" value={totalEngagement.toLocaleString()} />
        <StatCard label="Avg. engagement rate" value={`${avgEngagementRate}%`} />
      </div>
      <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 10 }}>Top performing posts</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {topPosts.map(p => (
          <div key={p.id} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '14px 18px', background: 'var(--white)', border: '1px solid var(--fog-60)',
            borderRadius: 'var(--radius-md)',
          }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{p.posts?.topic || 'Untitled'}</span>
            <span style={{ fontSize: '0.8125rem', color: 'var(--ink-40)' }}>
              {p.reactions || 0} {label === 'X' ? 'likes' : 'reactions'} · {p.comments || 0} {label === 'X' ? 'replies' : 'comments'} · {p.impressions || 0} impressions
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
