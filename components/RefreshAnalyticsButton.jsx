'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function RefreshAnalyticsButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg]   = useState(null)

  async function run() {
    setBusy(true); setMsg(null)
    try {
      const res  = await fetch('/api/analytics/refresh', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setMsg({ ok: false, text: data.error || 'Could not fetch analytics.' }); return }
      if (data.checked === 0) setMsg({ ok: true, text: 'No X posts are waiting to be measured.' })
      else if (data.problems?.length) setMsg({ ok: false, text: `${data.fetched} of ${data.checked} fetched. ${data.problems.join(' ')}` })
      else setMsg({ ok: true, text: `Fetched X numbers for ${data.fetched} post${data.fetched === 1 ? '' : 's'}.` })
      router.refresh()
    } catch {
      setMsg({ ok: false, text: 'Could not reach the server.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ marginBottom: 20 }}>
      <button onClick={run} disabled={busy} style={{
        padding: '8px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--fog-60)',
        background: 'var(--white)', cursor: busy ? 'default' : 'pointer', fontSize: '0.8125rem', fontWeight: 600,
      }}>
        {busy ? 'Fetching…' : 'Fetch X numbers now'}
      </button>
      {msg && (
        <p style={{ marginTop: 8, fontSize: '0.8125rem', color: msg.ok ? 'var(--ink-40)' : 'var(--failed)' }}>{msg.text}</p>
      )}
    </div>
  )
}
