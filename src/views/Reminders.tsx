import { useEffect, useState } from 'react'
import { useStore, REMINDER_DEFAULTS, Reminders as R } from '../store'
import { disablePush, enablePush, pushState, testPush } from '../push'
import { haptic } from '../feel'

export function Reminders() {
  const { settings, saveSettings } = useStore()
  const r = { ...REMINDER_DEFAULTS, ...(settings.reminders || {}) }
  const set = (p: Partial<R>) => saveSettings({ reminders: { ...r, ...p } })
  const [state, setState] = useState<Awaited<ReturnType<typeof pushState>> | null>(null)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')) }, [])
  const run = async (f: () => Promise<any>, ok: string) => { setBusy(true); setMsg(''); try { await f(); setMsg(ok); haptic('success') } catch (e: any) { setMsg(e.message || String(e)) } setBusy(false); setState(await pushState()) }
  const Time = ({ k, label, hint }: { k: 'training' | 'trainingNudge' | 'read' | 'plan'; label: string; hint: string }) =>
    <div className="li"><div className="t">{label}<div className="tiny sub">{hint}</div></div><input type="time" value={r[k] || ''} onChange={e => set({ [k]: e.target.value } as any)} style={{ width: 110 }} />
      <button className={'sw' + (r[k] ? ' on' : '')} onClick={() => set({ [k]: r[k] ? '' : REMINDER_DEFAULTS[k] } as any)} aria-label={label}><i /></button></div>
  const Tog = ({ k, label, hint }: { k: 'classes' | 'deadlines' | 'review'; label: string; hint: string }) =>
    <div className="li"><div className="t">{label}<div className="tiny sub">{hint}</div></div><button className={'sw' + (r[k] ? ' on' : '')} onClick={() => set({ [k]: !r[k] } as any)} aria-label={label}><i /></button></div>
  return <div className="card"><h2>Reminders</h2>
    {state === 'install' && <p className="small" style={{ marginTop: 0 }}>On iPhone, reminders only work from the home-screen app: in Safari tap <b>Share → Add to Home Screen</b>, open Kyle from your home screen, then come back here.</p>}
    {state === 'unsupported' && <p className="small sub" style={{ marginTop: 0 }}>This browser can’t receive reminders. Use the home-screen app on your phone, or Chrome/Edge/Safari on a laptop.</p>}
    {state === 'denied' && <p className="small" style={{ marginTop: 0 }}>Notifications are blocked for Kyle. Turn them on in your phone’s Settings → Notifications → Kyle, then come back.</p>}
    {(state === 'off' || state === 'on') && <div className="row between wrap" style={{ marginBottom: 6 }}>
      <span className="small">{state === 'on' ? '✓ Reminders are on for this device' : 'Reminders are off on this device'}</span>
      <span className="row">{state === 'on' ? <><button className="btn sm" disabled={busy} onClick={() => run(async () => { const n = await testPush(); if (!n) throw new Error('No device got it. Try turning reminders off and on again.') }, 'Test sent. It should pop up in a few seconds.')}>Send a test</button><button className="btn ghost sm" disabled={busy} onClick={() => run(disablePush, 'Reminders turned off on this device.')}>Turn off</button></>
        : <button className="btn primary sm" disabled={busy} onClick={() => run(enablePush, 'Reminders are on. Tap “Send a test” to check.')}>Turn on reminders</button>}</span></div>}
    {msg && <div className="tiny sub" style={{ marginBottom: 8 }}>{msg}</div>}
    <div className="list">
      {Time({ k: 'training', label: "Training today", hint: "Morning summary of today’s sessions." })}
      {Time({ k: 'trainingNudge', label: "Training not logged", hint: "Evening nudge if nothing’s logged yet." })}
      {Time({ k: 'read', label: "Read", hint: "If you haven’t ticked Read yet." })}
      {Time({ k: 'plan', label: "Plan tomorrow", hint: "Opens the plan-tomorrow sheet." })}
      {Tog({ k: 'classes', label: "Classes and exams", hint: "15 minutes before each class, 45 before an exam. Timed workouts too." })}
      {Tog({ k: 'deadlines', label: "Deadlines", hint: "6pm, 3 days and 1 day before assignments and exams." })}
      {Tog({ k: 'review', label: "Sunday weekly summary", hint: "7pm on Sundays: how many sessions and habits you hit, then opens your review." })}
    </div></div>
}
