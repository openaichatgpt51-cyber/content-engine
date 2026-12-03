import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = { session: { user: { id: 'u1' } } }
vi.mock('../../../../../lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getSession: async () => ({ data: { session: state.session } }) } }),
}))

import { GET } from '../route'

const req = () => ({ url: 'https://app.example/api/auth/tiktok?redirect=/dashboard/settings', headers: new Headers() })

beforeEach(() => {
  state.session = { user: { id: 'u1' } }
  process.env.NEXT_PUBLIC_APP_URL = 'https://app.example'
  process.env.TIKTOK_CLIENT_KEY = 'ck'
  process.env.TIKTOK_CLIENT_SECRET = 'cs'
})

describe('GET /api/auth/tiktok', () => {
  it('sends signed-out users to login', async () => {
    state.session = null
    const res = await GET(req())
    expect(res.headers.get('location')).toBe('https://app.example/login')
  })
  it('does not send anyone to TikTok when credentials are missing', async () => {
    delete process.env.TIKTOK_CLIENT_KEY
    const res = await GET(req())
    expect(res.headers.get('location')).toContain('/dashboard/settings?error=tiktok_not_configured')
  })
  it('redirects to TikTok with a state cookie when configured', async () => {
    const res = await GET(req())
    const loc = new URL(res.headers.get('location'))
    expect(loc.origin + loc.pathname).toBe('https://www.tiktok.com/v2/auth/authorize/')
    expect(loc.searchParams.get('client_key')).toBe('ck')
    expect(loc.searchParams.get('redirect_uri')).toBe('https://app.example/api/auth/tiktok/callback')
    expect(res.headers.get('set-cookie')).toContain('oauth_state_tiktok=')
  })
})
