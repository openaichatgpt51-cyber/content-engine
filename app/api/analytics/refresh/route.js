import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '../../../../lib/supabase-server'
import { fetchXAnalytics } from '../../../../lib/x-analytics-job'
import { summariseXResults } from '../../../../lib/x-analytics'

// "Fetch latest now" on the Analytics page. Runs the X lookup for the signed-in
// user's own posts immediately (no 24h wait) and says what happened, so an empty
// page is never a mystery.
export async function POST() {
  const supabase = await createSupabaseServerClient()
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const results = await fetchXAnalytics({ olderThan: new Date().toISOString(), clientId: session.user.id })
  return NextResponse.json(summariseXResults(results))
}
