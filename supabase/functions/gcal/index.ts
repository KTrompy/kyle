// Two-way sync between Kyle's own calendar events (items of kind 'event') and his primary Google Calendar.
// GET  ?code&state            Google OAuth callback -> stores refresh token, first sync, back to the app
// POST {action:'start'}       (user JWT) -> { url } to send the browser to Google's consent screen
// POST {action:'status'}      (user JWT) -> { connected, email, lastSync, error }
// POST {action:'sync'}        (user JWT) -> push local changes, pull Google changes
// POST {action:'delete', gid} (user JWT) -> delete an event on Google
// POST {action:'disconnect'}  (user JWT)
// POST {action:'cron'}        (x-cron-secret) -> sync everyone, every few minutes
import { createClient } from 'npm:@supabase/supabase-js@2'

const SELF = `${Deno.env.get('SUPABASE_URL')}/functions/v1/gcal`
const APP = 'https://kyle.kyletrompeter0.workers.dev/'
const TZ = 'Africa/Johannesburg'
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const back = (q: string) => new Response(null, { status: 302, headers: { Location: `${APP}?gcal=${q}#settings` } })
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const clean = (v?: string) => (v || '').trim().replace(/^["']|["']$/g, '').trim()
const CID = () => clean(Deno.env.get('GOOGLE_CLIENT_ID')), CSEC = () => clean(Deno.env.get('GOOGLE_CLIENT_SECRET'))

const pad = (n: number) => String(n).padStart(2, '0')
const dkey = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const addDay = (k: string, n: number) => { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return dkey(d) }

async function setFlag(uid: string, on: boolean) {
  const { data } = await db.from('items').select('id,data').eq('user_id', uid).eq('kind', 'settings').limit(1)
  if (data?.[0]) await db.from('items').update({ data: { ...data[0].data, gcalOn: on } }).eq('id', data[0].id)
}

async function accessToken(uid: string) {
  const { data: acc } = await db.from('gcal_accounts').select('refresh_token').eq('user_id', uid).maybeSingle()
  if (!acc) throw new Error('not connected')
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CID(), client_secret: CSEC(), refresh_token: acc.refresh_token, grant_type: 'refresh_token' }) })
  const j = await r.json()
  if (!r.ok) { if (j.error === 'invalid_grant') { await db.from('gcal_accounts').delete().eq('user_id', uid); await setFlag(uid, false) } throw new Error(`Google sign-in expired (${j.error})`) }
  return j.access_token as string
}
const g = async (tok: string, path: string, init: RequestInit = {}) => {
  const r = await fetch(path, { ...init, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })
  const text = await r.text()
  return { ok: r.ok, status: r.status, body: text ? JSON.parse(text) : null }
}

// app item <-> Google event
type It = { title: string; start: string; end: string; allDay?: boolean; location?: string; notes?: string; gid?: string; from?: string; dirty?: boolean }
function toGoogle(x: It) {
  const base: any = { summary: x.title || 'New Event', location: x.location || '', description: x.notes || '' }
  if (x.allDay) { const s = x.start.slice(0, 10), e = (x.end || x.start).slice(0, 10); return { ...base, start: { date: s }, end: { date: addDay(e > s ? e : s, 1) } } }
  return { ...base, start: { dateTime: x.start.slice(0, 16) + ':00', timeZone: TZ }, end: { dateTime: (x.end || x.start).slice(0, 16) + ':00', timeZone: TZ } }
}
function fromGoogle(e: any): It {
  if (e.start?.date) { const s = e.start.date, last = addDay(e.end?.date || addDay(s, 1), -1); return { title: e.summary || '(no title)', start: `${s}T00:00`, end: last > s ? `${last}T23:59` : `${s}T01:00`, allDay: true, location: e.location || undefined, notes: e.description || undefined } }
  return { title: e.summary || '(no title)', start: String(e.start.dateTime).slice(0, 16), end: String(e.end?.dateTime || e.start.dateTime).slice(0, 16), allDay: false, location: e.location || undefined, notes: e.description || undefined }
}
const same = (a: It, b: It) => a.title === b.title && a.start === b.start && a.end === b.end && !!a.allDay === !!b.allDay && (a.location || '') === (b.location || '') && (a.notes || '') === (b.notes || '')

