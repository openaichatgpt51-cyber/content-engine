import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { session: { user: { id: 'u1' } }, results: [] }
vi.mock('../../../../../lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getSession: async () => ({ data: { session: state.session } }) } }),
}))
vi.mock('../../../../../lib/x-analytics-job', () => ({ fetchXAnalytics: vi.fn(async () => state.results) }))

import { POST } from '../route'
import { fetchXAnalytics } from '../../../../../lib/x-analytics-job'

beforeEach(() => { state.session = { user: { id: 'u1' } }; state.results = []; vi.mocked(fetchXAnalytics).mockClear() })

describe('POST /api/analytics/refresh', () => {
  it('401 when signed out and does not touch X', async () => {
    state.session = null
    expect((await POST()).status).toBe(401)
    expect(fetchXAnalytics).not.toHaveBeenCalled()
  })
  it('only measures the signed-in user\'s posts, with no 24h wait', async () => {
    await POST()
    const arg = vi.mocked(fetchXAnalytics).mock.calls[0][0]
    expect(arg.clientId).toBe('u1')
    expect(new Date(arg.olderThan).getTime()).toBeLessThanOrEqual(Date.now())
  })
  it('reports why nothing was fetched', async () => {
    state.results = [{ post_id: 'p1', status: 'plan_forbids_reads' }]
    const body = await (await POST()).json()
    expect(body.fetched).toBe(0)
    expect(body.problems[0]).toMatch(/plan does not allow/i)
  })
})
