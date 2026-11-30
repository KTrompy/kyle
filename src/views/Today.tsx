import { useState } from 'react'
import { useStore, Item } from '../store'
import { addDays, daysBetween, DOW, fmtDay, fmtTime, key, parseKey, startOfWeek, today } from '../dates'
import { eventsOn, HabitRow, useEvents, sportColor } from '../ui'
import { sessionsFor, weekInfo, Session } from '../plan'
import { Log, LogModal, SessionRow } from '../log'
import { QuickAdd, sortTasks, Task, TaskRow, Project, TaskEditor } from './Tasks'
import { useUni, Assignment, Exam } from './Uni'

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

export function Hero() {
  const { settings } = useStore()
  const n = daysBetween(today(), parseKey(settings.raceDate)); const w = weekInfo(today(), settings)
  if (n < 0) return null
  return <div className="hero">
    <div className="row between" style={{ alignItems: 'flex-start' }}>
      <div><div className="n">{n}</div><div className="lbl">days to {settings.raceName}</div></div>
      {w && <div style={{ textAlign: 'right' }}><div className="tag">{w.phase}{w.recovery ? ' · recovery' : ''}</div><div className="lbl">Week {w.index + 1} of {w.total}</div></div>}
    </div>
    {w && <div className="track"><div style={{ width: `${(w.index + 1) / w.total * 100}%` }} /></div>}
  </div>
}

export function Countdown() {
  const { settings } = useStore()
  const n = daysBetween(today(), parseKey(settings.raceDate)); const w = weekInfo(today(), settings)
  if (n < 0) return null
  return <span className="chip accent" title={settings.raceName}>{n} days to {settings.raceName.replace('IRONMAN ', '')}{w ? ` · ${w.phase}${w.recovery ? ' (recovery)' : ''}` : ''}</span>
}

