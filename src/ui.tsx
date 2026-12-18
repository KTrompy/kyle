import { ReactNode, useEffect, useMemo, useState } from 'react'
import { useStore, Calendar } from './store'
import { addDays, key, parseKey, today } from './dates'
import { CalEvent, fetchIcs, parseIcs } from './ical'
import { isTrainingDay, Sport } from './plan'
import { haptic, isDarkLook } from './feel'

const P = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
export const Icon = {
  today: P('M4 7h16M4 7v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M8 2v4M16 2v4M9 13l2 2 4-4'),
  train: P('M13 4a2 2 0 1 0 0 .01M7 21l3-6 3 2v4M10 15l1-5 4 3h3M6 11l3-2 2 1'),
  tasks: P('M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2'),
  proj: P('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 13l2.5 2.5L16 11'),
  uni: P('M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6'),
  review: P('M4 20V10M10 20V4M16 20v-8M22 20H2'),
  settings: P('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'),
  cal: P('M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4'),
  x: P('M18 6L6 18M6 6l12 12'),
  plus: P('M12 5v14M5 12h14'),
  left: P('M15 18l-6-6 6-6'), right: P('M9 18l6-6-6-6'),
  check: P('M20 6L9 17l-5-5'),
  sun: P('M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4'),
  moon: P('M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'),
  bolt: P('M13 2L4 14h7l-1 8 9-12h-7z'),
  flame: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 4-3 5-3 9a3 3 0 0 0 6 0c0-1-.5-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-6 7-8 7-13z" /></svg>,
}
export const sportColor = (s: Sport | string) => `var(--${s})`

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [onClose])
  return <div className="modal-bg" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className="modal"><div className="row between" style={{ marginBottom: 14 }}><h3 style={{ fontSize: 18 }}>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close" style={{ width: 30 }}>{Icon.x}</button></div>{children}</div>
  </div>
}

// ---------- habits ----------
export type HabitLog = { name: string; date: string }
export function useHabits() {
  const { of, add, remove, settings } = useStore()
  const logs = of<HabitLog>('habit')
  const trainLogs = of<{ date: string }>('log')
  const done = useMemo(() => {
    const m = new Map<string, Set<string>>()
    const put = (n: string, d: string) => { if (!m.has(n)) m.set(n, new Set()); m.get(n)!.add(d) }
    logs.forEach(l => put(l.data.name, l.data.date))
    trainLogs.forEach(l => put('Training', l.data.date))
    return m
  }, [logs, trainLogs])
  const isDone = (name: string, d: string) => !!done.get(name)?.has(d)
  const neutral = (name: string, d: Date) => name === 'Training' && !isTrainingDay(d, settings) && !isDone(name, key(d))
  const streak = (name: string) => {
    let d = today(), n = 0
    if (!isDone(name, key(d))) d = addDays(d, -1)
    for (let i = 0; i < 1000; i++, d = addDays(d, -1)) {
      if (isDone(name, key(d))) n++
      else if (neutral(name, d)) continue
      else break
    }
    return n
  }
  const best = (name: string) => {
    const ds = [...(done.get(name) || [])].sort(); if (!ds.length) return 0
    let b = 0, cur = 0, d = parseKey(ds[0]); const end = today()
    for (; d <= end; d = addDays(d, 1)) { if (isDone(name, key(d))) b = Math.max(b, ++cur); else if (!neutral(name, d)) cur = 0 }
    return b
  }
  const toggle = async (name: string, d: string) => {
    const ex = logs.find(l => l.data.name === name && l.data.date === d)
    haptic(ex ? 'light' : 'success')
    if (ex) await remove(ex.id); else await add('habit', { name, date: d })
  }
  return { habits: settings.habits, isDone, streak, best, toggle, logs }
}

export function HabitRow() {
  const { habits, isDone, streak, toggle } = useHabits()
  const k = key(today())
  return <div className="habits">{habits.map(h => {
    const on = isDone(h, k), s = streak(h)
    return <button key={h} className={'habit' + (on ? ' on' : '')} onClick={() => toggle(h, k)}>
      <span className="name">{h}<span style={{ width: 20, height: 20, lineHeight: 0, borderRadius: 99, border: on ? 0 : '1.5px solid var(--faint)', padding: on ? 0 : 0 }}>{on ? Icon.check : null}</span></span>
      <span className="row" style={{ gap: 6, alignItems: 'baseline' }}><span className="count">{s}</span><span className="streak row" style={{ gap: 3 }}><span style={{ width: 13, lineHeight: 0, color: s ? (on ? 'inherit' : 'var(--warn)') : 'var(--faint)' }}>{Icon.flame}</span><span className="t">day streak</span></span></span>
    </button>
  })}</div>
}

// ---------- calendar events ----------
export function useEvents(from: Date, to: Date) {
  const { settings, of } = useStore()
  const files = of<{ name: string; text: string }>('icsfile')
  const [events, setEvents] = useState<CalEvent[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const sig = JSON.stringify(settings.calendars) + files.map(f => f.id).join() + key(from) + key(to)
  useEffect(() => {
    let live = true
    ;(async () => {
      const all: CalEvent[] = [], errs: string[] = []
      await Promise.all(settings.calendars.map(async (c: Calendar) => {
        try {
          const text = c.url.startsWith('file:') ? files.find(f => f.id === c.url.slice(5))?.data.text : await fetchIcs(c.url)
          if (text) all.push(...parseIcs(text, c, from, to))
        } catch (e: any) { errs.push(`${c.name}: ${e.message}`) }
      }))
      all.sort((a, b) => +a.start - +b.start)
      if (live) { setEvents(all); setErrors(errs) }
    })()
    return () => { live = false }
  }, [sig])
  return { events, errors }
}
export const eventsOn = (evs: CalEvent[], d: Date) => { const s = +d, e = +addDays(d, 1); return evs.filter(x => +x.start < e && +x.end > s || (+x.start >= s && +x.start < e)) }

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t) } }, [msg])
  return { show: setMsg, el: msg ? <div className="toast">{msg}</div> : null }
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const i = Math.max(0, options.findIndex(o => o[0] === value))
  return <div className="seg2" style={{ ['--i' as any]: i, ['--n' as any]: options.length }}><span className="pill" />
    {options.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>
}

export function LookToggle({ label = true }: { label?: boolean }) {
  const { look, saveSettings } = useStore()
  const dark = isDarkLook(look)
  return <button className="nav look-tog" onClick={() => { haptic(); saveSettings({ autoLook: false, look: dark ? 'day' : 'night' }) }} aria-label={dark ? 'Switch to light' : 'Switch to dark'} title={dark ? 'Light mode' : 'Dark mode'}>
    {dark ? Icon.sun : Icon.moon}{label && (dark ? 'Light mode' : 'Dark mode')}</button>
}
