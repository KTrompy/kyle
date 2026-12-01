import { useState } from 'react'
import { useStore, Item } from '../store'
import { addDays, daysBetween, DOW, fmtDay, fmtMin, key, MON, parseKey, startOfWeek, today } from '../dates'
import { sessionsFor, weekInfo, weekSessions, Session, SPORT_LABEL, Sport } from '../plan'
import { Log, LogModal, SessionRow } from '../log'
import { Icon, sportColor } from '../ui'

const PHASES = [['Base', 'Aerobic engine, technique, strength'], ['Build 1', 'Sweet spot, tempo, longer rides'], ['Build 2', 'Threshold work, bricks'], ['Peak', 'Race-specific efforts, rehearsals'], ['Taper', 'Freshen up'], ['Race week', 'Openers and race']]

export default function Training() {
  const { of, settings } = useStore()
  const [ws, setWs] = useState(startOfWeek(today()))
  const [logFor, setLogFor] = useState<{ s?: Session; l?: Item<Log> } | null>(null)
  const logs = of<Log>('log')
  const days = weekSessions(ws, settings)
  const w = weekInfo(ws, settings), wNow = weekInfo(today(), settings)
  const daysLeft = daysBetween(today(), parseKey(settings.raceDate))
  const logOf = (s: Session) => logs.find(l => l.data.sessionKey === s.key)
  const wk = days.map(d => key(d.date))
  const weekLogs = logs.filter(l => wk.includes(l.data.date))
  const planned = days.flatMap(d => d.sessions).filter(s => s.sport !== 'rest' && s.sport !== 'race')
  const done = planned.filter(s => logOf(s))
  const sports: Sport[] = ['swim', 'bike', 'run', 'gym']
  const pMin = (sp: Sport) => planned.filter(s => s.sport === sp || (sp === 'run' && s.sport === 'brick')).reduce((a, s) => a + s.minutes, 0)
  const dMin = (sp: Sport) => weekLogs.filter(l => l.data.sport === sp || (sp === 'run' && l.data.sport === 'brick')).reduce((a, l) => a + l.data.minutes, 0)
  const extra = weekLogs.filter(l => !l.data.sessionKey || !planned.some(s => s.key === l.data.sessionKey))
  const recent = [...logs].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.created_at.localeCompare(a.created_at)).slice(0, 8)
  // lifting progress: heaviest kg per exercise, last vs first
  const lifts = new Map<string, { first: number; last: number; best: number; date: string }>()
  ;[...logs].sort((a, b) => a.data.date.localeCompare(b.data.date)).forEach(l => l.data.lifts?.forEach(x => { const kg = parseFloat(x.kg); if (!kg) return; const p = lifts.get(x.name); lifts.set(x.name, p ? { first: p.first, last: kg, best: Math.max(p.best, kg), date: l.data.date } : { first: kg, last: kg, best: kg, date: l.data.date }) }))
  const total = wNow?.total || 1

  return <div>
    <div className="head"><div><h1>Training</h1><div className="sub">{settings.raceName} · {fmtDay(parseKey(settings.raceDate))}</div></div>
      <button className="btn primary" onClick={() => setLogFor({})}>Log activity</button></div>
    <div className="grid" style={{ marginBottom: 20 }}>
      <div className="hero" style={{ marginBottom: 0 }}><div className="row between" style={{ alignItems: 'flex-start' }}>
        <div><div className="n">{Math.max(0, daysLeft)}</div><div className="lbl">days to race{wNow ? ` · week ${wNow.index + 1} of ${wNow.total}` : ''}</div></div>
        {wNow && <div style={{ textAlign: 'right' }}><div className="tag">{wNow.phase}{wNow.recovery ? ' · recovery' : ''}</div><div className="lbl" style={{ fontSize: 13 }}>{PHASES.find(p => p[0] === wNow.phase)?.[1]}</div></div>}</div>
        <div className="phases">{Array.from({ length: total }, (_, i) => { const wi = weekInfo(addDays(startOfWeek(parseKey(settings.planStart)), i * 7), settings)!; return <div key={i} title={`Week ${i + 1}: ${wi.phase}`} className={i === wNow?.index ? 'cur' : wNow && i < wNow.index ? 'past' : ''} style={{ flex: 1, opacity: wi.recovery ? .5 : 1 }} /> })}</div>
        <div className="row between tiny" style={{ marginTop: 6, opacity: .85 }}><span>{MON[parseKey(settings.planStart).getMonth()]}</span><span>Base → Build → Peak → Taper</span><span>{MON[parseKey(settings.raceDate).getMonth()]}</span></div>
      </div>
      <div className="card"><div className="row between"><h2 style={{ margin: 0 }}>This week</h2><span className="tiny sub">{done.length}/{planned.length} sessions</span></div>
        <div className="stack" style={{ marginTop: 12 }}>{sports.map(sp => { const p = pMin(sp), d = dMin(sp); return <div key={sp}>
          <div className="row between small"><span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: sportColor(sp) }} />{SPORT_LABEL[sp]}</span><span className="sub">{fmtMin(d)} / {fmtMin(p)}</span></div>
          <div className="meter" style={{ marginTop: 4 }}><div style={{ width: `${p ? Math.min(100, d / p * 100) : 0}%`, background: sportColor(sp) }} /></div></div> })}</div></div>
    </div>

    <div className="card" style={{ marginBottom: 20 }}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <button className="icon-btn" style={{ width: 32 }} onClick={() => setWs(addDays(ws, -7))} aria-label="Previous week">{Icon.left}</button>
        <div style={{ textAlign: 'center' }}><b>{fmtDay(ws)} – {fmtDay(addDays(ws, 6))}</b><div className="tiny sub">{w ? `Week ${w.index + 1} · ${w.phase}${w.recovery ? ' · recovery' : ''} · ${fmtMin(planned.reduce((a, s) => a + s.minutes, 0))} planned` : 'Outside the plan'}</div></div>
        <button className="icon-btn" style={{ width: 32 }} onClick={() => setWs(addDays(ws, 7))} aria-label="Next week">{Icon.right}</button>
      </div>
      {days.map(d => { const dk = key(d.date), past = dk < key(today()); return <div key={dk} style={{ borderTop: '1px solid var(--line)', padding: '12px 0', display: 'flex', gap: 14 }}>
        <div style={{ width: 48, flex: 'none' }} className={dk === key(today()) ? '' : 'sub'}><b>{DOW[d.date.getDay()]}</b><div className="tiny">{d.date.getDate()} {MON[d.date.getMonth()]}</div></div>
        <div className="grow">{d.sessions.map(s => { const l = logOf(s); return <div key={s.key} style={{ opacity: past && !l && s.sport !== 'rest' ? .55 : 1 }}><SessionRow s={s} log={l} onOpen={() => setLogFor({ s, l })} /></div> })}
          {!d.sessions.length && <span className="empty">—</span>}</div></div> })}
      {extra.length > 0 && <div className="tiny sub" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>Extra: {extra.map(l => `${l.data.title} (${fmtMin(l.data.minutes)})`).join(', ')}</div>}
    </div>

    <div className="grid">
      <div className="card"><h2>Recent activity</h2><div className="list">{recent.map(l => <div className="li" key={l.id} style={{ cursor: 'pointer' }} onClick={() => setLogFor({ l })}>
        <span className="dot" style={{ background: sportColor(l.data.sport) }} /><div className="t">{l.data.title}<div className="tiny sub">{fmtDay(parseKey(l.data.date))} · {fmtMin(l.data.minutes)}{l.data.km ? ` · ${l.data.km} ${l.data.sport === 'swim' ? 'm' : 'km'}` : ''}{l.data.rpe ? ` · RPE ${l.data.rpe}` : ''}</div></div></div>)}
        {!recent.length && <div className="empty">Log your first session from Today or the week above.</div>}</div></div>
      <div className="card"><h2>Strength progress</h2><div className="list">{[...lifts].map(([n, v]) => <div className="li" key={n}><div className="t">{n}<div className="tiny sub">last {v.last} kg · best {v.best} kg</div></div>{v.last > v.first && <span className="chip accent">+{(v.last - v.first).toFixed(1).replace('.0', '')} kg</span>}</div>)}
        {!lifts.size && <div className="empty">Weights you log in gym sessions show up here.</div>}</div></div>
    </div>
    {logFor && <LogModal session={logFor.s} existing={logFor.l} onClose={() => setLogFor(null)} />}
  </div>
}
export { sessionsFor }
