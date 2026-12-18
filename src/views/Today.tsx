import { useState } from 'react'
import { useStore, Item } from '../store'
import { addDays, daysBetween, DOW, fmtDay, fmtTime, key, parseKey, startOfWeek, today } from '../dates'
import { eventsOn, HabitRow, useEvents, sportColor, Seg, useHabits, Icon, LookToggle } from '../ui'
import { sessionsFor, weekInfo, Session, Sport, SPORT_LABEL } from '../plan'
import { Log, LogModal, SessionRow } from '../log'
import { useUni, Assignment, Exam } from './Uni'
import { ExamCountdown } from './Study'
import { PlanTomorrow, PlanTomorrowCard } from './PlanTomorrow'
import { trainingClash } from '../study'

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

// evening nudge: the habit streak most at risk of breaking tonight
export function StreakNudge({ onTraining }: { onTraining: () => void }) {
  const { habits, isDone, streak, toggle } = useHabits()
  const { settings } = useStore()
  const h = new Date().getHours(), tk = key(today())
  if (h < 16) return null
  const trainToday = sessionsFor(today(), settings).some(x => x.sport !== 'rest' && x.sport !== 'race')
  const open = habits.filter(n => !isDone(n, tk) && (n !== 'Training' || trainToday)).map(n => ({ n, s: streak(n) })).sort((a, b) => b.s - a.s)
  const top = open.find(x => x.s > 0) || (h >= 19 ? open[0] : undefined)
  if (!top) return null
  const others = open.filter(x => x !== top && x.s > 0).length
  return <button className="nudge" onClick={() => top.n === 'Training' ? onTraining() : toggle(top.n, tk)}>
    <span className="fl">{Icon.flame}</span>
    <span>{top.s > 0 ? <><b>Your {top.s}-day {top.n} streak ends tonight.</b> {top.n === 'Training' ? 'Log today’s session to keep it.' : 'Tap to tick it off.'}</> : <><b>{top.n} isn’t done yet today.</b> Start a new streak tonight.</>}
      {others > 0 && <span className="tiny sub"> {others} other streak{others > 1 ? 's' : ''} still open.</span>}</span>
    <span className="go">{top.n === 'Training' ? 'Log' : 'Done'}</span>
  </button>
}

export function QuickLog({ onPick }: { onPick: (s: Sport) => void }) {
  return <div className="card"><h2>Quick log</h2><div className="qlog">{(['swim', 'bike', 'run', 'gym'] as Sport[]).map(sp => <button key={sp} style={{ ['--c' as any]: sportColor(sp) }} onClick={() => onPick(sp)}><i />{SPORT_LABEL[sp]}</button>)}</div>
    <div className="tiny sub" style={{ marginTop: 8 }}>For anything off-plan. Gym starts from your last workout’s weights.</div></div>
}

