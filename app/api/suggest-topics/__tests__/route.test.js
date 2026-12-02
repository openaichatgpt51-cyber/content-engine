import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { session: { user: { id: 'u1' } }, profile: { company_description: 'A clinic', target_audience: 'Patients', tone: '', topics_to_avoid: '' }, limited: null }

vi.mock('../../../../lib/rate-limit', () => ({ rateLimit: async () => state.limited }))
vi.mock('../../../../lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getSession: async () => ({ data: { session: state.session } }) } }),
}))
vi.mock('../../../../lib/brand', () => ({ resolveActiveBrandId: async () => 'b1' }))
vi.mock('../../../../lib/supabase-admin', () => ({
  supabaseAdmin: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.profile }) }) }) }) },
}))

import { POST } from '../route'

const T = n => `Topic number ${n} about exercise and blood pressure`
const call = body => POST({ json: async () => body })
const openai = content => vi.fn(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content } }] }) }))

beforeEach(() => {
  state.session = { user: { id: 'u1' } }
  state.limited = null
  state.profile = { company_description: 'A clinic', target_audience: 'Patients', tone: '', topics_to_avoid: '' }
})

describe('POST /api/suggest-topics', () => {
  it('401 when signed out', async () => {
    state.session = null
    expect((await call({ platform: 'LinkedIn' })).status).toBe(401)
  })
  it('returns the rate limiter response when limited', async () => {
    state.limited = new Response('slow down', { status: 429 })
    expect((await call({ platform: 'LinkedIn' })).status).toBe(429)
  })
  it('400 for an unknown platform', async () => {
    expect((await call({ platform: 'MySpace' })).status).toBe(400)
  })
  it('400 with a code when the brand profile is incomplete', async () => {
    state.profile = { company_description: '', target_audience: '' }
    const res = await call({ platform: 'LinkedIn' })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('BRAND_PROFILE_INCOMPLETE')
  })
  it('returns every topic when the model answers with a keyed object (regression)', async () => {
    global.fetch = openai(JSON.stringify({ topic1: T(1), topic2: T(2), topic3: T(3) }))
    const res = await call({ platform: 'LinkedIn', count: 5 })
    expect((await res.json()).topics).toHaveLength(3)
  })
  it('returns topics for the {"topics": [...]} shape', async () => {
    global.fetch = openai(JSON.stringify({ topics: [T(1), T(2)] }))
    expect((await (await call({ platform: 'Twitter', count: 2 })).json()).topics).toHaveLength(2)
  })
  it('never returns more than requested, and clamps count to 10', async () => {
    global.fetch = openai(JSON.stringify({ topics: Array.from({ length: 15 }, (_, i) => T(i)) }))
    expect((await (await call({ platform: 'LinkedIn', count: 99 })).json()).topics).toHaveLength(10)
    expect((await (await call({ platform: 'LinkedIn', count: 3 })).json()).topics).toHaveLength(3)
  })
  it('sends the typed topics and the count to the model', async () => {
    global.fetch = openai(JSON.stringify({ topics: [T(1)] }))
    await call({ platform: 'LinkedIn', count: 4, existing: 'Exercise and blood pressure' })
    const sent = JSON.parse(global.fetch.mock.calls[0][1].body).messages[0].content
    expect(sent).toContain('- Exercise and blood pressure')
    expect(sent).toContain('Suggest 4 distinct')
  })
  it('502 when OpenAI errors', async () => {
    global.fetch = vi.fn(async () => ({ ok: false, text: async () => 'boom' }))
    expect((await call({ platform: 'LinkedIn' })).status).toBe(502)
  })
  it('502 when the answer is not JSON or has no usable topics', async () => {
    global.fetch = openai('not json')
    expect((await call({ platform: 'LinkedIn' })).status).toBe(502)
    global.fetch = openai(JSON.stringify({ topics: ['short'] }))
    expect((await call({ platform: 'LinkedIn' })).status).toBe(502)
  })
})
