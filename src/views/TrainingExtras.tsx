import { useState } from 'react'
import { useStore } from '../store'
import { addDays, fmtDay, fmtMin, key, MON, parseKey, startOfWeek, today } from '../dates'
import { planWeeks, weekSessions } from '../plan'
import { Log } from '../log'
import { Bars, LineChart, Meter, StackBars } from '../charts'
import { Seg, sportColor } from '../ui'

const FOCUS: Record<string, string> = { 'Base': 'Aerobic engine, technique and strength. Mostly easy.', 'Build 1': 'Sweet spot and tempo, longer rides. Starts with fitness tests.', 'Build 2': 'Threshold work and bricks. Starts with a second round of tests.', 'Peak': 'Race-specific efforts and a full race rehearsal.', 'Taper': 'Volume drops, keep it sharp.', 'Race week': 'Openers, rest, race.' }
const h = (m: number) => (m / 60).toFixed(1).replace('.0', '') + 'h'

export function FullPlan() {
  const { settings } = useStore()
  const weeks = planWeeks(settings)
  const cur = startOfWeek(today())
  if (!weeks.length) return null
  const phases: { phase: string; from: number; to: number }[] = []
  weeks.forEach((w, i) => { const p = phases[phases.length - 1]; if (p && p.phase === w.phase) p.to = i; else phases.push({ phase: w.phase, from: i, to: i }) })
  const marks = weeks.map((w, i) => ({ w, i })).filter(x => x.w.key)
  return <div className="card" style={{ gridColumn: '1/-1' }}>
    <div className="row between"><h2 style={{ margin: 0 }}>Full plan</h2><span className="tiny sub">{weeks.length} weeks · {fmtDay(parseKey(settings.planStart))} to race day</span></div>
    <div style={{ marginTop: 12 }}>
      <StackBars colors={['swim', 'bike', 'run', 'gym'].map(sportColor)} names={['Swim', 'Bike', 'Run', 'Gym']} fmt={v => v ? Math.round(v / 60) + 'h' : '0'}
        data={weeks.map((w, i) => ({ label: w.phase === 'Race week' ? 'Race' : w.phase, mark: phases.some(p => p.from === i), current: key(w.start) === key(cur), faded: w.start < cur && key(w.start) !== key(cur), parts: [w.swim, w.bike, w.run, w.gym],
          tip: <><b>Week {i + 1} · {w.phase}{w.recovery ? ' (recovery)' : ''}</b><div>{fmtDay(w.start)} · {fmtMin(w.total)} total</div><div className="sub">Swim {h(w.swim)} · Bike {h(w.bike)} · Run {h(w.run)} · Gym {h(w.gym)}</div><div className="sub">Long ride {fmtMin(w.longRide)} · long run {fmtMin(w.longRun)}</div>{w.key && <div>★ {w.key}</div>}</> }))} />
    </div>
    <div className="phase-list">{phases.map(p => { const a = weeks[p.from], b = weeks[p.to]; const now = cur >= a.start && cur <= b.start
      return <div key={p.phase} className={'ph' + (now ? ' now' : '')}><div className="row between"><b>{p.phase}</b><span className="tiny sub">wk {p.from + 1}{p.to > p.from ? `–${p.to + 1}` : ''}</span></div>
        <div className="tiny sub">{a.start.getDate()} {MON[a.start.getMonth()]} – {addDays(b.start, 6).getDate()} {MON[addDays(b.start, 6).getMonth()]} · up to {h(Math.max(...weeks.slice(p.from, p.to + 1).map(w => w.total)))}/wk</div>
        <div className="small" style={{ marginTop: 4 }}>{FOCUS[p.phase]}</div></div> })}</div>
    {marks.length > 0 && <div className="tiny sub" style={{ marginTop: 10 }}>Milestones: {marks.map(m => `${m.w.key} (week ${m.i + 1})`).join(' · ')}. Every 4th week is a lighter recovery week.</div>}
  </div>
}

