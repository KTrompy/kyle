import { addDays, daysBetween, key, parseKey, startOfWeek } from './dates'
import type { Settings } from './store'

export type Sport = 'swim' | 'bike' | 'run' | 'gym' | 'brick' | 'rest' | 'race'
export type Exercise = { name: string; sets: number; reps: string }
export type Session = { key: string; date: string; sport: Sport; title: string; minutes: number; detail: string; exercises?: Exercise[]; edited?: boolean; time?: string }
export type Phase = 'Base' | 'Build 1' | 'Build 2' | 'Peak' | 'Taper' | 'Race week'
export type WeekInfo = { index: number; weeksOut: number; phase: Phase; recovery: boolean; start: Date; total: number }

export const SPORT_LABEL: Record<Sport, string> = { swim: 'Swim', bike: 'Bike', run: 'Run', gym: 'Gym', brick: 'Brick run', rest: 'Rest', race: 'Race' }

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

// minutes at "8 hours/week": [swimA, swimB, bikeQ, longBike, runQ, longRun, gym, brick, longBikeStep, longRunStep]
const VOL: Record<Exclude<Phase, 'Race week'>, number[]> = {
  'Base':    [45, 45, 60, 110, 40, 55, 45, 0, 8, 4],
  'Build 1': [50, 55, 70, 150, 45, 75, 40, 15, 8, 4],
  'Build 2': [55, 60, 75, 180, 50, 90, 35, 20, 8, 3],
  'Peak':    [60, 60, 75, 210, 50, 100, 30, 30, 8, 3],
  'Taper':   [45, 45, 60, 150, 40, 70, 30, 15, 0, 0],
}
const r5 = (n: number) => Math.max(10, Math.round(n / 5) * 5)

