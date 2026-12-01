import { useState } from 'react'
import { useStore } from '../store'
import { addDays, DOW, fmtDay, fmtMin, key, parseKey, startOfWeek, today } from '../dates'
import { weekSessions, weekInfo } from '../plan'
import { Log } from '../log'
import { useHabits, Icon } from '../ui'
import { Task } from './Tasks'
import { useUni } from './Uni'

export function weekStats(ws: Date, ctx: { settings: any; logs: any[]; tasks: any[]; isDone: (n: string, d: string) => boolean; habits: string[] }) {
  const days = weekSessions(ws, ctx.settings)
  const keys = days.map(d => key(d.date))
  const planned = days.flatMap(d => d.sessions).filter(s => s.sport !== 'rest' && s.sport !== 'race')
  const doneS = planned.filter(s => ctx.logs.some(l => l.data.sessionKey === s.key))
  const wl = ctx.logs.filter(l => keys.includes(l.data.date))
  const upTo = keys.filter(k => k <= key(today()))
  const habit = ctx.habits.map(h => ({ name: h, n: upTo.filter(k => ctx.isDone(h, k)).length, of: upTo.length }))
  return {
    planned: planned.length, done: doneS.length, minutes: wl.reduce((a, l) => a + l.data.minutes, 0), plannedMin: planned.reduce((a, s) => a + s.minutes, 0),
    habit, tasksDone: ctx.tasks.filter(t => t.data.done && t.data.doneAt && keys.includes(t.data.doneAt)).length,
    missed: planned.filter(s => s.date < key(today()) && !ctx.logs.some(l => l.data.sessionKey === s.key)),
    rpeHigh: wl.filter(l => (l.data.rpe || 0) >= 9).length,
  }
}

export default function Review() {
  const { of, settings } = useStore()
  const { habits, isDone, streak, best } = useHabits()
  const { assignments, exams } = useUni()
  const logs = of<Log>('log'), tasks = of<Task>('task')
  const [ws, setWs] = useState(startOfWeek(today()))
  const ctx = { settings, logs, tasks, isDone, habits }
  const s = weekStats(ws, ctx)
  const hist = Array.from({ length: 8 }, (_, i) => addDays(startOfWeek(today()), -7 * (7 - i))).map(w => ({ w, ...weekStats(w, ctx) }))
  const maxMin = Math.max(60, ...hist.map(h => Math.max(h.minutes, h.plannedMin)))
  const next = weekInfo(addDays(ws, 7), settings)

  // rule-based coach notes
  const notes: string[] = []
  const pct = s.planned ? s.done / s.planned : 0
  const isCurrent = key(ws) === key(startOfWeek(today()))
  if (s.planned && pct >= .9) notes.push('Excellent week: you hit almost every session. That consistency is exactly what builds a 70.3 engine.')
  else if (s.planned && pct >= .6) notes.push(`Solid: ${s.done} of ${s.planned} sessions. Pick the one you missed most often and protect that slot next week.`)
  else if (s.planned && !isCurrent) notes.push(`${s.done} of ${s.planned} sessions. No guilt: reset, and aim for 4 sessions minimum next week. Don’t try to make up missed sessions.`)
  if (s.missed.length && isCurrent) notes.push(`Missed so far: ${s.missed.map(m => `${DOW[parseKey(m.date).getDay()]} ${m.title.replace(/:.*/, '')}`).join(', ')}. Skip it rather than stacking it on top of tomorrow.`)
  if (s.rpeHigh >= 2) notes.push('Several sessions felt very hard (RPE 9+). Keep easy days truly easy, most training should be conversational.')
  const weak = s.habit.filter(h => h.of && h.n / h.of < .5)
  if (weak.length) notes.push(`${weak.map(h => h.name).join(' and ')} slipped this week. Anchor it to something you already do (e.g. read 10 min straight after dinner).`)
  const dueNext = assignments.filter(a => !a.data.done && a.data.due >= key(addDays(ws, 7)) && a.data.due < key(addDays(ws, 14))).length + exams.filter(e => e.data.date >= key(addDays(ws, 7)) && e.data.date < key(addDays(ws, 14))).length
  if (dueNext >= 2) notes.push(`Busy uni week ahead (${dueNext} deadlines/exams). Plan your study blocks on Sunday and keep training short and sharp.`)
  if (next) notes.push(`Next week: ${next.phase}${next.recovery ? ', a recovery week. Lighter load, let your body absorb the work.' : '.'}`)

  return <div>
    <div className="head"><div><h1>Weekly review</h1><div className="sub">{fmtDay(ws)} – {fmtDay(addDays(ws, 6))}</div></div>
      <div className="row"><button className="icon-btn" style={{ width: 32 }} onClick={() => setWs(addDays(ws, -7))}>{Icon.left}</button><button className="icon-btn" style={{ width: 32 }} onClick={() => setWs(addDays(ws, 7))} disabled={isCurrent}>{Icon.right}</button></div></div>
    <div className="card" style={{ marginBottom: 20 }}><div className="stats">
      <div className="stat"><span className="tiny sub">Sessions</span><b>{s.done}/{s.planned}</b></div>
      <div className="stat"><span className="tiny sub">Training time</span><b>{fmtMin(s.minutes)}</b></div>
      <div className="stat"><span className="tiny sub">Tasks done</span><b>{s.tasksDone}</b></div>
      {s.habit.map(h => <div className="stat" key={h.name}><span className="tiny sub">{h.name}</span><b>{h.n}/{h.of}</b></div>)}
    </div></div>
    <div className="grid">
      <div className="card"><h2>Coach</h2><div className="stack small">{notes.map((n, i) => <p key={i} style={{ margin: 0 }}>{n}</p>)}</div>
        <p className="tiny sub" style={{ marginTop: 14 }}>AI weekly reviews from Claude are coming next.</p></div>
      <div className="card"><h2>Streaks</h2><div className="list">{habits.map(h => <div className="li" key={h}><div className="t">{h}</div><span className="row small" style={{ gap: 4 }}><span style={{ width: 14, lineHeight: 0, color: 'var(--warn)' }}>{Icon.flame}</span>{streak(h)}</span><span className="tiny sub" style={{ width: 70, textAlign: 'right' }}>best {best(h)}</span></div>)}</div></div>
      <div className="card"><h2>Last 8 weeks</h2>
        <div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 6 }}>{hist.map(h => <div key={key(h.w)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }} title={`${fmtDay(h.w)}: ${fmtMin(h.minutes)} of ${fmtMin(h.plannedMin)}`}>
          <div style={{ width: '100%', position: 'relative', height: `${h.plannedMin / maxMin * 100}%`, background: 'var(--soft)', borderRadius: 4 }}><div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${h.plannedMin ? Math.min(100, h.minutes / h.plannedMin * 100) : 0}%`, background: 'var(--accent)', borderRadius: 4 }} /></div>
          <span className="tiny sub">{h.w.getDate()}/{h.w.getMonth() + 1}</span></div>)}</div>
        <div className="tiny sub" style={{ marginTop: 6 }}>Filled: training time done · grey: planned</div></div>
    </div>
  </div>
}
