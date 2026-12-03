// OpenAI's json_object mode forces a JSON *object*, so the model may answer
// {"topics":[...]}, {"topic1":"..","topic2":".."}, a bare array, or a string.
// Collect every topic from any of those shapes, never just the first value.
function collect(v, out) {
  if (v == null) return
  if (typeof v === 'string') { out.push(...v.split('\n')); return }
  if (Array.isArray(v)) { v.forEach(x => collect(x, out)); return }
  if (typeof v === 'object') {
    if (typeof v.topic === 'string') { out.push(v.topic); return }
    if (typeof v.title === 'string') { out.push(v.title); return }
    Object.values(v).forEach(x => collect(x, out))
  }
}

export function parseTopics(raw) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
  const out = []
  collect(parsed, out)
  const seen = new Set()
  return out
    .map(t => String(t).replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(t => t.length > 12)
    .filter(t => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
}