const D = {
  swimA: {
    'Base': 'Technique. WU 300 easy · drills 8×50 (catch-up, fingertip drag, 6-kick switch) 20s rest · main 8×100 steady RPE 5, 20s rest · CD 200.',
    'Build': 'Speed endurance. WU 400 · drills 4×50 · main 10×100 at RPE 7, 15s rest · CD 200.',
    'Peak': 'Race effort. WU 400 · main 3×500 at 70.3 effort (RPE 6), 30s rest, sight every 6–8 strokes · CD 200.',
  },
  swimB: {
    'Base': 'Endurance. 3–4×400 easy with 30s rest. Long, smooth stroke, bilateral breathing.',
    'Build': 'Endurance. WU 300 · 2×800 steady (RPE 5–6), 45s rest · CD 200.',
    'Peak': 'Open water if you can: 1.9–2 km continuous at race effort with sighting. Pool: 1900 m continuous.',
  },
  bikeQ: {
    'Base': 'Z2 + cadence. 10 min easy · 4×5 min high cadence (95–100 rpm), rest of ride easy Z2 (RPE 3–4). Trainer is fine.',
    'Build 1': 'Sweet spot. 15 min WU · 3×12 min at RPE 6–7, 4 min easy between · CD.',
    'Build 2': 'Threshold. 15 min WU · 4×10 min at RPE 7–8, 3 min easy · CD.',
    'Peak': 'Race pace. 15 min WU · 2×25 min at 70.3 effort (RPE 6), 5 min easy · CD.',
  },
  longBike: {
    'Base': 'Long steady ride in Z2 (RPE 3–4, you can chat). Eat and drink every 20 min.',
    'Build': 'Long Z2 ride, last 30–45 min at 70.3 effort. Practise race fuelling (60–90 g carbs/h).',
    'Peak': 'Long ride with 3×20 min at race effort. Full race-day nutrition rehearsal.',
  },
  brick: 'Straight off the bike: first 5 min easy, then settle into 70.3 run effort (RPE 6). Practise quick transition.',
  runQ: {
    'Base': 'Easy Z2 run (RPE 3–4) + 6×20s relaxed strides at the end.',
    'Build 1': 'Tempo. 10 min easy · 2×10 min at RPE 6–7 (2 min jog) · 10 min easy.',
    'Build 2': 'Intervals. 10 min easy · 5×4 min at RPE 8 (2 min jog) · 10 min easy.',
    'Peak': 'Race pace. 10 min easy · 3×10 min at 70.3 run effort (RPE 6–7), 2 min jog · CD.',
  },
  longRun: {
    'Base': 'Long easy run, Z2. Walk breaks are fine; time on feet is what counts.',
    'Build': 'Long Z2 run, final 15–20 min at 70.3 run effort.',
    'Peak': 'Long run with the middle 30–40 min at race effort. Practise gels.',
  },
}
const GYM_A: Record<string, Exercise[]> = {
  base: [{ name: 'Back squat', sets: 3, reps: '8' }, { name: 'Romanian deadlift', sets: 3, reps: '8' }, { name: 'Bulgarian split squat', sets: 3, reps: '10/leg' }, { name: 'Calf raise', sets: 3, reps: '15' }, { name: 'Dead bug', sets: 3, reps: '10' }, { name: 'Side plank', sets: 3, reps: '30s' }],
  build: [{ name: 'Back squat', sets: 3, reps: '5' }, { name: 'Romanian deadlift', sets: 3, reps: '6' }, { name: 'Bulgarian split squat', sets: 3, reps: '8/leg' }, { name: 'Single-leg calf raise', sets: 3, reps: '12' }, { name: 'Pallof press', sets: 3, reps: '10' }],
  peak: [{ name: 'Back squat', sets: 2, reps: '5' }, { name: 'Romanian deadlift', sets: 2, reps: '6' }, { name: 'Single-leg calf raise', sets: 2, reps: '12' }, { name: 'Dead bug', sets: 2, reps: '10' }],
}
const GYM_B: Exercise[] = [{ name: 'Pull-ups', sets: 3, reps: '6–8' }, { name: 'Bench press / push-ups', sets: 3, reps: '8' }, { name: 'Single-arm row', sets: 3, reps: '10' }, { name: 'Step-ups', sets: 3, reps: '10/leg' }, { name: 'Hip thrust', sets: 3, reps: '10' }, { name: 'Plank', sets: 3, reps: '45s' }]

const fam = (p: Phase) => p === 'Base' ? 'Base' : p.startsWith('Build') ? 'Build' : 'Peak'
const qk = (p: Phase) => (p === 'Taper' ? 'Peak' : p) as 'Base' | 'Build 1' | 'Build 2' | 'Peak'

// the plan as generated, then with Kyle's own moves/edits applied
export function sessionsFor(date: Date, s: Settings): Session[] {
  const moves = s.moves || {}, dk = key(date)
  const edit = (x: Session): Session => { const o = moves[x.key]; return o ? { ...x, date: o.date || x.date, title: o.title || x.title, minutes: o.minutes ?? x.minutes, detail: o.detail ?? x.detail, time: o.time, edited: true } : x }
  const own = baseSessions(date, s).filter(x => { const o = moves[x.key]; return !o || (!o.skip && (!o.date || o.date === dk)) }).map(edit)
  const moved = Object.entries(moves).filter(([k, o]) => o.date === dk && !o.skip && k.slice(0, 10) !== dk)
    .flatMap(([k]) => baseSessions(parseKey(k.slice(0, 10)), s).filter(x => x.key === k).map(edit))
  const all = [...own, ...moved]
  return all.length > 1 ? all.filter(x => x.sport !== 'rest') : all
}

