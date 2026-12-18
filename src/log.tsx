import { useState } from 'react'
import { useStore, Item } from './store'
import { Modal, Icon, sportColor } from './ui'
import { Session, Sport, SPORT_LABEL } from './plan'
import { fmtMin, key, today } from './dates'
import { haptic } from './feel'

export type GymSet = { name: string; sets: string; reps: string; kg: string }
export type Log = { date: string; sessionKey?: string; sport: Sport; title: string; minutes: number; km?: number; rpe?: number; notes?: string; lifts?: GymSet[] }

export function LogModal({ session, existing, sport: preset, onClose, onSaved }: { session?: Session; existing?: Item<Log>; sport?: Sport; onClose: () => void; onSaved?: () => void }) {
  const { add, update, remove, of } = useStore()
  const e = existing?.data
  const [sport, setSport] = useState<Sport>(e?.sport || session?.sport || preset || 'run')
  const [date, setDate] = useState(e?.date || session?.date || key(today()))
  const [minutes, setMinutes] = useState(String(e?.minutes ?? session?.minutes ?? ''))
  const [km, setKm] = useState(e?.km != null ? String(e.km) : '')
  const [rpe, setRpe] = useState(e?.rpe != null ? String(e.rpe) : '')
  const [notes, setNotes] = useState(e?.notes || '')
  // prefill gym with last weights used for each exercise
  const lastKg = (name: string) => {
    const ls = of<Log>('log').filter(l => l.data.lifts?.some(x => x.name === name)).sort((a, b) => b.data.date.localeCompare(a.data.date))
    return ls[0]?.data.lifts?.find(x => x.name === name)?.kg || ''
  }
  // no plan to copy: start from the last gym workout logged
  const lastGym = () => of<Log>('log').filter(l => l.data.lifts?.length).sort((a, b) => b.data.date.localeCompare(a.data.date))[0]?.data.lifts
  const [lifts, setLifts] = useState<GymSet[]>(e?.lifts || session?.exercises?.map(x => ({ name: x.name, sets: String(x.sets), reps: x.reps, kg: lastKg(x.name) })) || lastGym()?.map(x => ({ ...x })) || [{ name: '', sets: '3', reps: '8', kg: '' }])
  const endurance = sport === 'swim' || sport === 'bike' || sport === 'run' || sport === 'brick'
  const unit = sport === 'swim' ? 'm' : 'km'
  const pace = () => {
    const m = Number(minutes), d = Number(km); if (!m || !d) return ''
    if (sport === 'swim') { const s = m * 60 / (d / 100); return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /100m` }
    if (sport === 'bike') return `${(d / (m / 60)).toFixed(1)} km/h`
    const s = m * 60 / d; return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /km`
  }
  const save = async () => {
    const data: Log = { date, sessionKey: e?.sessionKey || session?.key, sport, title: session?.title || e?.title || SPORT_LABEL[sport], minutes: Number(minutes) || 0, notes: notes || undefined, rpe: rpe ? Number(rpe) : undefined }
    if (endurance && km) data.km = Number(km)
    if (sport === 'gym') data.lifts = lifts.filter(l => l.name.trim())
    haptic('success')
    if (existing) await update(existing.id, data); else await add('log', data)
    onSaved?.(); onClose()
  }
  const setLift = (i: number, p: Partial<GymSet>) => setLifts(ls => ls.map((l, j) => j === i ? { ...l, ...p } : l))
  return <Modal title={session ? session.title : existing ? 'Edit activity' : 'Log activity'} onClose={onClose}>
    <div className="form">
      {session && <p className="sub small" style={{ margin: 0 }}>Planned: {fmtMin(session.minutes)}. {session.detail}</p>}
      <div className="two">
        <label className="f">Type<select value={sport} onChange={e => setSport(e.target.value as Sport)}>
          {(['swim', 'bike', 'run', 'brick', 'gym'] as Sport[]).map(s => <option key={s} value={s}>{SPORT_LABEL[s]}</option>)}</select></label>
        <label className="f">Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      </div>
      <div className="two">
        <label className="f">Duration (min)<input inputMode="numeric" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
        {endurance ? <label className="f">Distance ({unit}){<input inputMode="decimal" value={km} onChange={e => setKm(e.target.value)} placeholder={sport === 'swim' ? 'e.g. 1500' : 'e.g. 10.5'} />}</label>
          : <label className="f">Effort (RPE 1–10)<input inputMode="numeric" value={rpe} onChange={e => setRpe(e.target.value)} /></label>}
      </div>
      {endurance && <div className="two">
        <label className="f">Effort (RPE 1–10)<input inputMode="numeric" value={rpe} onChange={e => setRpe(e.target.value)} placeholder="How hard did it feel?" /></label>
        <div className="f small sub" style={{ alignSelf: 'end', paddingBottom: 9 }}>{pace()}</div>
      </div>}
      {sport === 'gym' && <div>
        <div className="three tiny sub" style={{ marginBottom: 4 }}><span>Exercise</span><span>Sets</span><span>Reps</span><span>kg</span><span /></div>
        <div className="stack" style={{ display: 'grid', gap: 6 }}>{lifts.map((l, i) => <div className="three" key={i}>
          <input value={l.name} onChange={e => setLift(i, { name: e.target.value })} placeholder="Exercise" />
          <input value={l.sets} onChange={e => setLift(i, { sets: e.target.value })} inputMode="numeric" />
          <input value={l.reps} onChange={e => setLift(i, { reps: e.target.value })} />
          <input value={l.kg} onChange={e => setLift(i, { kg: e.target.value })} inputMode="decimal" placeholder="kg" />
          <button className="icon-btn kgup" onClick={() => setLift(i, { kg: String((parseFloat(l.kg) || 0) + 2.5) })} aria-label="Add 2.5 kg">+2.5</button>
        </div>)}</div>
        <button className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => setLifts(ls => [...ls, { name: '', sets: '3', reps: '8', kg: '' }])}>+ Add exercise</button>
      </div>}
      <label className="f">Notes<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="How did it go?" /></label>
      <div className="row between">
        {existing ? <button className="btn ghost" onClick={async () => { await remove(existing.id); onClose() }}>Delete</button> : <span />}
        <button className="btn primary" onClick={save}>Save</button>
      </div>
    </div>
  </Modal>
}

