import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '../../../../lib/supabase-server'
import { createState, setStateCookie } from '../../../../lib/oauth-state'
import { buildTikTokAuthUrl, tiktokRedirectUri, tiktokConfigured } from '../../../../lib/tiktok'

export async function GET(request) {
  const supabase = await createSupabaseServerClient()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return NextResponse.redirect(new URL('/login', request.url))

  // Without credentials TikTok shows an unhelpful "client_key" error, so stop here.
  if (!tiktokConfigured()) {
    return NextResponse.redirect(new URL('/dashboard/settings?error=tiktok_not_configured', request.url))
  }

  const { searchParams } = new URL(request.url)
  const { nonce, state } = createState(searchParams.get('redirect'))

  const response = NextResponse.redirect(buildTikTokAuthUrl({
    clientKey:   process.env.TIKTOK_CLIENT_KEY,
    redirectUri: tiktokRedirectUri(),
    state,
  }))
  setStateCookie(response, 'tiktok', nonce)
  return response
}
