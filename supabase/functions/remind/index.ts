// Reminders (web push) and the Claude weekly review for the Kyle app.
// POST {action:'cron'}   + header x-cron-secret: run every few minutes by pg_cron
// POST {action:'test'}   + user JWT: send a test notification to this user's devices
// POST {action:'review'} + user JWT: write this week's review with Claude now
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import Anthropic from 'npm:@anthropic-ai/sdk'
import { sessionsFor, weekInfo, weekSessions } from './plan.ts'
import { addDays, key, parseKey, startOfWeek } from './dates.ts'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

const DEFAULTS = { raceName: 'IRONMAN 70.3 Durban', raceDate: '2027-06-13', planStart: '2026-11-30', weeklyHours: 8, restDay: 1, habits: ['Training', 'Read', 'Plan tomorrow'] }
type Rem = { on?: boolean; training?: string; trainingNudge?: string; read?: string; plan?: string; classes?: boolean; deadlines?: boolean; review?: boolean }
const REM: Required<Rem> = { on: true, training: '06:30', trainingNudge: '19:30', read: '21:00', plan: '20:30', classes: true, deadlines: true, review: true }

let secrets: Record<string, string> | null = null
async function secret(name: string) {
  if (!secrets) { const { data } = await db.from('app_secrets').select('name,value'); secrets = Object.fromEntries((data || []).map((r: any) => [r.name, r.value])) }
  return secrets![name]
}

// South Africa has no daylight saving: wall-clock = UTC+2. Deno runs in UTC, so a Date shifted by +2h
// has local fields (getHours, getDay...) equal to Kyle's wall-clock, which is what plan.ts expects.
const OFFSET = 120
const localNow = () => new Date(Date.now() + OFFSET * 60000)
const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

async function loadUser(uid: string) {
  const all: any[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('items').select('id,kind,data').eq('user_id', uid).range(from, from + 999)
    if (error) throw error
    all.push(...data!); if (data!.length < 1000) break
  }
  const of = (k: string) => all.filter(i => i.kind === k)
  const settings = { ...DEFAULTS, ...(of('settings')[0]?.data || {}) }
  return { all, of, settings }
}

async function sendTo(uid: string, payload: { title: string; body: string; url?: string; tag?: string }) {
  webpush.setVapidDetails('mailto:noreply@kyle.app', await secret('vapid_public'), await secret('vapid_private'))
  const { data: subs } = await db.from('push_subs').select('id,sub').eq('user_id', uid)
  let ok = 0
  for (const s of subs || []) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 3600, urgency: 'high' }); ok++ }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subs').delete().eq('id', s.id); else console.error('push failed', e?.statusCode, e?.body) }
  }
  return ok
}
async function once(uid: string, tag: string, payload: { title: string; body: string; url?: string }) {
  const { error } = await db.from('push_log').insert({ user_id: uid, tag })
  if (error) return false // already sent
  await sendTo(uid, { ...payload, tag })
  return true
}

function classesOn(of: (k: string) => any[], d: Date) {
  const dk = key(d)
  return of('class').filter(c => c.data.day === d.getDay() && !c.data.alt && (!c.data.from || dk >= c.data.from) && (!c.data.to || dk <= c.data.to) && !(c.data.skip || []).includes(dk))
}
const courseCode = (of: (k: string) => any[], id?: string) => { const c = of('course').find(x => x.id === id); return c?.data.code || c?.data.name || '' }
const isDone = (of: (k: string) => any[], name: string, dk: string) => name === 'Training' ? of('log').some(l => l.data.date === dk) : of('habit').some(h => h.data.name === name && h.data.date === dk)
function streak(of: (k: string) => any[], name: string, today: Date, settings: any) {
  let d = addDays(today, -1), n = 0
  for (let i = 0; i < 400; i++, d = addDays(d, -1)) { if (isDone(of, name, key(d))) n++; else if (name === 'Training' && !sessionsFor(d, settings).some((s: any) => s.sport !== 'rest')) continue; else break }
  return n
}