// one tap: log the session exactly as planned (gym copies the planned exercises with your last weights)
export function useQuickLog() {
  const { add, of } = useStore()
  return async (s: Session) => {
    haptic('success')
    const lastKg = (name: string) => of<Log>('log').filter(l => l.data.lifts?.some(x => x.name === name)).sort((a, b) => b.data.date.localeCompare(a.data.date))[0]?.data.lifts?.find(x => x.name === name)?.kg || ''
    const data: Log = { date: s.date, sessionKey: s.key, sport: s.sport, title: s.title, minutes: s.minutes }
    if (s.exercises) data.lifts = s.exercises.map(x => ({ name: x.name, sets: String(x.sets), reps: x.reps, kg: lastKg(x.name) }))
    return add('log', data)
  }
}

export function SessionRow({ s, log, onOpen }: { s: Session; log?: Item<Log>; onOpen: () => void }) {
  const rest = s.sport === 'rest'
  const quick = useQuickLog()
  const canQuick = !rest && s.sport !== 'race' && s.date <= key(today())
  return <div className="session">
    <div className="bar" style={{ background: sportColor(s.sport) }} />
    <div className="grow">
      <div className="row between">
        <h3>{s.title}</h3>
        {!rest && (log ? <button className="chip accent" style={{ border: 0, cursor: 'pointer' }} onClick={onOpen}><span style={{ width: 14, lineHeight: 0 }}>{Icon.check}</span>Done</button>
          : <span className="row" style={{ gap: 6 }}>{canQuick && <button className="btn sm done-q" onClick={() => quick(s)} title="Log it exactly as planned">✓ Done</button>}<button className="btn sm" onClick={onOpen}>Log</button></span>)}
      </div>
      <div className="meta">{rest ? 'Rest' : `${s.time ? s.time + ' · ' : ''}${SPORT_LABEL[s.sport]} · ${fmtMin(s.minutes)}`}{log && ` · did ${fmtMin(log.data.minutes)}${log.data.km ? ` · ${log.data.km}${s.sport === 'swim' ? ' m' : ' km'}` : ''}`}</div>
      <p>{s.detail}</p>
    </div>
  </div>
}
