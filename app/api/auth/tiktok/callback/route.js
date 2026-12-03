import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '../../../../../lib/supabase-server'
import { readState, stateFailure, clearStateCookie } from '../../../../../lib/oauth-state'
import { resolveActiveBrandId } from '../../../../../lib/brand'
import { buildTikTokTokenBody, parseTikTokToken, tiktokRedirectUri, TIKTOK_TOKEN_URL } from '../../../../../lib/tiktok'

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const { ok: stateOk, redirect } = readState(request, 'tiktok')
  if (!stateOk) return stateFailure(request, 'tiktok')

  const fail = reason => {
    const res = NextResponse.redirect(new URL(`${redirect}?error=${reason}`, request.url))
    clearStateCookie(res, 'tiktok')
    return res
  }
  if (!code) return fail('tiktok_denied')

  try {
    const tokenRes = await fetch(TIKTOK_TOKEN_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
      body: buildTikTokTokenBody({
        code,
        clientKey:    process.env.TIKTOK_CLIENT_KEY,
        clientSecret: process.env.TIKTOK_CLIENT_SECRET,
        redirectUri:  tiktokRedirectUri(),
      }),
    })
    const token = parseTikTokToken(await tokenRes.json().catch(() => ({})))
    if (!token.ok) throw new Error(`TikTok token exchange failed: ${token.reason}`)
    // Connecting without posting permission would look connected but never post.
    if (!token.canPublish) return fail('tiktok_missing_permission')

    const supabase = await createSupabaseServerClient()
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) throw new Error('No session')
    const brandId = await resolveActiveBrandId(supabase, session.user.id)
    if (!brandId) throw new Error('No brand found for this account')

    await supabase.from('platform_accounts').upsert({
      client_id:     session.user.id,
      brand_id:      brandId,
      platform:      'tiktok',
      account_id:    token.openId,
      access_token:  token.accessToken,
      refresh_token: token.refreshToken,
      token_valid:   true,
      updated_at:    new Date().toISOString(),
    }, { onConflict: 'brand_id,platform' })

    const res = NextResponse.redirect(new URL(`${redirect}?connected=tiktok`, request.url))
    clearStateCookie(res, 'tiktok')
    return res
  } catch (err) {
    console.error('TikTok OAuth error:', err)
    return fail('tiktok_failed')
  }
}