export function baseSessions(date: Date, s: Settings): Session[] {
  const w = weekInfo(date, s); if (!w) return []
  const dk = key(date)
  // template day index Mon=0..Sun=6, swapping the chosen rest day with Monday
  let t = (date.getDay() + 6) % 7
  const rest = (s.restDay + 6) % 7
  if (t === rest) t = 0; else if (t === 0) t = rest
  const mk = (slot: string, sport: Sport, title: string, minutes: number, detail: string, exercises?: Exercise[]): Session =>
    ({ key: `${dk}:${slot}`, date: dk, sport, title, minutes: sport === 'rest' || sport === 'race' ? minutes : r5(minutes), detail, exercises })

  if (w.phase === 'Race week') {
    const raceIsToday = dk === s.raceDate
    if (raceIsToday) return [mk('race', 'race', s.raceName, 0, '1.9 km swim · 90 km bike · 21.1 km run. Start steady, trust the training, fuel early. You’ve got this.')]
    return ([
      [mk('rest', 'rest', 'Rest', 0, 'Full rest. Sort your race kit list.')],
      [mk('swim', 'swim', 'Swim openers', 30, 'WU 300 · 4×100 at race effort, 30s rest · 200 easy.')],
      [mk('bike', 'bike', 'Bike openers', 40, 'Easy spin with 3×2 min at race effort.')],
      [mk('run', 'run', 'Run openers', 25, 'Easy run with 4×30s at race pace.')],
      [mk('swim', 'swim', 'Easy swim', 20, 'Loose and easy. Check goggles and wetsuit.')],
      [mk('bike', 'bike', 'Shakeout ride', 20, 'Easy, check the bike after travel.'), mk('brick', 'brick', 'Shakeout run', 10, 'Very easy, 3 short pickups.')],
      [mk('rest', 'rest', 'Rest', 0, 'Race week rest.')],
    ][t])
  }

  const v = VOL[w.phase as keyof typeof VOL]
  const phaseStartOut = { 'Base': w.total - 1, 'Build 1': 18, 'Build 2': 12, 'Peak': 6, 'Taper': 2 }[w.phase as keyof typeof VOL]
  const step = Math.max(0, phaseStartOut - w.weeksOut)
  let f = Math.min(1.4, Math.max(0.6, s.weeklyHours / 8))
  if (w.phase === 'Taper') f *= w.weeksOut === 1 ? 0.6 : 0.85
  if (w.recovery) f *= 0.65
  const longBike = (v[3] + v[8] * step) * f, longRun = (v[5] + v[9] * step) * f
  const F = fam(w.phase), Q = qk(w.phase)
  const taperNote = w.phase === 'Taper' ? ' Taper: shorter, keep it sharp.' : w.recovery ? ' Recovery week: easy, reduced volume.' : ''
  const gymOnFri = w.phase === 'Base' || w.phase === 'Build 1'
  const gymA = w.phase === 'Base' ? GYM_A.base : w.phase.startsWith('Build') ? GYM_A.build : GYM_A.peak
  const brick = w.recovery ? 0 : v[7] * Math.min(1.2, f)

  // fitness checks in the first week of Build 1 and Build 2: they set your effort levels for the block ahead
  const test = (w.phase === 'Build 1' || w.phase === 'Build 2') && step === 0 && !w.recovery
  if (test && t === 1) return [mk('swim', 'swim', 'Swim test: 400 m time trial', 40, 'WU 300 easy + 4×50 build · 400 m all-out but even, note your time · 200 easy. Your 100 m pace = time ÷ 4; use it to set swim efforts for this block.'), mk('gym', 'gym', 'Gym A: legs & core', v[6] * Math.min(1, f + 0.2), 'Strength for injury-proofing. Controlled tempo, 2 reps in reserve.', gymA)]
  if (test && t === 2) return [mk('bike', 'bike', 'Bike test: 20 min effort', 60, '15 min easy with 3×1 min fast · 5 min easy · 20 min as hard as you can hold evenly · 15 min easy. Note average speed (or power) and how it felt; 95% of it is your threshold.')]
  if (test && t === 3) return [mk('run', 'run', 'Run test: 5 km time trial', 45, '15 min easy + 4 strides · 5 km hard and even (flat route or track) · 10 min easy. Note the time: race run effort sits around 85–90% of this pace.')]
  // race rehearsal 5 weeks out: full kit, race nutrition, race-time start
  if (w.weeksOut === 5 && !w.recovery && t === 5) return [mk('bike', 'bike', 'Race rehearsal ride', longBike, 'Dress rehearsal: start at your race start time, race kit and bike setup, 70.3 effort for the middle 60–90 min, full race fuelling (60–90 g carbs/h).'), mk('brick', 'brick', 'Rehearsal brick run', Math.max(30, brick), 'Straight off the bike at race effort. Practise transition and gels.')]

  switch (t) {
    case 0: return [mk('rest', 'rest', 'Rest day', 0, 'Recovery: sleep, mobility, 10 min stretching.')]
    case 1: return [
      mk('swim', 'swim', 'Swim: technique & intervals', v[0] * f, D.swimA[F] + taperNote),
      ...(w.phase === 'Taper' && w.weeksOut === 1 ? [] : [mk('gym', 'gym', 'Gym A: legs & core', v[6] * Math.min(1, f + 0.2), 'Strength for injury-proofing. Controlled tempo, 2 reps in reserve.', gymA)]),
    ]
    case 2: return [mk('bike', 'bike', 'Bike: quality', v[2] * f, D.bikeQ[Q] + taperNote)]
    case 3: return [mk('run', 'run', 'Run: quality', v[4] * f, (w.recovery ? D.runQ['Base'] : D.runQ[Q]) + taperNote)]
    case 4: return [
      mk('swim', 'swim', 'Swim: endurance', v[1] * f, D.swimB[F] + taperNote),
      ...(gymOnFri ? [mk('gym2', 'gym', 'Gym B: upper & posterior', v[6] * Math.min(1, f + 0.2), 'Pulling strength for swimming, hip strength for running.', GYM_B)] : []),
    ]
    case 5: return [
      mk('bike', 'bike', 'Long ride', longBike, (w.recovery ? D.longBike['Base'] : D.longBike[F]) + taperNote),
      ...(brick > 0 && w.phase !== 'Base' ? [mk('brick', 'brick', 'Brick run', brick, D.brick)] : []),
    ]
    case 6: return [mk('run', 'run', 'Long run', longRun, (w.recovery ? D.longRun['Base'] : D.longRun[F]) + taperNote)]
  }
  return []
}