async function runUser(uid: string) {
  const { of, settings } = await loadUser(uid)
  const r: Required<Rem> = { ...REM, ...(settings.reminders || {}) }
  if (!r.on) return []
  const now = localNow(), nowM = now.getHours() * 60 + now.getMinutes(), t0 = dayStart(now), tk = key(t0)
  const due = (t: string) => nowM >= mins(t) && nowM < mins(t) + 30
  const fired: string[] = []
  const fire = async (tag: string, p: { title: string; body: string; url?: string }) => { if (await once(uid, tag, p)) fired.push(tag) }

  const sess = sessionsFor(t0, settings).filter((s: any) => s.sport !== 'rest')
  // morning training summary
  if (r.training && due(r.training) && sess.length) await fire(`train:${tk}`, { title: sess.some((s: any) => s.sport === 'race') ? 'Race day!' : 'Training today', body: sess.map((s: any) => `${s.time ? s.time + ' ' : ''}${s.title} (${s.minutes} min)`).join(' + '), url: '/#today' })
  // timed sessions: 15 min before
  for (const s of sess as any[]) if (s.time) { const m = mins(s.time); if (nowM >= m - 15 && nowM < m) await fire(`sess:${s.key}`, { title: `${s.title} at ${s.time}`, body: `${s.minutes} min. ${s.detail}`.slice(0, 180), url: '/#today' }) }
  // evening training nudge if nothing logged
  if (r.trainingNudge && due(r.trainingNudge) && sess.length && !of('log').some(l => l.data.date === tk)) { const n = streak(of, 'Training', t0, settings); await fire(`trainnudge:${tk}`, { title: n ? `Keep your ${n}-day training streak` : 'Training not logged yet', body: `Today: ${sess.map((s: any) => s.title).join(' + ')}. Log it when you’re done, or tap Done if you already did it.`, url: '/#today' }) }
  // habits
  if (r.read && due(r.read) && settings.habits.includes('Read') && !isDone(of, 'Read', tk)) { const n = streak(of, 'Read', t0, settings); await fire(`read:${tk}`, { title: n ? `${n}-day reading streak` : 'Time to read', body: n ? 'Read for 10 minutes to keep it going tonight.' : 'Ten minutes before bed starts a new streak.', url: '/#today' }) }
  if (r.plan && due(r.plan) && settings.habits.includes('Plan tomorrow') && !isDone(of, 'Plan tomorrow', tk)) await fire(`plan:${tk}`, { title: 'Plan tomorrow', body: 'Two minutes: check tomorrow and drop anything new onto your calendar.', url: '/#plan' })
  // classes and exams: 15 min before
  if (r.classes) {
    for (const c of classesOn(of, t0)) { const m = mins(c.data.start); if (nowM >= m - 15 && nowM < m) await fire(`class:${c.id}:${tk}`, { title: `${courseCode(of, c.data.course)}${c.data.kind ? ' ' + c.data.kind : ''} at ${c.data.start}`, body: c.data.venue ? `In ${c.data.venue}` : 'Starts in 15 minutes', url: '/#calendar' }) }
    for (const e of of('exam').filter(e => e.data.date === tk && e.data.time)) { const m = mins(e.data.time); if (nowM >= m - 45 && nowM < m) await fire(`exam:${e.id}:${tk}`, { title: `${e.data.title || 'Exam'} at ${e.data.time}`, body: `${courseCode(of, e.data.course)}${e.data.venue ? ' · ' + e.data.venue : ''}. Good luck!`, url: '/#uni' }) }
  }
  // deadlines: 3 days and 1 day before, at 18:00
  if (r.deadlines && due('18:00')) {
    for (const [n, lbl] of [[1, 'tomorrow'], [3, 'in 3 days']] as const) {
      const dk = key(addDays(t0, n))
      for (const a of of('assignment').filter(a => a.data.due === dk && !a.data.done)) {
        const heavy = sessionsFor(addDays(t0, n), settings).concat(sessionsFor(t0, settings)).find((s: any) => s.minutes >= 120)
        await fire(`due:${a.id}:${n}`, { title: `${a.data.title} due ${lbl}`, body: `${courseCode(of, a.data.course)}${heavy ? ` · heads up: ${heavy.title} is close, plan your time` : ''}`, url: '/#uni' })
      }
      for (const e of of('exam').filter(e => e.data.date === dk)) await fire(`examd:${e.id}:${n}`, { title: `${e.data.title || 'Exam'} ${lbl}`, body: `${courseCode(of, e.data.course)}${e.data.time ? ' at ' + e.data.time : ''}`, url: '/#uni' })
    }
  }
  // Sunday evening: a free summary of the week (Claude only if explicitly switched on and a key is set)
  if (r.review && now.getDay() === 0 && due('19:00')) {
    if (settings.claudeReview && Deno.env.get('ANTHROPIC_API_KEY')) {
      const { error } = await db.from('push_log').insert({ user_id: uid, tag: `review:${tk}` })
      if (!error) { try { await writeReview(uid); await sendTo(uid, { title: 'Your weekly review is ready', body: 'Claude looked at your week. Tap to read it.', url: '/#review', tag: 'review' }); fired.push('review') } catch (e) { console.error('review failed', e) } }
    } else {
      const ws = startOfWeek(now), days = weekSessions(ws, settings), keys = days.map((d: any) => key(d.date))
      const planned = days.flatMap((d: any) => d.sessions).filter((s: any) => s.sport !== 'rest' && s.sport !== 'race')
      const done = planned.filter((s: any) => of('log').some(l => l.data.sessionKey === s.key)).length
      const habits = settings.habits.filter((h: string) => h !== 'Training').map((h: string) => `${h} ${keys.filter((k: string) => isDone(of, h, k)).length}/7`)
      const pct = planned.length ? done / planned.length : 0
      await fire(`review:${tk}`, { title: pct >= .9 ? 'Great week!' : pct >= .6 ? 'Solid week' : 'Your week', body: `${done} of ${planned.length} sessions${habits.length ? ' · ' + habits.join(' · ') : ''}. Tap to see what you hit and missed.`, url: '/#review' })
    }
  }
  return fired
}

