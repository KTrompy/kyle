import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useStore } from '../store'
import { haptic } from '../feel'

type Status = { connected: boolean; email?: string; lastSync?: string; error?: string }
const ago = (iso?: string) => { if (!iso) return 'not yet'; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago` }

export function GoogleSync() {
  const { syncGoogle, reload } = useStore()
  const [st, setSt] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('')
  const call = async (action: string, extra = {}) => { const { data, error } = await supabase.functions.invoke('gcal', { body: { action, ...extra } }); if (error) { let m = error.message; try { m = (await (error as any).context.json()).error || m } catch { } throw new Error(m) } return data }
  const refresh = () => call('status').then(setSt).catch(() => setSt({ connected: false }))
  useEffect(() => {
    refresh()
    const q = new URLSearchParams(location.search).get('gcal')
    if (q) { setMsg(q === 'ok' ? '✓ Google Calendar connected. Your events are syncing both ways.' : q === 'secret' ? 'Google rejected the client secret saved in Supabase (GOOGLE_CLIENT_SECRET). Copy it again from Google Cloud → Credentials, save it in Supabase, then Connect again.' : 'Google sign-in didn’t finish. Try Connect again.'); history.replaceState(null, '', location.pathname + location.hash); if (q === 'ok') { haptic('success'); reload() } }
  }, [])
  const run = async (f: () => Promise<any>) => { setBusy(true); setMsg(''); try { await f() } catch (e: any) { setMsg(e.message || String(e)) } setBusy(false); refresh() }
  return <div className="card"><h2>Google Calendar</h2>
    {!st ? <div className="tiny sub">Checking…</div> : !st.connected ? <>
      <p className="small sub" style={{ marginTop: 0 }}>Two-way sync with your main Google Calendar. Google events show up here and you can move, resize or edit them. Events you add here go to Google too.</p>
      <button className="btn primary sm" disabled={busy} onClick={() => run(async () => { const { url } = await call('start'); location.href = url })}>Connect Google Calendar</button>
    </> : <>
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="small">✓ Connected{st.email ? ` as ${st.email}` : ''}<div className="tiny sub">Last synced {ago(st.lastSync)}. Syncs every few minutes.</div></span>
        <span className="row" style={{ gap: 8 }}>
          <button className="btn sm" disabled={busy} onClick={() => run(async () => { const r = await syncGoogle(); setMsg(r ? `Synced. ${r.pulled} from Google, ${r.pushed} sent to Google${r.removed ? `, ${r.removed} removed` : ''}.` : 'Synced.') })}>Sync now</button>
          <button className="btn ghost sm" disabled={busy} onClick={() => { if (confirm('Disconnect Google Calendar? Google events disappear from Kyle; your own events stay here.')) run(async () => { await call('disconnect'); await reload() }) }}>Disconnect</button>
        </span>
      </div>
      {st.error && <div className="tiny" style={{ color: 'var(--warn)', marginTop: 6 }}>Last sync problem: {st.error}</div>}
    </>}
    {msg && <div className="tiny sub" style={{ marginTop: 8 }}>{msg}</div>}
  </div>
}