export function weekSessions(weekStart: Date, s: Settings) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map(d => ({ date: d, sessions: sessionsFor(d, s) }))
}
// the whole plan, week by week, for the overview
export function planWeeks(s: Settings) {
  const start = startOfWeek(parseKey(s.planStart)), w0 = weekInfo(start, s); if (!w0) return []
  return Array.from({ length: w0.total }, (_, i) => {
    const ws = addDays(start, i * 7), w = weekInfo(ws, s)!
    const ss = Array.from({ length: 7 }, (_, d) => baseSessions(addDays(ws, d), s)).flat().filter(x => x.sport !== 'rest' && x.sport !== 'race')
    const by = (sp: Sport[]) => ss.filter(x => sp.includes(x.sport)).reduce((a, x) => a + x.minutes, 0)
    const longest = (sp: Sport) => Math.max(0, ...ss.filter(x => x.sport === sp).map(x => x.minutes))
    const key = ss.some(x => /test/i.test(x.title)) ? 'Fitness tests' : ss.find(x => /rehearsal/i.test(x.title)) ? 'Race rehearsal' : undefined
    return { ...w, swim: by(['swim']), bike: by(['bike']), run: by(['run', 'brick']), gym: by(['gym']), total: by(['swim', 'bike', 'run', 'brick', 'gym']), weeks: w.total, longRide: longest('bike'), longRun: longest('run'), key }
  })
}
export const isTrainingDay = (date: Date, s: Settings) => sessionsFor(date, s).some(x => x.sport !== 'rest')
