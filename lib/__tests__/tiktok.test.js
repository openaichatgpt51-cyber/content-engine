import { describe, it, expect } from 'vitest'
import { buildTikTokAuthUrl, buildTikTokTokenBody, buildTikTokRefreshBody, parseTikTokToken, TIKTOK_SCOPES } from '../tiktok'

describe('buildTikTokAuthUrl', () => {
  it('uses client_key, comma scopes and the v2 authorize endpoint', () => {
    const url = new URL(buildTikTokAuthUrl({ clientKey: 'ck', redirectUri: 'https://app.example/cb', state: 's1' }))
    expect(url.origin + url.pathname).toBe('https://www.tiktok.com/v2/auth/authorize/')
    expect(url.searchParams.get('client_key')).toBe('ck')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.example/cb')
    expect(url.searchParams.get('state')).toBe('s1')
    expect(url.searchParams.get('scope')).toBe(TIKTOK_SCOPES)
    expect(url.searchParams.has('client_id')).toBe(false)
  })
  it('requests posting permission', () => {
    expect(TIKTOK_SCOPES.split(',')).toContain('video.publish')
  })
})

describe('token request bodies', () => {
  it('authorization_code exchange carries key, secret, code and redirect', () => {
    const b = buildTikTokTokenBody({ code: 'c', clientKey: 'ck', clientSecret: 'cs', redirectUri: 'r' })
    expect(Object.fromEntries(b)).toEqual({ client_key: 'ck', client_secret: 'cs', code: 'c', grant_type: 'authorization_code', redirect_uri: 'r' })
  })
  it('refresh uses the refresh_token grant', () => {
    const b = buildTikTokRefreshBody({ refreshToken: 'rt', clientKey: 'ck', clientSecret: 'cs' })
    expect(Object.fromEntries(b)).toEqual({ client_key: 'ck', client_secret: 'cs', grant_type: 'refresh_token', refresh_token: 'rt' })
  })
})

describe('parseTikTokToken', () => {
  it('accepts a full response and detects posting permission', () => {
    const r = parseTikTokToken({ access_token: 'a', refresh_token: 'r', open_id: 'o', scope: 'user.info.basic,video.publish' })
    expect(r).toMatchObject({ ok: true, accessToken: 'a', refreshToken: 'r', openId: 'o', canPublish: true })
  })
  it('flags a connection granted without posting permission', () => {
    expect(parseTikTokToken({ access_token: 'a', open_id: 'o', scope: 'user.info.basic' }).canPublish).toBe(false)
  })
  it('rejects error bodies returned with HTTP 200', () => {
    expect(parseTikTokToken({ error: 'invalid_grant', error_description: 'Redirect_uri is not matched' }))
      .toEqual({ ok: false, reason: 'Redirect_uri is not matched' })
    expect(parseTikTokToken(undefined).ok).toBe(false)
    expect(parseTikTokToken({ access_token: 'a' }).ok).toBe(false)
  })
})
