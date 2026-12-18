import { addDays, daysBetween, key, parseKey, today } from './dates'
import { baseSessions, planWeeks, sessionsFor, weekInfo } from './plan'
import type { Settings } from './store'

// Why a due date or exam lands at an awkward time for training, or null.
export function trainingClash(dk: string, s: Settings): string | null {
  const d = parseKey(dk), toRace = daysBetween(d, parseKey(s.raceDate))
  if (toRace >= 0 && toRace <= 3) return toRace === 0 ? 'Race day' : `${toRace} day${toRace > 1 ? 's' : ''} before your race`
  if (toRace < 0 && toRace >= -2) return 'Right after your race'
  const long = [d, addDays(d, -1)].flatMap(x => sessionsFor(x, s)).find(x => x.minutes >= 120)
  if (long) return `${long.title} ${key(addDays(d, -1)) === long.date ? 'the day before' : 'that day'}`
  const w = weekInfo(d, s)
  if (w && (w.phase === 'Peak' || w.phase === 'Build 2') && !w.recovery) {
    const pw = planWeeks(s)[w.index]
    if (pw && pw.total > s.weeklyHours * 60 * 1.1) return `Big training week (${Math.round(pw.total / 60)}h)`
  }
  return null
}

export type Busy = { start: number; end: number } // minutes from midnight
export type Block = { date: string; start: string; end: string; minutes: number }
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// Study windows: Thursday is a study day; other weekdays get one block in the working day; weekends
// only in the afternoon (mornings are long ride / long run).
function windows(d: Date): { from: number; to: number; len: number; max: number } {
  const wd = d.getDay()
  if (wd === 4) return { from: 8 * 60, to: 17 * 60, len: 120, max: 3 }
  if (wd === 0 || wd === 6) return { from: 13 * 60, to: 18 * 60, len: 120, max: 1 }
  return { from: 8 * 60, to: 18 * 60, len: 90, max: 1 }
}

export function freeBlocks(d: Date, busy: Busy[]): Block[] {
  const w = windows(d), out: Block[] = []
  const b = [...busy].sort((x, y) => x.start - y.start)
  let t = w.from
  while (out.length < w.max && t + w.len <= w.to) {
    const hit = b.find(x => x.start < t + w.len + 15 && x.end + 15 > t)
    if (hit) { t = Math.ceil((hit.end + 15) / 30) * 30; continue }
    out.push({ date: key(d), start: hm(t), end: hm(t + w.len), minutes: w.len })
    b.push({ start: t, end: t + w.len }); t += w.len + 30
  }
  return out
}

// Fill study blocks backwards from each exam (up to 3 weeks out), Thursdays first.
export function planStudy(exams: { id: string; date: string; label: string; have: number }[], busyOn: (d: Date) => Busy[], hours: number) {
  const plan: (Block & { exam: string; label: string })[] = []
  const extra = new Map<string, Busy[]>()
  const busy = (d: Date) => [...busyOn(d), ...(extra.get(key(d)) || [])]
  const t0 = addDays(today(), 1)
  for (const ex of [...exams].sort((a, b) => a.date.localeCompare(b.date))) {
    let need = hours * 60 - ex.have
    const days: Date[] = []
    for (let d = addDays(parseKey(ex.date), -1); d >= t0 && daysBetween(d, parseKey(ex.date)) <= 21; d = addDays(d, -1)) days.push(d)
    const order = [...days.filter(d => d.getDay() === 4), ...days.filter(d => d.getDay() !== 4)]
    for (const d of order) {
      if (need <= 0) break
      for (const bl of freeBlocks(d, busy(d))) {
        if (need <= 0) break
        plan.push({ ...bl, exam: ex.id, label: ex.label }); need -= bl.minutes
        const m = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3))
        extra.set(bl.date, [...(extra.get(bl.date) || []), { start: m(bl.start), end: m(bl.end) }])
      }
    }
  }
  return plan.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
}
export { baseSessions }
