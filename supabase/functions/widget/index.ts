// Read-only feed for Kyle's iPhone home-screen widget (Scriptable).
// GET ?t=<widget token>  -> today's schedule, training, and what's due soon.
// The token is created in the app (Settings -> Home screen widget) and only unlocks this summary.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sessionsFor } from './plan.ts'
import { addDays, key } from './dates.ts'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const DEFAULTS = { raceName: 'IRONMAN 70.3 Durban', raceDate: '2027-06-13', planStart: '2026-11-30', weeklyHours: 8, restDay: 1, habits: ['Training', 'Read', 'Plan tomorrow'] }
const COLOR: Record<string, string> = { swim: '#4cc9f0', bike: '#ffb703', run: '#ff6b4a', brick: '#ff6b4a', gym: '#b388ff', race: '#ff453a', event: '#0a84ff', exam: '#ff453a', due: '#ff9f0a' }
const OFFSET = 120 // South Africa, UTC+2, no DST
const pad = (n: number) => String(n).padStart(2, '0')
const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const toM = (t?: string) => { if (!t) return -1; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }

type Row = { time: string; end?: string; m: number; title: string; sub?: string; color: string; kind: string; done?: boolean }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const t = new URL(req.url).searchParams.get('t') || ''
    if (t.length < 20) return json({ error: 'missing token' }, 401)
    const { data: tok } = await db.from('widget_tokens').select('user_id').eq('token', t).maybeSingle()
    if (!tok) return json({ error: 'unknown token' }, 401)
    const uid = tok.user_id
    const all: any[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('items').select('id,kind,data').eq('user_id', uid).range(from, from + 999)
      if (error) throw error
      all.push(...data!); if (data!.length < 1000) break
    }
    const of = (k: string) => all.filter(i => i.kind === k)
    const settings = { ...DEFAULTS, ...(of('settings')[0]?.data || {}) }
    const course = (id?: string) => { const c = of('course').find(x => x.id === id); return c?.data }
    const hidden = new Set(settings.hiddenEvents || [])

    const now = new Date(Date.now() + OFFSET * 60000), nowM = now.getHours() * 60 + now.getMinutes()
    const t0 = new Date(now); t0.setHours(0, 0, 0, 0)

    const dayRows = (d: Date) => {
      const dk = key(d), rows: Row[] = [], allDay: Row[] = []
      for (const c of of('class')) {
        const k = c.data
        if (k.day !== d.getDay() || k.alt || (k.from && dk < k.from) || (k.to && dk > k.to) || (k.skip || []).includes(dk)) continue
        const co = course(k.course)
        rows.push({ time: k.start, end: k.end, m: toM(k.start), title: `${co?.code || co?.name || 'Class'}${k.kind ? ' ' + k.kind : ''}`, sub: k.venue, color: co?.color || '#8e8e93', kind: 'class' })
      }
      for (const e of of('event')) {
        if (hidden.has(e.id)) continue
        const x = e.data, s = String(x.start || ''), en = String(x.end || s)
        if (x.allDay) { if (s.slice(0, 10) <= dk && (en.slice(0, 10) >= dk)) allDay.push({ time: '', m: -1, title: x.title, sub: x.location, color: COLOR.event, kind: 'event' }); continue }
        if (s.slice(0, 10) !== dk) continue
        rows.push({ time: s.slice(11, 16), end: en.slice(11, 16), m: toM(s.slice(11, 16)), title: x.title, sub: x.location, color: COLOR.event, kind: 'event' })
      }
      for (const e of of('exam').filter(e => e.data.date === dk)) {
        const co = course(e.data.course), r = { title: `${e.data.title || 'Exam'}${co?.code ? ' · ' + co.code : ''}`, sub: e.data.venue, color: COLOR.exam, kind: 'exam' }
        if (e.data.time) rows.push({ ...r, time: e.data.time, end: hm(toM(e.data.time) + (e.data.mins || 120)), m: toM(e.data.time) }); else allDay.push({ ...r, time: '', m: -1 })
      }
      for (const a of of('assignment').filter(a => a.data.due === dk && !a.data.done)) {
        const co = course(a.data.course), r = { title: `${a.data.title} due`, sub: co?.code, color: COLOR.due, kind: 'due' }
        if (a.data.time) rows.push({ ...r, time: a.data.time, m: toM(a.data.time) }); else allDay.push({ ...r, time: '', m: -1 })
      }
      const training = sessionsFor(d, settings).filter((s: any) => s.sport !== 'rest').map((s: any) => ({
        title: s.title, sport: s.sport, minutes: s.minutes, time: s.time || '', color: COLOR[s.sport] || '#8e8e93',
        done: of('log').some(l => l.data.sessionKey === s.key || (l.data.date === dk && l.data.sport === s.sport)),
      }))
      for (const s of training) if (s.time) rows.push({ time: s.time, end: hm(toM(s.time) + s.minutes), m: toM(s.time), title: s.title, sub: `${s.minutes} min`, color: s.color, kind: 'training', done: s.done })
      rows.sort((a, b) => a.m - b.m)
      return { date: dk, rows, allDay, training }
    }

    const today = dayRows(t0), tomorrow = dayRows(addDays(t0, 1))
    const upcoming = today.rows.filter(r => (toM(r.end) > 0 ? toM(r.end) : r.m + 30) > nowM)
    const next = upcoming[0] || null
    const soon: { date: string; title: string; color: string }[] = []
    for (let i = 1; i <= 7; i++) {
      const dk = key(addDays(t0, i))
      for (const a of of('assignment').filter(a => a.data.due === dk && !a.data.done)) soon.push({ date: dk, title: `${a.data.title}${course(a.data.course)?.code ? ' · ' + course(a.data.course).code : ''}`, color: COLOR.due })
      for (const e of of('exam').filter(e => e.data.date === dk)) soon.push({ date: dk, title: `${e.data.title || 'Exam'}${course(e.data.course)?.code ? ' · ' + course(e.data.course).code : ''}`, color: COLOR.exam })
    }
    const raceDays = Math.round((Date.parse(settings.raceDate + 'T00:00:00Z') - Date.parse(key(t0) + 'T00:00:00Z')) / 864e5)
    return json({ now: `${key(t0)}T${hm(nowM)}`, today, tomorrow, upcoming, next, soon: soon.slice(0, 6), race: { name: settings.raceName, days: raceDays } })
  } catch (e) {
    console.error(e)
    return json({ error: String((e as Error).message || e) }, 500)
  }
})