export default function Today() {
  const { of, settings } = useStore()
  const [mode, setMode] = useState<'day' | 'week'>(() => (localStorage.getItem('todayMode') as any) || 'day')
  const setM = (m: 'day' | 'week') => { setMode(m); try { localStorage.setItem('todayMode', m) } catch { } }
  const [logFor, setLogFor] = useState<{ s?: Session; l?: Item<Log> } | null>(null)
  const [edit, setEdit] = useState<Item<Task> | null>(null)
  const t0 = today(), ws = startOfWeek(t0)
  const { events, errors } = useEvents(addDays(ws, -1), addDays(ws, 15))
  const { classesOn, course, assignments, exams } = useUni()
  const logs = of<Log>('log'), tasks = of<Task>('task'), projects = of<Project>('project')
  const logOf = (s: Session) => logs.find(l => l.data.sessionKey === s.key)
  const tk = key(t0)

  const agenda = (d: Date) => [
    ...eventsOn(events, d).map(e => ({ id: e.id, time: e.allDay ? 'All day' : `${fmtTime(e.start)}–${fmtTime(e.end)}`, sort: e.allDay ? '00' : fmtTime(e.start), title: e.title, sub: [e.location, e.cal].filter(Boolean).join(' · '), color: e.color })),
    ...classesOn(d).map(c => { const co = course(c.data.course); return { id: c.id, time: `${c.data.start}–${c.data.end}`, sort: c.data.start, title: `${co?.data.code || co?.data.name || 'Class'}${c.data.kind ? ' ' + c.data.kind : ''}`, sub: c.data.venue || '', color: co?.data.color || 'var(--faint)' } }),
  ].sort((a, b) => a.sort.localeCompare(b.sort))

  const dueSoon = [
    ...assignments.filter(a => !a.data.done && a.data.due <= key(addDays(t0, 7))).map(a => ({ id: a.id, date: a.data.due, title: a.data.title, kind: 'Due', c: a.data.course })),
    ...exams.filter(e => e.data.date >= tk && e.data.date <= key(addDays(t0, 14))).map(e => ({ id: e.id, date: e.data.date, title: e.data.title || 'Exam', kind: 'Exam', c: e.data.course })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const todayTasks = tasks.filter(t => !t.data.done && (t.data.due ? t.data.due <= tk : t.data.priority === 1)).sort(sortTasks)
  const doneToday = tasks.filter(t => t.data.done && t.data.doneAt === tk)
  const sessions = sessionsFor(t0, settings)
  const tomorrow = sessionsFor(addDays(t0, 1), settings).filter(s => s.sport !== 'rest')

  return <div>
    <div className="head"><div><div className="sub">{fmtDay(t0)}</div><h1>{greet()}, Kyle</h1></div>
      <div className="row wrap"><div className="seg"><button className={mode === 'day' ? 'on' : ''} onClick={() => setM('day')}>Day</button><button className={mode === 'week' ? 'on' : ''} onClick={() => setM('week')}>Week</button></div></div></div>
    <Hero />
    <div style={{ marginBottom: 16 }}><HabitRow /></div>
    {errors.length > 0 && <div className="chip warn" style={{ marginBottom: 12, whiteSpace: 'normal' }}>Calendar problem: {errors.join('; ')}</div>}

    {mode === 'day' ? <div className="grid">
      <div className="stack">
        <div className="card"><h2>Training</h2>{sessions.length ? sessions.map(s => <SessionRow key={s.key} s={s} log={logOf(s)} onOpen={() => setLogFor({ s, l: logOf(s) })} />) : <div className="empty">No plan for today.</div>}
          {tomorrow.length > 0 && <div className="tiny sub" style={{ marginTop: 10 }}>Tomorrow: {tomorrow.map(s => s.title).join(' + ')}</div>}</div>
        <div className="card"><h2>Schedule</h2><div className="timeline">{agenda(t0).map(a => <div className="ev" key={a.id}><div className="time">{a.time}</div><div className="bar" style={{ background: a.color }} /><div className="grow">{a.title}{a.sub && <div className="tiny sub">{a.sub}</div>}</div></div>)}
          {!agenda(t0).length && <div className="empty">Nothing scheduled. {settings.calendars.length ? '' : 'Connect Google Calendar and your uni timetable in Settings.'}</div>}</div></div>
      </div>
      <div className="stack">
        <div className="card"><h2>To do today</h2><div className="list">{todayTasks.map(t => <TaskRow key={t.id} t={t} projects={projects} onEdit={setEdit} />)}{doneToday.map(t => <TaskRow key={t.id} t={t} projects={projects} />)}</div>
          {!todayTasks.length && !doneToday.length && <div className="empty">Nothing due today.</div>}<QuickAdd defaultDue={tk} /></div>
        <div className="card"><h2>Uni: coming up</h2><div className="list">{dueSoon.map(d => { const c = course(d.c); return <div className="li" key={d.id}><span className="dot" style={{ background: c?.data.color || 'var(--faint)' }} /><div className="t">{d.title}<div className="tiny sub">{d.kind} {d.date === tk ? 'today' : DOW[parseKey(d.date).getDay()] + ' ' + parseKey(d.date).getDate()}{c ? ` · ${c.data.code}` : ''}</div></div><span className={'chip' + (d.date <= key(addDays(t0, 2)) ? ' warn' : '')}>{daysBetween(t0, parseKey(d.date))}d</span></div> })}
          {!dueSoon.length && <div className="empty">Nothing due in the next week.</div>}</div></div>
      </div>
    </div> :
      <div className="week">{Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map(d => {
        const dk = key(d), ss = sessionsFor(d, settings).filter(s => s.sport !== 'rest')
        const dt = tasks.filter(t => t.data.due === dk && !t.data.done)
        const du = dueSoon.filter(x => x.date === dk)
        return <div className={'day' + (dk === tk ? ' today' : '')} key={dk}>
          <div className="dh"><span>{DOW[d.getDay()]} {d.getDate()}</span></div>
          {ss.map(s => { const l = logOf(s); return <div key={s.key} className="it" style={{ borderLeftColor: sportColor(s.sport), cursor: 'pointer', opacity: l ? .6 : 1 }} onClick={() => setLogFor({ s, l })}>{l ? '✓ ' : ''}{s.title.replace(/:.*/, '')} · {s.minutes}′</div> })}
          {agenda(d).map(a => <div key={a.id} className="it" style={{ borderLeftColor: a.color }}>{a.time !== 'All day' && <b>{a.time.slice(0, 5)} </b>}{a.title}</div>)}
          {du.map(x => <div key={x.id} className="it" style={{ borderLeftColor: 'var(--warn)' }}>{x.kind}: {x.title}</div>)}
          {dt.map(t => <div key={t.id} className="it" style={{ cursor: 'pointer' }} onClick={() => setEdit(t)}>☐ {t.data.title}</div>)}
        </div>
      })}</div>}
    {logFor && <LogModal session={logFor.s} existing={logFor.l} onClose={() => setLogFor(null)} />}
    {edit && <TaskEditor t={edit} onClose={() => setEdit(null)} />}
  </div>
}
export type { Assignment, Exam }
