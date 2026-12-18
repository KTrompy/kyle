// Copied from src/plan.ts for the edge function. Keep in sync.
import { addDays, daysBetween, key, parseKey, startOfWeek } from './dates.ts'
type Settings = any

export type Sport = 'swim' | 'bike' | 'run' | 'gym' | 'brick' | 'rest' | 'race'
export type Exercise = { name: string; sets: number; reps: string }
export type Session = { key: string; date: string; sport: Sport; title: string; minutes: number; detail: string; exercises?: Exercise[]; edited?: boolean; time?: string }
export type Phase = 'Base' | 'Build 1' | 'Build 2' | 'Peak' | 'Taper' | 'Race week'
export type WeekInfo = { index: number; weeksOut: number; phase: Phase; recovery: boolean; start: Date; total: number }

export function weekInfo(date: Date, s: Settings): WeekInfo | null {
  const start = startOfWeek(parseKey(s.planStart))
  const raceWeek = startOfWeek(parseKey(s.raceDate))
  const total = Math.round(daysBetween(start, raceWeek) / 7) + 1
  const ws = startOfWeek(date)
  const index = Math.round(daysBetween(start, ws) / 7)
  if (index < 0 || index >= total) return null
  const weeksOut = total - 1 - index
  const phase: Phase = weeksOut === 0 ? 'Race week' : weeksOut <= 2 ? 'Taper' : weeksOut <= 6 ? 'Peak' : weeksOut <= 12 ? 'Build 2' : weeksOut <= 18 ? 'Build 1' : 'Base'
  const recovery = weeksOut >= 7 && (weeksOut - 7) % 4 === 0 && index > 0
  return { index, weeksOut, phase, recovery, start: ws, total }
}

const VOL: Record<string, number[]> = {
  'Base':    [45, 45, 60, 110, 40, 55, 45, 0, 8, 4],
  'Build 1': [50, 55, 70, 150, 45, 75, 40, 15, 8, 4],
  'Build 2': [55, 60, 75, 180, 50, 90, 35, 20, 8, 3],
  'Peak':    [60, 60, 75, 210, 50, 100, 30, 30, 8, 3],
  'Taper':   [45, 45, 60, 150, 40, 70, 30, 15, 0, 0],
}
const r5 = (n: number) => Math.max(10, Math.round(n / 5) * 5)

// Server copy: session titles/durations only (descriptions shortened; reminders don't need the full text)
export function sessionsFor(date: Date, s: Settings): Session[] {
  const moves = s.moves || {}, dk = key(date)
  const edit = (x: Session): Session => { const o = moves[x.key]; return o ? { ...x, date: o.date || x.date, title: o.title || x.title, minutes: o.minutes ?? x.minutes, detail: o.detail ?? x.detail, time: o.time, edited: true } : x }
  const own = baseSessions(date, s).filter(x => { const o = moves[x.key]; return !o || (!o.skip && (!o.date || o.date === dk)) }).map(edit)
  const moved = Object.entries(moves).filter(([k, o]: any) => o.date === dk && !o.skip && k.slice(0, 10) !== dk)
    .flatMap(([k]) => baseSessions(parseKey(k.slice(0, 10)), s).filter(x => x.key === k).map(edit))
  const all = [...own, ...moved]
  return all.length > 1 ? all.filter(x => x.sport !== 'rest') : all
}

export function baseSessions(date: Date, s: Settings): Session[] {
  const w = weekInfo(date, s); if (!w) return []
  const dk = key(date)
  let t = (date.getDay() + 6) % 7
  const rest = (s.restDay + 6) % 7
  if (t === rest) t = 0; else if (t === 0) t = rest
  const mk = (slot: string, sport: Sport, title: string, minutes: number, detail = ''): Session =>
    ({ key: `${dk}:${slot}`, date: dk, sport, title, minutes: sport === 'rest' || sport === 'race' ? minutes : r5(minutes), detail })
  if (w.phase === 'Race week') {
    if (dk === s.raceDate) return [mk('race', 'race', s.raceName, 0, '1.9 km swim, 90 km bike, 21.1 km run. You have got this.')]
    return ([
      [mk('rest', 'rest', 'Rest', 0)], [mk('swim', 'swim', 'Swim openers', 30)], [mk('bike', 'bike', 'Bike openers', 40)], [mk('run', 'run', 'Run openers', 25)],
      [mk('swim', 'swim', 'Easy swim', 20)], [mk('bike', 'bike', 'Shakeout ride', 20), mk('brick', 'brick', 'Shakeout run', 10)], [mk('rest', 'rest', 'Rest', 0)],
    ][t])
  }
  const v = VOL[w.phase]
  const phaseStartOut = ({ 'Base': w.total - 1, 'Build 1': 18, 'Build 2': 12, 'Peak': 6, 'Taper': 2 } as any)[w.phase]
  const step = Math.max(0, phaseStartOut - w.weeksOut)
  let f = Math.min(1.4, Math.max(0.6, s.weeklyHours / 8))
  if (w.phase === 'Taper') f *= w.weeksOut === 1 ? 0.6 : 0.85
  if (w.recovery) f *= 0.65
  const longBike = (v[3] + v[8] * step) * f, longRun = (v[5] + v[9] * step) * f
  const gymOnFri = w.phase === 'Base' || w.phase === 'Build 1'
  const brick = w.recovery ? 0 : v[7] * Math.min(1.2, f)
  const gymMin = v[6] * Math.min(1, f + 0.2)
  const test = (w.phase === 'Build 1' || w.phase === 'Build 2') && step === 0 && !w.recovery
  if (test && t === 1) return [mk('swim', 'swim', 'Swim test: 400 m time trial', 40), mk('gym', 'gym', 'Gym A: legs & core', gymMin)]
  if (test && t === 2) return [mk('bike', 'bike', 'Bike test: 20 min effort', 60)]
  if (test && t === 3) return [mk('run', 'run', 'Run test: 5 km time trial', 45)]
  if (w.weeksOut === 5 && !w.recovery && t === 5) return [mk('bike', 'bike', 'Race rehearsal ride', longBike), mk('brick', 'brick', 'Rehearsal brick run', Math.max(30, brick))]
  switch (t) {
    case 0: return [mk('rest', 'rest', 'Rest day', 0)]
    case 1: return [mk('swim', 'swim', 'Swim: technique & intervals', v[0] * f), ...(w.phase === 'Taper' && w.weeksOut === 1 ? [] : [mk('gym', 'gym', 'Gym A: legs & core', gymMin)])]
    case 2: return [mk('bike', 'bike', 'Bike: quality', v[2] * f)]
    case 3: return [mk('run', 'run', 'Run: quality', v[4] * f)]
    case 4: return [mk('swim', 'swim', 'Swim: endurance', v[1] * f), ...(gymOnFri ? [mk('gym2', 'gym', 'Gym B: upper & posterior', gymMin)] : [])]
    case 5: return [mk('bike', 'bike', 'Long ride', longBike), ...(brick > 0 && w.phase !== 'Base' ? [mk('brick', 'brick', 'Brick run', brick)] : [])]
    case 6: return [mk('run', 'run', 'Long run', longRun)]
  }
  return []
}

export function weekSessions(weekStart: Date, s: Settings) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map(d => ({ date: d, sessions: sessionsFor(d, s) }))
}
