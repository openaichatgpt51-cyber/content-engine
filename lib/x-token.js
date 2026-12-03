import { supabaseAdmin } from './supabase-admin'

// Swap a stored X refresh token for a fresh access token. X access tokens last
// about two hours and rotate the refresh token on every use, so both are saved.
// Returns { access_token } or { error, status }. A rejected refresh token flags
// the account (token_valid=false) so the dashboard can ask for a reconnect.
export async function refreshXAccessToken(acct) {
  if (!acct?.refresh_token) {
    return { error: 'No refresh token stored — reconnect X in Settings', status: 409 }
  }
  const basic = Buffer.from(`${process.env.TWITTER_CLIENT_ID}:${process.env.TWITTER_CLIENT_SECRET}`).toString('base64')
  const res = await fetch('https://api.twitter.com/2/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${basic}` },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: acct.refresh_token }),
  })
  const data = await res.json().catch(() => ({}))

  if (!res.ok || !data.access_token) {
    console.error('X token refresh failed:', res.status, JSON.stringify(data).slice(0, 300))
    if (res.status === 400 || res.status === 401) {
      await supabaseAdmin.from('platform_accounts').update({ token_valid: false, updated_at: new Date().toISOString() }).eq('id', acct.id)
    }
    return { error: 'X refused the token refresh — reconnect X in Settings', status: 502 }
  }

  await supabaseAdmin.from('platform_accounts').update({
    access_token:  data.access_token,
    refresh_token: data.refresh_token || acct.refresh_token,
    token_valid:   true,
    updated_at:    new Date().toISOString(),
  }).eq('id', acct.id)

  return { access_token: data.access_token }
}
