import { useState } from 'react'
import { useStore } from '../store'
import { addDays, daysBetween, DOW, fmtDay, key, MON, parseKey, today } from '../dates'
import { eventsOn, useEvents } from '../ui'
import { planStudy, trainingClash, Busy } from '../study'
import { useUni } from './Uni'
import { haptic } from '../feel'
import type { CalItem } from './Calendar'

type StudyEv = CalItem & { study?: string }
const mm = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

export function useExamsAhead(days = 42) {
  const { exams, course } = useUni()
  const tk = key(today())
  return exams.filter(e => e.data.date >= tk && e.data.date <= key(addDays(today(), days))).sort((a, b) => a.data.date.localeCompare(b.data.date))
    .map(e => { const c = course(e.data.course); const code = c?.data.code || c?.data.name || ''; const t = e.data.title || 'Exam'; return { e, label: t.startsWith(code) || !code ? t : `${code} ${t}`, color: c?.data.color || 'var(--warn)', n: daysBetween(today(), parseKey(e.data.date)) } })
}

export function ExamCountdown() {
  const ahead = useExamsAhead(30)
  if (!ahead.length) return null
  return <div className="card"><h2>Exam countdown</h2><div className="cd-row">{ahead.slice(0, 4).map(x => <div className="cd" key={x.e.id} style={{ ['--c' as any]: x.color }}>
    <div className="n">{x.n}</div><div className="tiny sub">{x.n === 1 ? 'day' : 'days'}</div><div className="small t">{x.label}</div><div className="tiny sub">{DOW[parseKey(x.e.data.date).getDay()]} {parseKey(x.e.data.date).getDate()} {MON[parseKey(x.e.data.date).getMonth()]}{x.e.data.time ? ' · ' + x.e.data.time : ''}</div></div>)}</div></div>
}

export function StudyPlanner() {
  const { of, add, remove, settings, saveSettings } = useStore()
  const { classesOn, exams } = useUni()
  const ahead = useExamsAhead(42)
  const mine = of<StudyEv>('event')
  const { events } = useEvents(today(), addDays(today(), 44))
  const [preview, setPreview] = useState<ReturnType<typeof planStudy> | null>(null)
  const hours = settings.studyHours || 8
  const studyOf = (id: string) => mine.filter(m => m.data.study === id)
  const busyOn = (d: Date): Busy[] => {
    const dk = key(d)
    return [
      ...classesOn(d).map(c => ({ start: mm(c.data.start), end: mm(c.data.end) })),
      ...mine.filter(m => !m.data.allDay && m.data.start.slice(0, 10) === dk).map(m => ({ start: mm(m.data.start.slice(11)), end: m.data.end.slice(0, 10) === dk ? mm(m.data.end.slice(11)) : 24 * 60 })),
      ...exams.filter(e => e.data.date === dk && e.data.time).map(e => ({ start: mm(e.data.time!), end: mm(e.data.time!) + 180 })),
      ...eventsOn(events, d).filter(e => !e.allDay).map(e => ({ start: key(e.start) === dk ? e.start.getHours() * 60 + e.start.getMinutes() : 0, end: key(e.end) === dk ? e.end.getHours() * 60 + e.end.getMinutes() : 24 * 60 })),
    ]
  }
  const make = () => setPreview(planStudy(ahead.map(x => ({ id: x.e.id, date: x.e.data.date, label: x.label, have: studyOf(x.e.id).filter(m => m.data.start >= key(today())).reduce((a, m) => a + (+new Date(m.data.end) - +new Date(m.data.start)) / 60000, 0) })), busyOn, hours))
  const commit = async () => { for (const b of preview!) await add('event', { title: `Study: ${b.label}`, start: `${b.date}T${b.start}`, end: `${b.date}T${b.end}`, study: b.exam, notes: 'Planned by the study planner' }); haptic('success'); setPreview(null) }
  const future = mine.filter(m => m.data.study && m.data.start >= key(addDays(today(), 1)))
  return <div className="card">
    <div className="row between"><h2 style={{ margin: 0 }}>Study planner</h2><label className="row tiny sub" style={{ gap: 6 }}>Hours per exam<input type="number" min={2} max={40} value={hours} onChange={e => saveSettings({ studyHours: Number(e.target.value) || 8 })} style={{ width: 62 }} /></label></div>
    {!ahead.length ? <div className="empty" style={{ marginTop: 10 }}>No exams in the next 6 weeks.</div> : <>
      <div className="list" style={{ marginTop: 8 }}>{ahead.map(x => { const got = studyOf(x.e.id).reduce((a, m) => a + (+new Date(m.data.end) - +new Date(m.data.start)) / 3600000, 0); const warn = trainingClash(x.e.data.date, settings)
        return <div className="li" key={x.e.id}><span className="dot" style={{ background: x.color }} /><div className="t">{x.label}<div className="tiny sub">{fmtDay(parseKey(x.e.data.date))} · {got ? `${got.toFixed(1).replace('.0', '')}h of ${hours}h planned` : 'no study planned yet'}</div>{warn && <div className="tiny" style={{ color: 'var(--warn)' }}>⚠ {warn}</div>}</div><span className="chip">{x.n}d</span></div> })}</div>
      {preview ? <div style={{ marginTop: 10 }}>
        <div className="small" style={{ marginBottom: 6 }}>{preview.length ? `${preview.length} study blocks in your free time, Thursdays first:` : 'Already planned, or no free slots left before these exams.'}</div>
        <div className="list">{preview.map((b, i) => <div className="li" key={i}><div className="t small">{DOW[parseKey(b.date).getDay()]} {parseKey(b.date).getDate()} {MON[parseKey(b.date).getMonth()]} · {b.start}–{b.end}<div className="tiny sub">{b.label}</div></div></div>)}</div>
        <div className="row between" style={{ marginTop: 10 }}><button className="btn ghost" onClick={() => setPreview(null)}>Cancel</button>{preview.length > 0 && <button className="btn primary" onClick={commit}>Add {preview.length} to calendar</button>}</div>
      </div> : <div className="row between wrap" style={{ marginTop: 10 }}>
        {future.length ? <button className="btn ghost sm" onClick={async () => { for (const m of future) await remove(m.id) }}>Clear planned blocks ({future.length})</button> : <span />}
        <button className="btn" onClick={make}>Plan study blocks</button></div>}
      <p className="tiny sub" style={{ margin: '10px 0 0' }}>Fits blocks around classes and events in the 3 weeks before each exam: Thursdays are study days (up to three 2h blocks), other weekdays one 1.5h block, weekends only afternoons so long rides and runs stay free.</p></>}
  </div>
}
