// How many topics a campaign needs to cover a period, and how to ask for them.
export const MAX_TOPICS = 30
export const WEEK_OPTIONS = [1, 2, 4, 8]
export const PER_WEEK_OPTIONS = [1, 2, 3, 5, 7]
export const BATCH = 10

export function campaignTarget(weeks, perWeek) {
  const t = Math.round(Number(weeks) * Number(perWeek))
  if (!Number.isFinite(t) || t < 1) return 1
  return Math.min(MAX_TOPICS, t)
}

// Batch sizes (each <= BATCH) needed to top up from `have` topics to `target`.
export function batchSizes(have, target) {
  let need = Math.max(0, target - have)
  const out = []
  while (need > 0) { const n = Math.min(BATCH, need); out.push(n); need -= n }
  return out
}
