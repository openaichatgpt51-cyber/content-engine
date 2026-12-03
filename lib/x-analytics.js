// X (Twitter) analytics helpers: pure functions so they can be unit tested
// without network or database access.

export const X_LOOKUP_BATCH = 100 // X allows up to 100 ids per /2/tweets lookup

export function chunk(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

export function buildXLookupUrl(ids) {
  const clean = [...new Set((ids || []).map(String).filter(id => /^\d+$/.test(id)))]
  if (!clean.length) return null
  return `https://api.twitter.com/2/tweets?ids=${clean.join(',')}&tweet.fields=public_metrics`
}

// Map one tweet's public_metrics onto the columns post_analytics already uses
// for LinkedIn: reactions = likes, comments = replies, reposts = reposts + quotes.
// X does not report link clicks in public_metrics, so clicks stays unset.
export function mapXMetrics(tweet) {
  const m = tweet?.public_metrics
  if (!m) return null
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)
  return {
    impressions: num(m.impression_count),
    reactions:   num(m.like_count),
    comments:    num(m.reply_count),
    reposts:     num(m.retweet_count) + num(m.quote_count),
  }
}

// Human message for a failed X lookup, used in the cron result.
export function describeXFailure(status) {
  if (status === 401) return 'token_expired'
  if (status === 402) return 'no_credits'
  if (status === 403) return 'plan_forbids_reads'
  if (status === 429) return 'rate_limited'
  return `http_${status}`
}