export default function Today() {
  const { of, settings } = useStore()
  const [mode, setMode] = useState<'day' | 'week'>('day')
  const [planOpen, setPlanOpen] = useState(location.hash === '#plan')
  const closePlan = () => { setPlanOpen(false); if (location.hash === '#plan') history.replaceState(null, '', '#today') }
  const setM = (m: 'day' | 'week') => setMode(m)
  const [logFor, setLogFor] = useState<{ s?: Session; l?: Item<Log>; sport?: Sport } | null>(null)
  const t0 = today(), ws = startOfWeek(t0)
  const { events, errors } = useEvents(addDays(ws, -1), addDays(ws, 15))
  const { classesOn, clashesOn, course, assignments, exams } = useUni()
  const mine = of<{ title: string; location?: string; start: string; end: string; allDay?: boolean }>('event')
  const logs = of<Log>('log')
  const logOf = (s: Session) => logs.find(l => l.data.sessionKey === s.key)
  const tk = key(t0)

  const agenda = (d: Date) => [
    ...mine.filter(m => m.data.start.slice(0, 10) <= key(d) && m.data.end.slice(0, 10) >= key(d) && !(m.data.end.slice(0, 10) === key(d) && m.data.end.slice(11) === '00:00' && m.data.start.slice(0, 10) !== key(d))).map(m => ({ id: m.id, time: m.data.allDay ? 'All day' : `${m.data.start.slice(11, 16)}–${m.data.end.slice(11, 16)}`, sort: m.data.allDay ? '00' : m.data.start.slice(11, 16), title: m.data.title, sub: m.data.location || '', color: '#0a84ff' })),
    ...eventsOn(events, d).map(e => ({ id: e.id, time: e.allDay ? 'All day' : `${fmtTime(e.start)}–${fmtTime(e.end)}`, sort: e.allDay ? '00' : fmtTime(e.start), title: e.title, sub: [e.location, e.cal].filter(Boolean).join(' · '), color: e.color })),
    ...(() => { const cl = clashesOn(d); return classesOn(d).map(c => { const co = course(c.data.course), x = cl.get(c.id); return { id: c.id, time: `${c.data.start}–${c.data.end}`, sort: c.data.start, title: `${x ? '⚠ ' : ''}${co?.data.code || co?.data.name || 'Class'}${c.data.kind ? ' ' + c.data.kind : ''}`, sub: [x ? `Clashes with ${x.join(', ')}` : '', c.data.venue || ''].filter(Boolean).join(' · '), color: co?.data.color || 'var(--faint)' } }) })(),
  ].sort((a, b) => a.sort.localeCompare(b.sort))

  const dueSoon = [
    ...assignments.filter(a => !a.data.done && a.data.due <= key(addDays(t0, 7))).map(a => ({ id: a.id, date: a.data.due, title: a.data.title, kind: 'Due', c: a.data.course })),
    ...exams.filter(e => e.data.date >= tk && e.data.date <= key(addDays(t0, 14))).map(e => ({ id: e.id, date: e.data.date, title: e.data.title || 'Exam', kind: 'Exam', c: e.data.course })),
  ].sort((a, b) => a.date.localeCompare(b.date))

  const sessions = sessionsFor(t0, settings)
  const tomorrow = sessionsFor(addDays(t0, 1), settings).filter(s => s.sport !== 'rest')

  return <div>
    <div className="head"><div><div className="sub">{fmtDay(t0)}</div><h1>{greet()}, Kyle</h1></div>
      <a className="icon-btn gear" href="#settings" aria-label="Settings">{Icon.settings}</a></div>
    <StreakNudge onTraining={() => { const s = sessions.find(x => x.sport !== 'rest' && !logOf(x)); setLogFor(s ? { s } : {}) }} />
    <PlanTomorrowCard onOpen={() => setPlanOpen(true)} />
    <div style={{ marginBottom: 24 }}><HabitRow /></div>
    {errors.length > 0 && <div className="chip warn" style={{ marginBottom: 16, whiteSpace: 'normal' }}>Calendar problem: {errors.join('; ')}</div>}

    {mode === 'day' ? <div className="grid">
      <div className="stack">
        <div className="card"><h2>Training</h2>{sessions.length ? sessions.map(s => <SessionRow key={s.key} s={s} log={logOf(s)} onOpen={() => setLogFor({ s, l: logOf(s) })} />) : <div className="empty">No plan for today.</div>}
          {tomorrow.length > 0 && <div className="tiny sub" style={{ marginTop: 10 }}>Tomorrow: {tomorrow.map(s => s.title).join(' + ')}</div>}
          <div className="qlog-row"><span className="tiny sub">Log something else</span>{(['swim', 'bike', 'run', 'gym'] as Sport[]).map(sp => <button key={sp} className="chipbtn" style={{ ['--c' as any]: sportColor(sp) }} onClick={() => setLogFor({ sport: sp })}><i />{SPORT_LABEL[sp]}</button>)}</div></div>
        <a className="card linkcard" href="#review"><div><b>Your week</b><div className="tiny sub">Sessions and habits you hit and missed, streaks</div></div><span className="sub">›</span></a>
      </div>
      <div className="stack">
        <div className="card"><h2>Schedule</h2><div className="timeline">{agenda(t0).map(a => <div className="ev" key={a.id}><div className="time">{a.time}</div><div className="bar" style={{ background: a.color }} /><div className="grow">{a.title}{a.sub && <div className="tiny sub">{a.sub}</div>}</div></div>)}
          {!agenda(t0).length && <div className="empty">Nothing scheduled. {settings.calendars.length ? '' : 'Connect Google Calendar and your uni timetable in Settings.'}</div>}</div></div>
        <div className="card"><h2>Uni: coming up</h2><div className="list">{dueSoon.map(d => { const c = course(d.c); return <div className="li" key={d.id}><span className="dot" style={{ background: c?.data.color || 'var(--faint)' }} /><div className="t">{d.title}<div className="tiny sub">{d.kind} {d.date === tk ? 'today' : DOW[parseKey(d.date).getDay()] + ' ' + parseKey(d.date).getDate()}{c ? ` · ${c.data.code}` : ''}</div>{(() => { const w = trainingClash(d.date, settings); return w ? <div className="tiny" style={{ color: 'var(--warn)' }}>⚠ {w}</div> : null })()}</div><span className={'chip' + (d.date <= key(addDays(t0, 2)) ? ' warn' : '')}>{daysBetween(t0, parseKey(d.date))}d</span></div> })}
          {!dueSoon.length && <div className="empty">Nothing due in the next week.</div>}</div></div>
      </div>
    </div> :
      <div className="week">{Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map(d => {
        const dk = key(d), ss = sessionsFor(d, settings).filter(s => s.sport !== 'rest')
        const du = dueSoon.filter(x => x.date === dk)
        return <div className={'day' + (dk === tk ? ' today' : '')} key={dk}>
          <div className="dh"><span>{DOW[d.getDay()]} {d.getDate()}</span></div>
          {ss.map(s => { const l = logOf(s); return <div key={s.key} className="it" style={{ borderLeftColor: sportColor(s.sport), cursor: 'pointer', opacity: l ? .6 : 1 }} onClick={() => setLogFor({ s, l })}>{l ? '✓ ' : ''}{s.title.replace(/:.*/, '')} · {s.minutes}′</div> })}
          {agenda(d).map(a => <div key={a.id} className="it" style={{ borderLeftColor: a.color }}>{a.time !== 'All day' && <b>{a.time.slice(0, 5)} </b>}{a.title}</div>)}
          {du.map(x => <div key={x.id} className="it" style={{ borderLeftColor: 'var(--warn)' }}>{x.kind}: {x.title}</div>)}
        </div>
      })}</div>}
    {planOpen && <PlanTomorrow onClose={closePlan} />}
    {logFor && <LogModal session={logFor.s} existing={logFor.l} sport={logFor.sport} onClose={() => setLogFor(null)} />}
  </div>
}
export type { Assignment, Exam }