async function sync(uid: string) {
  const tok = await accessToken(uid)
  const { data: rows, error } = await db.from('items').select('id,data').eq('user_id', uid).eq('kind', 'event')
  if (error) throw error
  let pushed = 0, pulled = 0, removed = 0
  // 1. push local changes (new events, or edited ones)
  for (const it of rows!) {
    const x = it.data as It
    if (x.gid && !x.dirty) continue
    let r = x.gid ? await g(tok, `${API}/${encodeURIComponent(x.gid)}`, { method: 'PATCH', body: JSON.stringify(toGoogle(x)) }) : null
    if (!r || r.status === 404 || r.status === 410) r = await g(tok, API, { method: 'POST', body: JSON.stringify(toGoogle(x)) })
    if (!r.ok) { console.error('push failed', r.status, JSON.stringify(r.body).slice(0, 300)); continue }
    const { dirty: _d, ...rest } = x
    it.data = { ...rest, gid: r.body.id }
    await db.from('items').update({ data: it.data }).eq('id', it.id); pushed++
  }
  // 2. pull Google events in a rolling window
  const now = Date.now(), tMin = new Date(now - 30 * 864e5).toISOString(), tMax = new Date(now + 365 * 864e5).toISOString()
  const seen = new Map<string, any>()
  let pageToken = ''
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({ singleEvents: 'true', timeMin: tMin, timeMax: tMax, maxResults: '2500', timeZone: TZ, showDeleted: 'false' }); if (pageToken) q.set('pageToken', pageToken)
    const r = await g(tok, `${API}?${q}`)
    if (!r.ok) throw new Error(`Google list failed (${r.status})`)
    for (const e of r.body.items || []) {
      if (e.status === 'cancelled' || e.eventType === 'workingLocation') continue
      if ((e.attendees || []).some((a: any) => a.self && a.responseStatus === 'declined')) continue
      seen.set(e.id, e)
    }
    pageToken = r.body.nextPageToken || ''; if (!pageToken) break
  }
  const byGid = new Map(rows!.filter(r => (r.data as It).gid).map(r => [(r.data as It).gid!, r]))
  for (const [gid, e] of seen) {
    const y = fromGoogle(e), it = byGid.get(gid)
    if (it) { if (!(it.data as It).dirty && !same(it.data, y)) { await db.from('items').update({ data: { ...it.data, ...y } }).eq('id', it.id); pulled++ } }
    else { await db.from('items').insert({ user_id: uid, kind: 'event', data: { ...y, gid, from: 'google' } }); pulled++ }
  }
  // 3. deleted on Google (only within the window we looked at)
  const lo = new Date(now - 29 * 864e5).toISOString().slice(0, 10), hi = new Date(now + 364 * 864e5).toISOString().slice(0, 10)
  for (const it of rows!) {
    const x = it.data as It
    if (!x.gid || x.dirty || seen.has(x.gid)) continue
    const d = x.start.slice(0, 10); if (d < lo || d > hi) continue
    await db.from('items').delete().eq('id', it.id); removed++
  }
  await db.from('gcal_accounts').update({ last_sync: new Date().toISOString(), last_error: null }).eq('user_id', uid)
  return { pushed, pulled, removed }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method === 'GET') {
      const u = new URL(req.url), code = u.searchParams.get('code'), state = u.searchParams.get('state')
      if (!code || !state) return back('error')
      const { data: st } = await db.from('gcal_states').delete().eq('state', state).select('user_id,created_at').maybeSingle()
      if (!st || Date.now() - Date.parse(st.created_at) > 30 * 60000) return back('error')
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: CID(), client_secret: CSEC(), redirect_uri: SELF, grant_type: 'authorization_code' }) })
      const j = await r.json()
      if (!r.ok || !j.refresh_token) { console.error('token exchange', j); return back(j.error === 'invalid_client' ? 'secret' : 'error') }
      const cal = await g(j.access_token, 'https://www.googleapis.com/calendar/v3/calendars/primary')
      await db.from('gcal_accounts').upsert({ user_id: st.user_id, refresh_token: j.refresh_token, email: cal.body?.id || null, connected_at: new Date().toISOString() })
      await setFlag(st.user_id, true)
      try { await sync(st.user_id) } catch (e) { console.error('first sync', e) }
      return back('ok')
    }
    const body = await req.json().catch(() => ({}))
    if (body.action === 'cron') {
      const { data: sec } = await db.from('app_secrets').select('value').eq('name', 'cron_secret').maybeSingle()
      if (req.headers.get('x-cron-secret') !== sec?.value) return json({ error: 'forbidden' }, 403)
      const { data: accs } = await db.from('gcal_accounts').select('user_id')
      const out: Record<string, unknown> = {}
      for (const a of accs || []) { try { out[a.user_id] = await sync(a.user_id) } catch (e) { out[a.user_id] = String(e); await db.from('gcal_accounts').update({ last_error: String((e as Error).message || e) }).eq('user_id', a.user_id) } }
      await db.from('gcal_states').delete().lt('created_at', new Date(Date.now() - 864e5).toISOString())
      return json({ ok: true, out })
    }
    const { data: u } = await db.auth.getUser((req.headers.get('authorization') || '').replace(/^Bearer /i, ''))
    if (!u?.user) return json({ error: 'sign in first' }, 401)
    const uid = u.user.id
    if (body.action === 'start') {
      if (!Deno.env.get('GOOGLE_CLIENT_ID') || !Deno.env.get('GOOGLE_CLIENT_SECRET')) return json({ error: 'Google keys are missing in Supabase secrets' }, 400)
      const state = crypto.randomUUID() + crypto.randomUUID()
      await db.from('gcal_states').insert({ state, user_id: uid })
      const q = new URLSearchParams({ client_id: CID(), redirect_uri: SELF, response_type: 'code', scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state })
      return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` })
    }
    if (body.action === 'status') {
      const { data: a } = await db.from('gcal_accounts').select('email,last_sync,last_error').eq('user_id', uid).maybeSingle()
      return json({ connected: !!a, email: a?.email, lastSync: a?.last_sync, error: a?.last_error })
    }
    if (body.action === 'sync') return json(await sync(uid))
    if (body.action === 'delete') {
      if (!body.gid) return json({ ok: true })
      const tok = await accessToken(uid)
      const r = await g(tok, `${API}/${encodeURIComponent(body.gid)}`, { method: 'DELETE' })
      return json({ ok: r.ok || r.status === 404 || r.status === 410 })
    }
    if (body.action === 'disconnect') {
      const { data: a } = await db.from('gcal_accounts').select('refresh_token').eq('user_id', uid).maybeSingle()
      if (a) await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(a.refresh_token), { method: 'POST' }).catch(() => {})
      await db.from('gcal_accounts').delete().eq('user_id', uid)
      await setFlag(uid, false)
      // events that came from Google leave with it; Kyle's own events stay (unlinked)
      const { data: rows } = await db.from('items').select('id,data').eq('user_id', uid).eq('kind', 'event')
      for (const it of rows || []) {
        if (it.data.from === 'google') await db.from('items').delete().eq('id', it.id)
        else if (it.data.gid) { const { gid: _g, dirty: _d, ...rest } = it.data; await db.from('items').update({ data: rest }).eq('id', it.id) }
      }
      return json({ ok: true })
    }
    return json({ error: 'unknown action' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: String((e as Error).message || e) }, 500)
  }
})
