// TikTok Login Kit (OAuth v2) helpers. Pure functions so they can be tested
// without network access. TikTok names the app id "client_key", separates
// scopes with commas, and does not use PKCE for web apps.

export const TIKTOK_AUTH_URL  = 'https://www.tiktok.com/v2/auth/authorize/'
export const TIKTOK_TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/'
export const TIKTOK_SCOPES    = 'user.info.basic,video.publish'

export function tiktokRedirectUri() {
  return `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/tiktok/callback`
}

export function tiktokConfigured() {
  return Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET)
}

export function buildTikTokAuthUrl({ clientKey, redirectUri, state }) {
  const params = new URLSearchParams({
    client_key:    clientKey,
    scope:         TIKTOK_SCOPES,
    response_type: 'code',
    redirect_uri:  redirectUri,
    state,
  })
  return `${TIKTOK_AUTH_URL}?${params}`
}

export function buildTikTokTokenBody({ code, clientKey, clientSecret, redirectUri }) {
  return new URLSearchParams({
    client_key:    clientKey,
    client_secret: clientSecret,
    code,
    grant_type:    'authorization_code',
    redirect_uri:  redirectUri,
  })
}

export function buildTikTokRefreshBody({ refreshToken, clientKey, clientSecret }) {
  return new URLSearchParams({
    client_key:    clientKey,
    client_secret: clientSecret,
    grant_type:    'refresh_token',
    refresh_token: refreshToken,
  })
}

// TikTok returns HTTP 200 with an "error" field on some failures, so success
// means an access_token AND an open_id, and the scope list includes posting.
export function parseTikTokToken(data) {
  if (!data?.access_token || !data?.open_id) {
    return { ok: false, reason: data?.error_description || data?.error || 'no_access_token' }
  }
  const scopes = String(data.scope || '').split(',').map(s => s.trim()).filter(Boolean)
  return {
    ok: true,
    accessToken:  data.access_token,
    refreshToken: data.refresh_token || null,
    openId:       data.open_id,
    canPublish:   scopes.includes('video.publish'),
  }
}
