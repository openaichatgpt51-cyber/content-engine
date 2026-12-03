import { describe, it, expect, vi, beforeEach } from 'vitest'

// A tiny chainable stand-in for the Supabase query builder. Every filter call
// returns the builder; awaiting it (or maybeSingle) yields the canned result.
const db = { tables: {}, inserts: [], authorised: true }
function builder(table) {
  const result = () => ({ data: db.tables[table] ?? [], error: null })
  const b = {}
  for (const m of ['select', 'eq', 'not', 'lte', 'order', 'limit', 'in']) b[m] = () => b
  b.maybeSingle = async () => ({ data: (db.tables[table] || [])[0] ?? null, error: null })
  b.insert = async row => { db.inserts.push({ table, row }); return { error: null } }
  b.then = (res, rej) => Promise.resolve(result()).then(res, rej)
  return b
}
vi.mock('../../../../../lib/cron-auth', () => ({ isCronAuthorized: () => db.authorised }))
vi.mock('../../../../../lib/supabase-admin', () => ({ supabaseAdmin: { from: t => builder(t) } }))
vi.mock('../../../../../lib/x-token', () => ({ refreshXAccessToken: vi.fn(async () => ({ access_token: 'tok' })) }))

import { GET } from '../route'
import { refreshXAccessToken } from '../../../../../lib/x-token'

beforeEach(() => {
  db.authorised = true
  db.inserts = []
  db.tables = { posts: [], post_analytics: [], platform_accounts: [] }
  vi.mocked(refreshXAccessToken).mockClear()
})

describe('GET /api/cron/fetch-analytics (X branch)', () => {
  it('401 without the cron secret', async () => {
    db.authorised = false
    expect((await GET({ headers: new Headers() })).status).toBe(401)
  })

  it('stores likes, replies, reposts+quotes and impressions for a due tweet', async () => {
    // the mock returns this row to the LinkedIn query too; only the X assertions matter here
    db.tables.posts = [{ id: 'p1', client_id: 'c1', brand_id: 'b1', twitter_post_id: '111', linkedin_post_urn: null }]
    db.tables.platform_accounts = [{ id: 'a1', access_token: 'old', refresh_token: 'r' }]
    global.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ data: [{ id: '111', public_metrics: { impression_count: 500, like_count: 9, reply_count: 2, retweet_count: 3, quote_count: 1 } }] }) }))

    const res = await GET({ headers: new Headers() })
    const body = await res.json()

    const row = db.inserts.find(i => i.table === 'post_analytics' && i.row.platform === 'twitter')
    expect(row.row).toMatchObject({ post_id: 'p1', client_id: 'c1', brand_id: 'b1', impressions: 500, reactions: 9, comments: 2, reposts: 4 })
    expect(body.x).toEqual([{ post_id: 'p1', status: 'fetched' }])
    expect(global.fetch.mock.calls.some(c => String(c[0]).startsWith('https://api.twitter.com/2/tweets?ids=111'))).toBe(true)
  })

  it('records a reason and inserts nothing when X refuses the lookup', async () => {
    db.tables.posts = [{ id: 'p1', client_id: 'c1', brand_id: 'b1', twitter_post_id: '111' }]
    db.tables.platform_accounts = [{ id: 'a1', access_token: 'old', refresh_token: 'r' }]
    global.fetch = vi.fn(async () => ({ ok: false, status: 402, json: async () => ({}) }))
    const body = await (await GET({ headers: new Headers() })).json()
    expect(body.x).toEqual([{ post_id: 'p1', status: 'no_credits' }])
    expect(db.inserts.filter(i => i.row.platform === 'twitter')).toHaveLength(0)
  })

  it('skips tweets that already have analytics', async () => {
    db.tables.posts = [{ id: 'p1', client_id: 'c1', brand_id: 'b1', twitter_post_id: '111' }]
    db.tables.post_analytics = [{ post_id: 'p1' }]
    global.fetch = vi.fn()
    const body = await (await GET({ headers: new Headers() })).json()
    expect(body.x).toEqual([])
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
