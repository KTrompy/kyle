import { useState } from 'react'
import { useStore } from '../store'
import { addDays, fmtDay, key, today } from '../dates'
import { Modal, eventsOn, useEvents, sportColor, useHabits } from '../ui'
import { sessionsFor, SPORT_LABEL } from '../plan'
import { useUni } from './Uni'
import { haptic } from '../feel'
import type { CalItem } from './Calendar'

// "9:00 Library" / "9 library" / "14:30-16 Study" -> timed; anything else -> all-day
export function parseQuick(text: string, day: string): CalItem | null {
  const t = text.trim(); if (!t) return null
  const m = t.match(/^(\d{1,2})(?:[:h.](\d{2}))?\s*(am|pm)?(?:\s*[-–]\s*(\d{1,2})(?:[:h.](\d{2}))?\s*(am|pm)?)?\s+(.+)$/i)
  const hh = (h: string, ap?: string) => { let n = Number(h); if (ap?.toLowerCase() === 'pm' && n < 12) n += 12; if (ap?.toLowerCase() === 'am' && n === 12) n = 0; return n }
  if (m && Number(m[1]) < 24) {
    const sh = hh(m[1], m[3] || m[6]), sm = Number(m[2] || 0)
    const start = `${day}T${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`
    let eh = sh + 1, em = sm
    if (m[4]) { eh = hh(m[4], m[6]); em = Number(m[5] || 0) }
    if (eh * 60 + em <= sh * 60 + sm) { eh = sh + 1; em = sm }
    return { title: m[7], start, end: `${day}T${String(Math.min(23, eh)).padStart(2, '0')}:${String(eh > 23 ? 59 : em).padStart(2, '0')}` }
  }
  return { title: t, start: `${day}T00:00`, end: `${day}T01:00`, allDay: true }
}

export function PlanTomorrow({ onClose }: { onClose: () => void }) {
  const { of, add, remove, settings, saveSettings } = useStore()
  const { classesOn, course, assignments, exams } = useUni()
  const { isDone, toggle } = useHabits()
  const d = addDays(today(), 1), dk = key(d)
  const { events } = useEvents(d, addDays(d, 1))
  const [text, setText] = useState('')
  const mine = of<CalItem>('event').filter(m => m.data.start.slice(0, 10) === dk)
  const sess = sessionsFor(d, settings).filter(s => s.sport !== 'rest')
  const moves = settings.moves || {}
  const setTime = (k: string, time: string) => saveSettings({ moves: { ...moves, [k]: { ...moves[k], time: time || undefined } } })
  const addIt = async () => { const it = parseQuick(text, dk); if (!it) return; await add('event', it); haptic(); setText('') }
  const dues = [...assignments.filter(a => a.data.due === dk && !a.data.done).map(a => `Due: ${a.data.title}`), ...exams.filter(e => e.data.date === dk).map(e => `${e.data.title || 'Exam'}${e.data.time ? ' at ' + e.data.time : ''}`)]
  const finish = async () => { if (!isDone('Plan tomorrow', key(today())) && settings.habits.includes('Plan tomorrow')) await toggle('Plan tomorrow', key(today())); haptic('success'); onClose() }
  const row = (time: string, title: string, color: string, extra?: React.ReactNode) => <div className="li" key={title + time}><span className="tiny sub" style={{ width: 70, flex: 'none' }}>{time}</span><span className="dot" style={{ background: color }} /><div className="t">{title}</div>{extra}</div>
  return <Modal title={`Plan tomorrow · ${fmtDay(d)}`} onClose={onClose}>
    <div className="form">
      {dues.length > 0 && <div className="chip warn" style={{ whiteSpace: 'normal' }}>{dues.join(' · ')}</div>}
      <div>
        <div className="tiny sub" style={{ marginBottom: 4 }}>Training: pick a time and it goes on your calendar</div>
        <div className="list">{sess.length ? sess.map(s => <div className="li" key={s.key}><span className="dot" style={{ background: sportColor(s.sport) }} /><div className="t">{s.title}<div className="tiny sub">{SPORT_LABEL[s.sport]} · {s.minutes} min</div></div><input type="time" value={s.time || ''} onChange={e => setTime(s.key, e.target.value)} style={{ width: 110 }} /></div>) : <div className="empty">Rest day.</div>}</div>
      </div>
      <div>
        <div className="tiny sub" style={{ marginBottom: 4 }}>Already on</div>
        <div className="list">
          {classesOn(d).map(c => { const co = course(c.data.course); return row(`${c.data.start}–${c.data.end}`, `${co?.data.code || 'Class'}${c.data.kind ? ' ' + c.data.kind : ''}`, co?.data.color || 'var(--faint)') })}
          {eventsOn(events, d).map(e => row(e.allDay ? 'All day' : `${String(e.start.getHours()).padStart(2, '0')}:${String(e.start.getMinutes()).padStart(2, '0')}`, e.title, e.color))}
          {mine.sort((a, b) => a.data.start.localeCompare(b.data.start)).map(m => row(m.data.allDay ? 'All day' : m.data.start.slice(11, 16), m.data.title, '#0a84ff', <button className="btn ghost sm" onClick={() => remove(m.id)}>Remove</button>))}
          {!classesOn(d).length && !eventsOn(events, d).length && !mine.length && <div className="empty">Nothing yet.</div>}
        </div>
      </div>
      <form className="row" onSubmit={e => { e.preventDefault(); addIt() }}>
        <input className="grow" value={text} onChange={e => setText(e.target.value)} placeholder="e.g. 9:00 Library, 14-16 Study, Buy goggles" autoFocus />
        <button className="btn">Add</button></form>
      <div className="tiny sub" style={{ marginTop: -6 }}>Start with a time to put it in a slot; without a time it’s an all-day reminder.</div>
      <div className="row between"><span /><button className="btn primary" onClick={finish}>Done planning</button></div>
    </div>
  </Modal>
}

export function PlanTomorrowCard({ onOpen }: { onOpen: () => void }) {
  const { isDone } = useHabits()
  const h = new Date().getHours()
  if (h < 17 && location.hash !== '#plan') return null
  const done = isDone('Plan tomorrow', key(today()))
  return <button className={'nudge plan-card' + (done ? ' done' : '')} onClick={onOpen}>
    <span className="fl" style={{ color: 'var(--accent)', animation: 'none' }}>✎</span>
    <span>{done ? <><b>Tomorrow is planned.</b> Tap to look again or add something.</> : <><b>Plan tomorrow.</b> Check what’s on, set training times, add anything new.</>}</span>
    <span className="go" style={{ color: 'var(--accent)' }}>{done ? 'Open' : 'Plan'}</span>
  </button>
}