async function writeReview(uid: string) {
  const { of, settings } = await loadUser(uid)
  const now = localNow(), ws = startOfWeek(now)
  const days = weekSessions(ws, settings), keys = days.map((d: any) => key(d.date))
  const logs = of('log').filter(l => keys.includes(l.data.date))
  const planned = days.flatMap((d: any) => d.sessions).filter((s: any) => s.sport !== 'rest' && s.sport !== 'race')
  const done = planned.filter((s: any) => of('log').some(l => l.data.sessionKey === s.key))
  const missed = planned.filter((s: any) => !done.includes(s)).map((s: any) => `${s.date} ${s.title}`)
  const habits = settings.habits.map((h: string) => `${h}: ${keys.filter((k: string) => isDone(of, h, k)).length}/7`)
  const w = weekInfo(ws, settings), next = weekInfo(addDays(ws, 7), settings)
  const nextKey = weekSessions(addDays(ws, 7), settings).flatMap((d: any) => d.sessions).filter((s: any) => s.minutes >= 90 || /test|rehearsal/i.test(s.title)).map((s: any) => `${s.date} ${s.title} ${s.minutes}min`)
  const soon = [...of('assignment').filter(a => !a.data.done && a.data.due >= key(addDays(ws, 7)) && a.data.due < key(addDays(ws, 21))).map(a => `${a.data.due} due: ${a.data.title} (${courseCode(of, a.data.course)})`),
    ...of('exam').filter(e => e.data.date >= key(addDays(ws, 7)) && e.data.date < key(addDays(ws, 21))).map(e => `${e.data.date} exam: ${e.data.title || ''} ${courseCode(of, e.data.course)}`)]
  const facts = [
    `Week of ${key(ws)}. Race: ${settings.raceName} on ${settings.raceDate} (${Math.round((+parseKey(settings.raceDate) - +ws) / 864e5)} days away).`,
    w ? `Plan phase this week: ${w.phase}${w.recovery ? ' (recovery week)' : ''}, week ${w.index + 1} of ${w.total}.` : 'Outside the training plan.',
    `Sessions: ${done.length} of ${planned.length} planned done. Planned ${planned.reduce((a: number, s: any) => a + s.minutes, 0)} min, logged ${logs.reduce((a: number, l: any) => a + (l.data.minutes || 0), 0)} min.`,
    `Logged: ${logs.map((l: any) => `${l.data.date} ${l.data.title} ${l.data.minutes}min${l.data.km ? ' ' + l.data.km + (l.data.sport === 'swim' ? 'm' : 'km') : ''}${l.data.rpe ? ' RPE' + l.data.rpe : ''}${l.data.notes ? ' "' + String(l.data.notes).slice(0, 120) + '"' : ''}`).join('; ') || 'nothing'}.`,
    `Missed: ${missed.join('; ') || 'none'}.`,
    `Habits this week: ${habits.join(', ')}.`,
    next ? `Next week: ${next.phase}${next.recovery ? ' (recovery week)' : ''}. Key sessions: ${nextKey.join('; ') || 'none'}.` : '',
    `Uni in the next 2 weeks: ${soon.join('; ') || 'nothing due'}.`,
  ].join('\n')
  const client = new Anthropic()
  const res: any = await (client.beta.messages as any).create({
    model: 'claude-opus-5-5', max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'medium' },
    system: 'You are a supportive, practical coach for Kyle, a South African university student training for his first half ironman (70.3) while studying. Write his weekly review from the facts given. Be honest and specific, warm but not gushing, plain everyday English, no jargon he would not know. Never invent numbers. Format: three short sections with these exact headings on their own lines: "## How the week went", "## Next week", "## One thing to try". Use short paragraphs or 2-4 bullet points (lines starting with "- "). 120-220 words total. If uni deadlines collide with big training days, say how to handle it.',
    messages: [{ role: 'user', content: facts }],
  })
  if (res.stop_reason === 'refusal') throw new Error('refused')
  const text = (res.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim()
  if (!text) throw new Error('empty review')
  const wk = key(ws)
  const { data: ex } = await db.from('items').select('id').eq('user_id', uid).eq('kind', 'review').eq('data->>week', wk)
  const data = { week: wk, text, at: new Date().toISOString() }
  if (ex?.length) await db.from('items').update({ data }).eq('id', ex[0].id)
  else await db.from('items').insert({ user_id: uid, kind: 'review', data })
  return data
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const body = await req.json().catch(() => ({}))
    if (body.action === 'cron') {
      if (req.headers.get('x-cron-secret') !== await secret('cron_secret')) return json({ error: 'forbidden' }, 403)
      const { data } = await db.from('push_subs').select('user_id')
      const users = [...new Set((data || []).map((r: any) => r.user_id))]
      const out: Record<string, string[]> = {}
      for (const u of users) { try { out[u] = await runUser(u) } catch (e) { console.error(u, e) } }
      // keep the log small
      await db.from('push_log').delete().lt('sent_at', new Date(Date.now() - 30 * 864e5).toISOString())
      return json({ ok: true, fired: out })
    }
    // server-side check (cron secret only): write a review for one user now
    if (body.action === 'review-now' && req.headers.get('x-cron-secret') === await secret('cron_secret') && body.user) return json(await writeReview(body.user))
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /i, '')
    const { data: u } = await db.auth.getUser(token)
    if (!u?.user) return json({ error: 'sign in first' }, 401)
    if (body.action === 'vapid') return json({ key: await secret('vapid_public') })
    if (body.action === 'test') { const n = await sendTo(u.user.id, { title: 'Reminders are on', body: 'This is what your reminders will look like.', url: '/#today', tag: 'test' }); return json({ sent: n }) }
    if (body.action === 'review') {
      if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'needs-key' }, 400)
      return json(await writeReview(u.user.id))
    }
    return json({ error: 'unknown action' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: String((e as Error).message || e) }, 500)
  }
})