export function Progress() {
  const { of, settings } = useStore()
  const logs = of<Log>('log')
  const [sport, setSport] = useState<'swim' | 'bike' | 'run'>('run')
  const ws0 = startOfWeek(today())
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(ws0, -7 * (11 - i)))
  const inWeek = (w: Date, l: { data: Log }) => l.data.date >= key(w) && l.data.date < key(addDays(w, 7))
  const dist = weeks.map(w => { const ls = logs.filter(l => inWeek(w, l) && (l.data.sport === sport || (sport === 'run' && l.data.sport === 'brick')) && l.data.km); const v = ls.reduce((a, l) => a + (l.data.km || 0), 0); return { w, v: sport === 'swim' ? v / 1000 : v, n: ls.length } })
  const unit = 'km'
  // lifts: heaviest kg per session per exercise
  const names = [...new Set(logs.flatMap(l => (l.data.lifts || []).filter(x => parseFloat(x.kg)).map(x => x.name)))]
  const [lift, setLift] = useState<string>('')
  const ex = lift && names.includes(lift) ? lift : names[0]
  const lpts = ex ? logs.filter(l => l.data.lifts?.some(x => x.name === ex && parseFloat(x.kg))).sort((a, b) => a.data.date.localeCompare(b.data.date)).map(l => { const x = l.data.lifts!.find(x => x.name === ex)!; const d = parseKey(l.data.date); return { x: +d, y: parseFloat(x.kg), label: `${d.getDate()} ${MON[d.getMonth()]}`, tip: <><b>{x.kg} kg</b><div className="sub">{fmtDay(d)} · {x.sets}×{x.reps}</div></> } }) : []
  // race readiness over the last 4 full weeks
  const last4 = logs.filter(l => l.data.date >= key(addDays(ws0, -28)) && l.data.date < key(ws0))
  const planned = Array.from({ length: 4 }, (_, i) => weekSessions(addDays(ws0, -7 * (4 - i)), settings)).flat().flatMap(d => d.sessions).filter(s => s.sport !== 'rest' && s.sport !== 'race')
  const doneN = planned.filter(s => logs.some(l => l.data.sessionKey === s.key)).length
  const maxMin = (sp: string) => Math.max(0, ...last4.filter(l => l.data.sport === sp).map(l => l.data.minutes))
  const maxSwim = Math.max(0, ...last4.filter(l => l.data.sport === 'swim').map(l => l.data.km || 0))
  const r = [
    { label: 'Consistency', value: planned.length ? doneN / planned.length : 0, sub: `${doneN} of ${planned.length} planned sessions in the last 4 weeks` },
    { label: 'Swim endurance', value: maxSwim / 1900, sub: `Longest swim ${maxSwim ? Math.round(maxSwim) + ' m' : '—'} of 1900 m` },
    { label: 'Bike endurance', value: maxMin('bike') / 180, sub: `Longest ride ${maxMin('bike') ? fmtMin(maxMin('bike')) : '—'} of a 3h target` },
    { label: 'Run endurance', value: maxMin('run') / 105, sub: `Longest run ${maxMin('run') ? fmtMin(maxMin('run')) : '—'} of a 1h45 target` },
  ]
  const overall = r.reduce((a, x) => a + Math.min(1, x.value), 0) / r.length
  return <>
    <div className="card"><div className="row between"><h2 style={{ margin: 0 }}>Weekly distance</h2><Seg value={sport} options={[['swim', 'Swim'], ['bike', 'Bike'], ['run', 'Run']]} onChange={setSport} /></div>
      <div style={{ marginTop: 12 }}><Bars color={sportColor(sport)} fmt={v => (Math.round(v * 10) / 10) + ''} data={dist.map(d => ({ label: `${d.w.getDate()}/${d.w.getMonth() + 1}`, value: d.v, faded: key(d.w) === key(ws0), tip: <><b>{d.v.toFixed(1).replace('.0', '')} {unit}</b><div className="sub">Week of {fmtDay(d.w)} · {d.n} session{d.n === 1 ? '' : 's'}</div></> }))} /></div>
      <div className="tiny sub">Last 12 weeks, {unit}. This week is faded until it’s done. Only sessions logged with a distance count.</div></div>
    <div className="card"><div className="row between"><h2 style={{ margin: 0 }}>Lifts</h2>{names.length > 1 && <select value={ex} onChange={e => setLift(e.target.value)} style={{ maxWidth: 180 }}>{names.map(n => <option key={n}>{n}</option>)}</select>}</div>
      {lpts.length ? <div style={{ marginTop: 12 }}><LineChart pts={lpts} color="var(--gym)" fmt={v => Math.round(v) + ''} /><div className="tiny sub">{ex}: heaviest kg each session.{lpts.length > 1 ? ` ${lpts[lpts.length - 1].y >= lpts[0].y ? '+' : ''}${(lpts[lpts.length - 1].y - lpts[0].y).toFixed(1).replace('.0', '')} kg since ${lpts[0].label}.` : ''}</div></div>
        : <div className="empty" style={{ marginTop: 12 }}>Log gym sessions with weights and your lifts chart shows up here.</div>}</div>
    <div className="card"><div className="row between"><h2 style={{ margin: 0 }}>Race readiness</h2><b style={{ fontSize: 22 }}>{Math.round(overall * 100)}%</b></div>
      <div className="stack" style={{ marginTop: 12 }}>{r.map(x => <Meter key={x.label} {...x} />)}</div>
      <div className="tiny sub" style={{ marginTop: 8 }}>A rough guide from what you’ve logged. It should climb steadily as the plan builds; don’t chase it by adding extra sessions.</div></div>
  </>
}
