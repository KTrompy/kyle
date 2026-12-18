import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore, Item } from '../store'
import { addDays, key, MON, parseKey, today } from '../dates'
import { Icon, Modal, useEvents, sportColor } from '../ui'
import { sessionsFor, Session, SPORT_LABEL } from '../plan'
import { Log, LogModal } from '../log'
import { useUni, UniEditor, Form, Klass } from './Uni'
import { Proj, Step, StepEditor } from './Projects'
import { haptic, holdTouch } from '../feel'

type View = 'day' | 'week' | 'month'
export type CalItem = { title: string; location?: string; start: string; end: string; allDay?: boolean; notes?: string }
type Ev = { item?: Item<CalItem>; id: string; cal: string; title: string; sub?: string; color: string; allDay: boolean; start: Date; end: Date; done?: boolean; session?: Session; log?: Item<Log>; clash?: boolean; klass?: Item<Klass>; uni?: Form; ext?: string; step?: { p: Item<Proj>; s: Step } }
const DOW3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const sunday = (d: Date) => addDays(d, -d.getDay())
const sameDay = (a: Date, b: Date) => key(a) === key(b)
const h12 = (h: number) => h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? 'Noon' : `${h - 12} PM`
const tm = (d: Date) => { const h = d.getHours(), m = d.getMinutes(); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` }
const at = (d: Date, hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); const x = new Date(d); x.setHours(h, m || 0, 0, 0); return x }

function useCalEvents(from: Date, to: Date) {
  const { of, settings } = useStore()
  const { events } = useEvents(from, to)
  const { classesOn, clashesOn, course, assignments, exams } = useUni()
  const logs = of<Log>('log'), mine = of<CalItem>('event'), projs = of<Proj>('proj')
  return useMemo(() => {
    const out: Ev[] = []
    for (let d = new Date(from); d < to; d = addDays(d, 1)) {
      const dk = key(d)
      sessionsFor(d, settings).filter(s => s.sport !== 'rest').forEach(s => {
        const log = logs.find(l => l.data.sessionKey === s.key)
        const st = s.time ? at(d, s.time) : d
        out.push({ id: s.key, cal: 'training', title: s.title.replace(/:.*/, ''), sub: `${SPORT_LABEL[s.sport]} · ${s.minutes} min`, color: sportColor(s.sport), allDay: !s.time, start: st, end: s.time ? new Date(+st + Math.max(15, s.minutes || 60) * 60000) : addDays(d, 1), done: !!log, session: s, log })
      })
      const cl = clashesOn(d)
      classesOn(d).forEach(c => { const co = course(c.data.course), x = cl.get(c.id); out.push({ id: c.id + dk, cal: 'classes', title: `${x ? '⚠ ' : ''}${co?.data.code || co?.data.name || 'Class'}${c.data.kind ? ' ' + c.data.kind : ''}`, sub: x ? `Clashes with ${x.join(', ')}${c.data.venue ? ' · ' + c.data.venue : ''}` : c.data.venue, color: co?.data.color || '#7c8ea6', allDay: false, start: at(d, c.data.start), end: at(d, c.data.end), clash: !!x, klass: c }) })
      assignments.filter(a => a.data.due === dk && !a.data.done).forEach(a => { const st = a.data.time ? at(d, a.data.time) : d; out.push({ id: a.id, cal: 'uni', title: `Due: ${a.data.title}`, sub: course(a.data.course)?.data.code, color: 'var(--warn)', allDay: !a.data.time, start: st, end: a.data.time ? new Date(+st + (a.data.mins || 60) * 60000) : addDays(d, 1), uni: { kind: 'assignment', item: a } }) })
      exams.filter(e => e.data.date === dk).forEach(e => { const s = e.data.time ? at(d, e.data.time) : d; out.push({ id: e.id, cal: 'uni', title: `${e.data.title || 'Exam'}${course(e.data.course) && !(e.data.title || '').startsWith(course(e.data.course)!.data.code) ? ' · ' + course(e.data.course)!.data.code : ''}`, sub: e.data.venue, color: 'var(--warn)', allDay: !e.data.time, start: s, end: e.data.time ? new Date(+s + (e.data.mins || 120) * 60000) : addDays(d, 1), uni: { kind: 'exam', item: e } }) })
    }
    projs.forEach(p => p.data.steps.forEach(s => { if (!s.due) return; const d = parseKey(s.due); if (+d >= +from && +d < +to) { const st = s.time ? at(d, s.time) : d; out.push({ id: p.id + s.id, cal: 'projects', title: s.text, sub: p.data.name, color: p.data.color, allDay: !s.time, start: st, end: s.time ? new Date(+st + (s.mins || 60) * 60000) : addDays(d, 1), done: !!s.done, step: { p, s } }) } }))
    mine.forEach(it => { const s = new Date(it.data.start), e = new Date(it.data.end); if (+e > +from && +s < +to) out.push({ id: it.id, cal: 'events', title: it.data.title, sub: it.data.location, color: '#0a84ff', allDay: !!it.data.allDay, start: it.data.allDay ? new Date(s.getFullYear(), s.getMonth(), s.getDate()) : s, end: e, item: it }) })
    const hid = settings.hiddenEvents || []
    events.filter(e => !hid.includes(e.id)).forEach(e => out.push({ id: e.id, cal: 'ext:' + e.cal, title: e.title, sub: e.location, color: e.color, allDay: e.allDay, start: e.start, end: e.end, ext: e.cal }))
    return out
  }, [events, logs, mine, projs, assignments, exams, settings, +from, +to])
}

// side-by-side layout for overlapping timed events
function layout(evs: Ev[]) {
  const s = [...evs].sort((a, b) => +a.start - +b.start || +b.end - +a.end)
  const res: { e: Ev; col: number; cols: number }[] = []
  let cluster: typeof res = [], cols: number[] = [], clusterEnd = 0
  const flush = () => { const n = cols.length; cluster.forEach(c => c.cols = n); res.push(...cluster); cluster = []; cols = [] }
  for (const e of s) {
    if (+e.start >= clusterEnd && cluster.length) flush()
    let c = cols.findIndex(end => end <= +e.start); if (c < 0) { c = cols.length; cols.push(0) }
    cols[c] = +e.end; cluster.push({ e, col: c, cols: 0 }); clusterEnd = Math.max(clusterEnd, +e.end)
  }
  flush(); return res
}

export default function CalendarView() {
  const { settings, saveSettings, add, update } = useStore()
  const [view, setView] = useState<View>(innerWidth < 760 ? 'day' : 'week')
  const [sel, setSel] = useState<string | null>(null)
  const [anchor, setAnchor] = useState(today())
  const [dir, setDir] = useState(0)
  const [open, setOpen] = useState<Ev | null>(null)
  const [draft, setDraft] = useState<{ item?: Item<CalItem>; d: CalItem; x: number; y: number } | null>(null)
  const lastTap = useRef<{ t: number; k: string }>({ t: 0, k: '' })
  const toLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const startDraft = (day: Date, hour: number, x: number, y: number, allDay = false) => {
    const s = new Date(day); s.setHours(allDay ? 0 : hour, 0, 0, 0); const e = new Date(+s + 3600e3)
    setOpen(null); setDraft({ d: { title: innerWidth < 760 ? '' : 'New Event', start: toLocal(s), end: toLocal(e), allDay }, x, y })
  }
  const tapSlot = (ev: React.PointerEvent<HTMLDivElement>, d: Date, allDay = false) => {
    if (ev.target !== ev.currentTarget) return
    if (sel) { setSel(null); return }
    const r = ev.currentTarget.getBoundingClientRect(), hour = Math.floor((ev.clientY - r.top) / HOUR)
    const k = key(d) + ':' + (allDay ? 'ad' : hour), now = Date.now()
    if (now - lastTap.current.t < 350 && lastTap.current.k === k) { lastTap.current = { t: 0, k: '' }; startDraft(d, hour, r.right, allDay ? r.top : r.top + hour * HOUR, allDay) }
    else lastTap.current = { t: now, k }
  }
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])
  const [mobile, setMobile] = useState(innerWidth < 760)
  useEffect(() => { const f = () => setMobile(innerWidth < 760); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])

  const days = view === 'day' ? [anchor] : view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(sunday(anchor), i)) : []
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const gridStart = sunday(monthStart)
  const from = view === 'month' ? gridStart : days[0], to = view === 'month' ? addDays(gridStart, 42) : addDays(days[days.length - 1], 1)
  const hidden = new Set<string>()
  const all = useCalEvents(from, to).filter(e => !hidden.has(e.cal))

  const go = (n: number) => { setDir(n); setAnchor(a => view === 'day' ? addDays(a, n) : view === 'week' ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1)) }
  const goToday = () => { setDir(+today() > +anchor ? 1 : -1); setAnchor(today()) }
  const pick = (v: View) => { setDir(0); setView(v) }
  const openDay = (d: Date) => { setDir(0); setAnchor(d); setView('day') }

  const HOUR = mobile ? 50 : 60
  const scroller = useRef<HTMLDivElement>(null)

  // ---- press-and-drag to move events (mouse: drag after a few px; touch: long-press to pick up). Snaps to 15 min.
  type Mode = 'move' | 'resize' | 'resizeTop' | 'copy'
  const isRz = (m?: Mode) => m === 'resize' || m === 'resizeTop'
  type Drag = { e: Ev; day: string; min: number; dur: number; mode: Mode; allDay: boolean }
  const [drag, setDrag] = useState<Drag | null>(null)
  const press = useRef<{ e: Ev; x: number; y: number; lx?: number; ly?: number; off: number; touch: boolean; live: boolean; quick?: boolean; timer?: number; mode: Mode; g?: { dx: number; dy: number; w: number; h: number } } | null>(null)
  // the floating card that follows the finger with a little spring; the dashed slot underneath shows where it will land
  const flyRef = useRef<HTMLDivElement>(null), raw = useRef({ x: 0, y: 0 }), spring = useRef({ x: 0, y: 0, vx: 0, vy: 0, on: false })
  const [fly, setFly] = useState<Drag | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState(0)
  const edgeT = useRef<{ dir: number; timer?: number; x: number; y: number }>({ dir: 0, x: 0, y: 0 })
  const dragRef = useRef<Drag | null>(null); dragRef.current = drag
  const swallowClick = useRef(false)
  const canDrag = (e: Ev) => !!(e.item || e.klass || e.uni || e.session || e.step)
  const canResize = (e: Ev) => !e.allDay && !!(e.item || e.klass || e.session || e.uni?.kind === 'assignment' || e.step)
  const minsOf = (d: Date) => d.getHours() * 60 + d.getMinutes()
  // any drop zone: hour column (timed), all-day row, or a month-view day
  const hit = (x: number, y: number) => document.elementsFromPoint(x, y).find(el => { const d = (el as HTMLElement).dataset; return d.col || d.adc || d.mc }) as HTMLElement | undefined
  const lenOf = (e: Ev) => e.allDay ? (e.session ? e.session.minutes || 60 : 60) : Math.round((+e.end - +e.start) / 60000)
  const moveTo = (x: number, y: number) => {
    const p = press.current; if (!p) return
    if (p.mode === 'resizeTop') {
      const col = document.querySelector(`[data-col="${key(p.e.start)}"]`) as HTMLElement | null; if (!col) return
      const r = col.getBoundingClientRect(), en = sameDay(p.e.start, p.e.end) ? minsOf(p.e.end) : 24 * 60
      const st = Math.max(0, Math.min(en - 15, Math.round((y - r.top) / HOUR * 60 / 15) * 15))
      const cur = dragRef.current
      if (!cur || cur.min !== st) { setDrag({ e: p.e, day: key(p.e.start), min: st, dur: en - st, mode: 'resizeTop', allDay: false }); if (cur) haptic() }
      return
    }
    if (p.mode === 'resize') {
      const col = document.querySelector(`[data-col="${key(p.e.start)}"]`) as HTMLElement | null; if (!col) return
      const r = col.getBoundingClientRect(), st = minsOf(p.e.start)
      const end = Math.max(st + 15, Math.min(24 * 60, Math.round((y - r.top) / HOUR * 60 / 15) * 15))
      const cur = dragRef.current
      if (!cur || cur.dur !== end - st) { setDrag({ e: p.e, day: key(p.e.start), min: st, dur: end - st, mode: 'resize', allDay: false }); if (cur) haptic() }
      return
    }
    const el = hit(x, y); if (!el) return
    const ds = el.dataset, dur = lenOf(p.e)
    // classes always stay timed; month cells keep an event's own time and all-day-ness
    const allDay = ds.mc ? p.e.allDay : !!ds.adc && !p.e.klass
    let min = ds.mc ? minsOf(p.e.start) : 0
    if (ds.col || (ds.adc && p.e.klass)) { const col = ds.col ? el : document.querySelector(`[data-col="${ds.adc}"]`) as HTMLElement; const r = col.getBoundingClientRect(); const off = p.e.allDay ? 15 : p.off; min = Math.round(((y - r.top) / HOUR * 60 - off) / 15) * 15; min = Math.max(0, Math.min(24 * 60 - Math.max(15, dur), min)) }
    const day = (ds.col || ds.adc || ds.mc)!
    const cur = dragRef.current
    if (!cur || cur.day !== day || cur.min !== min || cur.allDay !== allDay) { setDrag({ e: p.e, day, min, dur, mode: p.mode, allDay }); if (cur && cur.allDay !== allDay) haptic() }
    const sc = scroller.current
    if (sc && !allDay) { const r = sc.getBoundingClientRect(); if (y < r.top + 40) sc.scrollTop -= 14; else if (y > r.bottom - 40) sc.scrollTop += 14 }
  }
  const dragging = !!drag && !isRz(drag.mode)
  useEffect(() => { if (dragging) setFly(drag) }, [drag])
  useEffect(() => {
    if (!dragging) return
    const el = flyRef.current, g = press.current?.g; if (!el || !g) return
    const S = spring.current
    if (!S.on) { S.x = raw.current.x - g.dx; S.y = raw.current.y - g.dy; S.vx = S.vy = 0; S.on = true }
    el.style.width = `${Math.max(70, g.w)}px`; el.style.minHeight = `${g.h}px`
    let id = 0
    const step = () => {
      const tx = raw.current.x - g.dx, ty = raw.current.y - g.dy
      S.vx = S.vx * 0.6 + (tx - S.x) * 0.3; S.vy = S.vy * 0.6 + (ty - S.y) * 0.3
      S.x += S.vx; S.y += S.vy
      const tilt = Math.max(-5, Math.min(5, S.vx * 0.35))
      el.style.transform = `translate3d(${S.x}px,${S.y}px,0) rotate(${tilt}deg) scale(1.05)`
      id = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(id)
  }, [dragging])
  const settle = () => {
    const el = flyRef.current, S = spring.current; S.on = false
    if (!el) { setFly(null); return }
    const slot = (document.querySelector('.drag-slot') || document.querySelector('.lifted')) as HTMLElement | null
    if (!slot) { setFly(null); return }
    const r = slot.getBoundingClientRect()
    const a = el.animate([{ transform: el.style.transform, opacity: 1 }, { transform: `translate3d(${r.left}px,${r.top}px,0) rotate(0deg) scale(1)`, opacity: 1, offset: .85 }, { transform: `translate3d(${r.left}px,${r.top}px,0) scale(1)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1.15)' })
    a.onfinish = a.oncancel = () => setFly(null)
  }
  const startPress = (ev: React.PointerEvent, e: Ev, mode: Mode = 'move') => {
    if (!canDrag(e) || ev.button > 0) return
    if (mode === 'move' && ev.altKey && e.item) mode = 'copy'
    if (isRz(mode)) { ev.stopPropagation(); const touch = ev.pointerType !== 'mouse'; press.current = { e, x: ev.clientX, y: ev.clientY, off: 0, touch, live: true, mode }; if (touch) holdTouch(true); else haptic(); return }
    let off = 0
    if (!e.allDay && view !== 'month') { const col = (ev.currentTarget as HTMLElement).parentElement!.getBoundingClientRect(); off = (ev.clientY - col.top) / HOUR * 60 - minsOf(e.start) }
    const rc = (ev.currentTarget as HTMLElement).getBoundingClientRect()
    const p = { e, x: ev.clientX, y: ev.clientY, off, touch: ev.pointerType !== 'mouse', live: false, mode, g: { dx: ev.clientX - rc.left, dy: ev.clientY - rc.top, w: rc.width, h: rc.height } } as NonNullable<typeof press.current>
    raw.current = { x: ev.clientX, y: ev.clientY }
    p.quick = mobile && sel === e.id && mode === 'move' && !e.allDay
    press.current = p
    if (p.touch && !p.quick) p.timer = window.setTimeout(() => { if (press.current === p) { p.live = true; holdTouch(true); haptic('medium'); moveTo(p.lx ?? p.x, p.ly ?? p.y) } }, 350)
  }
  useEffect(() => {
    // Touch drags run on touch events: once a phone starts scrolling it cancels the pointer stream (pointercancel),
    // which used to drop the drag. Touch events keep coming, and preventDefault on them stops the scroll.
    const mv = (x: number, y: number) => {
      const p = press.current; if (!p) return
      const far = Math.hypot(x - p.x, y - p.y)
      if (!p.live) { if (p.touch && !p.quick) { if (far > 10) { clearTimeout(p.timer); press.current = null } else { p.lx = x; p.ly = y } return } if (far < 5) return; p.live = true; if (p.touch) holdTouch(true) }
      raw.current = { x, y }
      moveTo(x, y)
      // hold an event at the left/right edge to carry it into the previous/next week (or day)
      const g = gridRef.current?.getBoundingClientRect(), E = edgeT.current
      E.x = x; E.y = y
      const gut = mobile ? 44 : 64
      const dirNow = !g || isRz(p.mode) || view === 'month' ? 0 : x < g.left + gut ? -1 : x > g.right - 30 ? 1 : 0
      if (dirNow !== E.dir) {
        clearTimeout(E.timer); E.dir = dirNow; setEdge(dirNow)
        const arm = () => { E.timer = window.setTimeout(() => { if (!press.current || E.dir !== dirNow) return; go(dirNow); haptic('medium'); setTimeout(() => moveTo(E.x, E.y), 80); arm() }, 650) }
        if (dirNow) arm()
      }
    }
    const up = () => {
      const E = edgeT.current; clearTimeout(E.timer); if (E.dir) { E.dir = 0; setEdge(0) }
      const p = press.current; press.current = null; holdTouch(false); if (!p) return
      clearTimeout(p.timer)
      const d = dragRef.current; setDrag(null)
      if (d && !isRz(d.mode)) settle()
      if (!p.live) return
      swallowClick.current = true; setTimeout(() => { swallowClick.current = false }, 400)
      if (d) { commit(d); haptic() }
    }
    const pm = (ev: PointerEvent) => { if (ev.pointerType === 'mouse' || ev.pointerType === 'pen') mv(ev.clientX, ev.clientY) }
    const pu = (ev: PointerEvent) => { if (ev.pointerType === 'mouse' || ev.pointerType === 'pen' || !press.current?.touch) up() }
    const tm = (ev: TouchEvent) => { const p = press.current; if (!p?.touch) return; if ((p.live || p.quick) && ev.cancelable) ev.preventDefault(); const t = ev.touches[0]; if (t) mv(t.clientX, t.clientY) }
    const te = () => { if (press.current?.touch) up() }
    addEventListener('pointermove', pm); addEventListener('pointerup', pu); addEventListener('pointercancel', pu)
    document.addEventListener('touchmove', tm, { passive: false }); document.addEventListener('touchend', te); document.addEventListener('touchcancel', te)
    return () => { removeEventListener('pointermove', pm); removeEventListener('pointerup', pu); removeEventListener('pointercancel', pu); document.removeEventListener('touchmove', tm); document.removeEventListener('touchend', te); document.removeEventListener('touchcancel', te) }
  })
  const commit = ({ e, day, min, dur, mode, allDay }: Drag) => {
    const d0 = parseKey(day), s = new Date(d0); s.setMinutes(min); const en = new Date(+s + dur * 60000)
    const hhmm = (x: Date) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`
    const time = allDay ? undefined : hhmm(s)
    if (mode === 'resizeTop') { if (e.item && min !== minsOf(e.start)) update(e.item.id, { start: toLocal(s), end: toLocal(en) }); return }
    if (mode === 'resize') {
      if (dur === Math.round((+e.end - +e.start) / 60000)) return
      if (e.item) update(e.item.id, { end: toLocal(en) })
      else if (e.klass) { update(e.klass.id, { skip: [...(e.klass.data.skip || []), key(e.start)] }); add('event', { title: e.title.replace(/^⚠ /, ''), location: e.klass.data.venue, start: toLocal(e.start), end: toLocal(en) }) }
      else if (e.session) { const k = e.session.key, moves = settings.moves || {}; saveSettings({ moves: { ...moves, [k]: { ...moves[k], minutes: dur } } }) }
      else if (e.uni) update(e.uni.item!.id, { mins: dur })
      else if (e.step) { const { p, s: st } = e.step; update(p.id, { steps: p.data.steps.map(x => x.id === st.id ? { ...x, mins: dur } : x) }) }
      return
    }
    // an event's own time as stored: all-day ones keep their date only
    const itemPatch = (it: Item<CalItem>) => {
      if (allDay) { const sd = new Date(it.data.start), ed = new Date(it.data.end); const days = it.data.allDay ? Math.max(0, Math.round((+new Date(ed.getFullYear(), ed.getMonth(), ed.getDate()) - +new Date(sd.getFullYear(), sd.getMonth(), sd.getDate())) / 864e5)) : 0; return { allDay: true, start: `${day}T00:00`, end: `${key(addDays(d0, days))}T${days ? '00:00' : '01:00'}` } }
      return { allDay: false, start: toLocal(s), end: toLocal(en) }
    }
    if (mode === 'copy' && e.item) { add('event', { ...e.item.data, ...itemPatch(e.item) }); return }
    if (allDay === e.allDay && day === key(e.start) && (allDay || min === minsOf(e.start))) return
    if (e.item) update(e.item.id, itemPatch(e.item))
    else if (e.klass) {
      update(e.klass.id, { skip: [...(e.klass.data.skip || []), key(e.start)] })
      add('event', { title: e.title.replace(/^⚠ /, ''), location: e.klass.data.venue, start: toLocal(s), end: toLocal(en) })
    } else if (e.uni) {
      const it = e.uni.item!
      if (e.uni.kind === 'exam') update(it.id, { date: day, time })
      else update(it.id, { due: day, time })
    } else if (e.session) {
      const k = e.session.key, moves = settings.moves || {}
      saveSettings({ moves: { ...moves, [k]: { ...moves[k], date: day === k.slice(0, 10) ? undefined : day, time } } })
    } else if (e.step) {
      const { p, s: st } = e.step
      update(p.id, { steps: p.data.steps.map(x => x.id === st.id ? { ...x, due: day, time } : x) })
    }
  }
  const scrollPos = useRef<number | null>(null)
  useLayoutEffect(() => { scrollPos.current = null }, [view])
  // keep the same hours in view when stepping between weeks/days (and while carrying an event across)
  useLayoutEffect(() => { const sc = scroller.current; if (!sc) return; sc.style.scrollBehavior = 'auto'; sc.scrollTop = scrollPos.current ?? Math.max(0, (days.some(d => sameDay(d, now)) ? now.getHours() - 1.5 : 6.5) * HOUR); sc.style.scrollBehavior = '' }, [view, key(days[0] || monthStart)])

  const title = view === 'day' ? <><b>{anchor.getDate()} {MON[anchor.getMonth()]}</b> <span>{anchor.getFullYear()}</span></> : <><b>{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][(view === 'month' ? monthStart : days[3] || anchor).getMonth()]}</b> <span>{(view === 'month' ? monthStart : days[3] || anchor).getFullYear()}</span></>
  const animKey = `${view}-${key(view === 'month' ? monthStart : days[0])}`
  const anim = dir > 0 ? 'cal-in-r' : dir < 0 ? 'cal-in-l' : 'cal-in-f'

  const Chip = ({ e }: { e: Ev }) => <button className={'cal-ad' + (e.done ? ' done' : '') + (drag?.e.id === e.id && drag.mode !== 'copy' ? ' lifted' : '')} style={{ ['--c' as any]: e.color }} onPointerDown={ev => startPress(ev, e)} onClick={ev => { ev.stopPropagation(); if (!swallowClick.current) setOpen(e) }} title={e.title}>{e.done ? '✓ ' : ''}{e.title}</button>

  const T = (d: Date) => mobile ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : tm(d)
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const newEvt = (r?: DOMRect) => { const d = view === 'month' ? today() : anchor; startDraft(d, sameDay(d, new Date()) ? Math.min(22, new Date().getHours() + 1) : 9, r ? r.left - 300 : 0, r ? r.bottom + 8 : 0) }
  const sw = useRef<{ x: number; y: number } | null>(null)
  const swipe = (step: (n: number) => void) => ({
    onTouchStart: (ev: React.TouchEvent) => { sw.current = { x: ev.touches[0].clientX, y: ev.touches[0].clientY } },
    onTouchEnd: (ev: React.TouchEvent) => { const a = sw.current; sw.current = null; if (!a || press.current || dragRef.current) return; const t = ev.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1) },
  })
  const setDay = (d: Date) => { setDir(+d > +anchor ? 1 : +d < +anchor ? -1 : 0); setAnchor(d); setSel(null) }
  const tapEv = (e: Ev) => { if (swallowClick.current) return; if (mobile && view === 'day' && !e.allDay && sel !== e.id && canDrag(e)) { setSel(e.id); haptic(); return } setSel(null); setOpen(e) }
  return <div className={'cal' + (mobile ? ' mcal' : '')}>
    {(dragging ? drag : fly) && (() => { const f = (dragging ? drag : fly)!; return <div ref={flyRef} className={'cal-fly' + (f.allDay || view === 'month' ? ' chip' : '')} style={{ ['--c' as any]: f.e.color }}>
      <b>{f.mode === 'copy' ? '+ ' : ''}{f.e.title}</b>{!f.allDay && <span>{T(new Date(2000, 0, 1, 0, f.min))}</span>}</div> })()}
    <section className="cal-main">
      {mobile && view !== 'month' ? <header className="mcal-head">
        <div className="mcal-top"><button className="mcal-back" onClick={() => { setSel(null); pick('month') }}>{Icon.left}{MONTHS[anchor.getMonth()]}</button><span className="grow" />
          <button className="mcal-today" onClick={() => { goToday(); setSel(null) }}>Today</button><button className="mcal-plus" onClick={() => newEvt()} aria-label="New event">{Icon.plus}</button></div>
        <div className="mcal-strip" {...swipe(n => { setDir(n); setAnchor(a => addDays(a, 7 * n)); setSel(null) })}>{Array.from({ length: 7 }, (_, i) => addDays(sunday(anchor), i)).map(d => <button key={key(d)} className={'msd' + (sameDay(d, anchor) ? ' sel' : '') + (sameDay(d, now) ? ' now' : '')} onClick={() => setDay(d)}><span className="w">{DOW3[d.getDay()][0]}</span><span className="d">{d.getDate()}</span></button>)}</div>
        <div className="mcal-date">{DAYS[anchor.getDay()]}&nbsp; {anchor.getDate()} {MONTHS[anchor.getMonth()]} {anchor.getFullYear()}</div>
      </header> :
      <header className="cal-head">
        <div className="cal-title">{title}</div>
        <div className="cal-seg" style={{ ['--i' as any]: ['day', 'week', 'month'].indexOf(view) }}>
          <span className="pill" />{(['day', 'week', 'month'] as View[]).map(v => <button key={v} className={view === v ? 'on' : ''} onClick={() => pick(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <div className="cal-nav">
          <button onClick={() => go(-1)} aria-label="Previous">{Icon.left}</button>
          <button className="today" onClick={goToday}>Today</button>
          <button onClick={() => go(1)} aria-label="Next">{Icon.right}</button>
          <button onClick={e => newEvt(e.currentTarget.getBoundingClientRect())} aria-label="New event" className="plus">{Icon.plus}</button>
        </div>
      </header>}

      {view === 'month' ? <div key={animKey} className={'cal-month ' + anim}>
        {DOW3.map(d => <div key={d} className="mh">{d}</div>)}
        {Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).map(d => {
          const evs = all.filter(e => +e.start < +addDays(d, 1) && +e.end > +d).sort((a, b) => +b.allDay - +a.allDay || +a.start - +b.start)
          const max = mobile ? 2 : 3
          return <div key={key(d)} data-mc={key(d)} className={'mc' + (d.getMonth() !== monthStart.getMonth() ? ' out' : '') + (drag && drag.day === key(d) && view === 'month' ? ' drop' : '')} onPointerUp={ev => { if (ev.target !== ev.currentTarget) return; const k = key(d) + ':m', t = Date.now(); const r = ev.currentTarget.getBoundingClientRect(); if (t - lastTap.current.t < 350 && lastTap.current.k === k) { lastTap.current = { t: 0, k: '' }; startDraft(d, 9, r.right, r.top) } else { lastTap.current = { t, k }; setTimeout(() => { if (lastTap.current.k === k && lastTap.current.t === t) openDay(d) }, 360) } }}>
            <span className={'num' + (sameDay(d, now) ? ' now' : '')}>{d.getDate()}</span>
            {evs.slice(0, max).map(e => <button key={e.id} className={'mev' + (drag?.e.id === e.id && drag.mode !== 'copy' ? ' lifted' : '')} style={{ ['--c' as any]: e.color }} onPointerDown={ev => startPress(ev, e)} onClick={ev => { ev.stopPropagation(); if (!swallowClick.current) setOpen(e) }}><i />{!e.allDay && <em>{T(e.start)} </em>}{e.title}</button>)}
            {drag && view === 'month' && drag.day === key(d) && drag.day !== key(drag.e.start) && <span className="mev drag-ghost drag-slot" style={{ ['--c' as any]: drag.e.color }}><i />{drag.e.title}</span>}
            {evs.length > max && <span className="more">{evs.length - max} more</span>}
          </div>
        })}
      </div> : <div key={animKey} ref={gridRef} className={'cal-grid ' + anim} style={{ ['--n' as any]: days.length, ['--h' as any]: HOUR + 'px', position: 'relative' }}>
        <div className={'cal-edge' + (edge < 0 ? ' on' : '')} style={{ left: 0, ['--d' as any]: 'left' }}>{Icon.left}</div>
        <div className={'cal-edge' + (edge > 0 ? ' on' : '')} style={{ right: 0, ['--d' as any]: 'right' }}>{Icon.right}</div>
        <div className="cal-dh"><div className="gut" />{days.map(d => <button key={key(d)} className={'dh' + (sameDay(d, now) ? ' now' : '')} onClick={() => view === 'week' && openDay(d)}>
          {mobile && view === 'week' ? <><span className="w">{DOW3[d.getDay()][0]}</span><span className="d">{d.getDate()}</span></> : <><span className="d">{d.getDate()}</span> <span className="w">{DOW3[d.getDay()]}</span></>}
        </button>)}</div>
        <div className="cal-allday"><div className="gut">all-day</div>{days.map(d => <div key={key(d)} className="adc" data-adc={key(d)} onPointerUp={ev => tapSlot(ev, d, true)}>{all.filter(e => e.allDay && sameDay(e.start, d)).map(e => <Chip key={e.id} e={e} />)}{drag?.allDay && drag.day === key(d) && !(drag.e.allDay && drag.day === key(drag.e.start) && drag.mode !== 'copy') && <span className="cal-ad drag-ghost drag-slot" style={{ ['--c' as any]: drag.e.color }}>{drag.e.title}</span>}</div>)}</div>
        <div className="cal-body" ref={scroller} onScroll={e => { scrollPos.current = e.currentTarget.scrollTop }} {...(mobile && view === 'day' ? swipe(n => { go(n); setSel(null) }) : {})}>
          <div className="cal-hours" style={{ height: HOUR * 24 }}>
            <div className="gut">{Array.from({ length: 23 }, (_, h) => <span key={h} style={{ top: (h + 1) * HOUR }}>{mobile ? `${String(h + 1).padStart(2, '0')}:00` : h12(h + 1)}</span>)}{mobile && days.some(d => sameDay(d, now)) && <b className="nowlbl" style={{ top: (now.getHours() + now.getMinutes() / 60) * HOUR }}>{T(now)}</b>}</div>
            {days.map(d => {
              const evs = layout(all.filter(e => !e.allDay && sameDay(e.start, d)))
              const isNow = sameDay(d, now)
              return <div key={key(d)} className="col" data-col={key(d)} onPointerUp={ev => tapSlot(ev, d)}>
                {drag && !drag.allDay && drag.day === key(d) && <div className={'tev drag-ghost' + (isRz(drag.mode) ? '' : ' drag-slot')} style={{ top: drag.min / 60 * HOUR, height: Math.max(HOUR / 2.4, drag.dur / 60 * HOUR) - 2, left: 2, width: 'calc(100% - 4px)', ['--c' as any]: drag.e.color }}><b>{drag.mode === 'copy' ? '+ ' : ''}{drag.e.title}</b><span>{T(new Date(2000, 0, 1, 0, drag.min))}{isRz(drag.mode) ? ` – ${T(new Date(2000, 0, 1, 0, drag.min + drag.dur))}` : ''}</span></div>}
                {draft && !draft.d.allDay && !draft.item && sameDay(new Date(draft.d.start), d) && (() => { const s = new Date(draft.d.start), e = new Date(draft.d.end); return <div className="tev ghost" style={{ top: (s.getHours() + s.getMinutes() / 60) * HOUR, height: Math.max(20, (+e - +s) / 3600e3 * HOUR) - 2, left: 2, width: 'calc(100% - 4px)', ['--c' as any]: '#0a84ff' }}><b>{draft.d.title || 'New Event'}</b></div> })()}
                {evs.map(({ e, col, cols }) => { const top = (e.start.getHours() + e.start.getMinutes() / 60) * HOUR, h = Math.max(HOUR / 2.4, (+e.end - +e.start) / 3600e3 * HOUR)
                  return <button key={e.id} className={'tev' + (e.clash ? ' clash' : '') + (sel === e.id ? ' sel' : '') + (drag?.e.id === e.id && drag.mode !== 'copy' ? ' lifted' : '')} style={{ top, height: h - 2, left: `calc(${col / cols * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)`, ['--c' as any]: e.color }} onPointerDown={ev => startPress(ev, e)} onClick={ev => { ev.stopPropagation(); tapEv(e) }}>
                    {sel === e.id && e.item && <span className="hdl top" onPointerDown={ev => startPress(ev, e, 'resizeTop')} onClick={ev => ev.stopPropagation()}><i /></span>}
                    {sel === e.id && canResize(e) && <span className="hdl bot" onPointerDown={ev => startPress(ev, e, 'resize')} onClick={ev => ev.stopPropagation()}><i /></span>}
                    <b>{e.title}</b>{h > 34 && <span>{T(e.start)}{e.sub ? ` · ${e.sub}` : ''}</span>}{canResize(e) && <span className="rz" onPointerDown={ev => startPress(ev, e, 'resize')} onClick={ev => ev.stopPropagation()} />}</button> })}
                {isNow && <div className="nowline" style={{ top: (now.getHours() + now.getMinutes() / 60) * HOUR }}><i /></div>}
              </div>
            })}
          </div>
        </div>
      </div>}
    </section>

    {open && open.item && <EventPopover key={open.id} item={open.item} init={open.item.data} anchor={null} onClose={() => setOpen(null)} onDuplicate={it => setTimeout(() => setOpen({ item: it, id: it.id, cal: 'events', title: it.data.title, color: '#0a84ff', allDay: !!it.data.allDay, start: new Date(it.data.start), end: new Date(it.data.end) }), 180)} />}
    {open && open.ext !== undefined && <Modal title={open.title} onClose={() => setOpen(null)}>
      <When e={open} />
      {open.sub && <p className="small" style={{ margin: '0 0 10px' }}>{open.sub}</p>}
      <p className="tiny sub" style={{ margin: '0 0 14px' }}>This comes from your synced calendar{open.ext ? ` “${open.ext}”` : ''}, so change it there (e.g. Google Calendar) and it updates here. You can hide it from this app.</p>
      <div className="row between"><span /><button className="btn" onClick={() => { saveSettings({ hiddenEvents: [...(settings.hiddenEvents || []), open.id] }); setOpen(null) }}>Hide here</button></div>
    </Modal>}
    {open?.session && <SessionModal e={open} onClose={() => setOpen(null)} />}
    {open?.klass && <ClassModal e={open} onClose={() => setOpen(null)} onThisWeek={d => { setOpen(null); setDraft({ d, x: 0, y: 0 }) }} />}
    {open?.step && <StepEditor p={open.step.p} step={open.step.s} onClose={() => setOpen(null)} />}
    {open?.uni && <UniEditor f={open.uni} onClose={() => setOpen(null)} />}
    {draft && <EventPopover init={draft.d} anchor={mobile || (!draft.x && !draft.y) ? null : { x: draft.x, y: draft.y }} onChange={d => setDraft(dr => dr && { ...dr, d })} onClose={() => setDraft(null)} />}
  </div>
}

function EventPopover({ item, init, anchor, onClose, onChange, onDuplicate }: { item?: Item<CalItem>; init: CalItem; anchor: { x: number; y: number } | null; onClose: () => void; onChange?: (d: CalItem) => void; onDuplicate?: (it: Item<CalItem>) => void }) {
  const { add, update, remove } = useStore()
  const [d, setD] = useState<CalItem>(init)
  const [closing, setClosing] = useState(false)
  const set = (p: Partial<CalItem>) => { const n = { ...d, ...p }; if (p.start && +new Date(n.end) <= +new Date(p.start)) { const x = new Date(+new Date(p.start) + 3600e3); n.end = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}T${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` }; setD(n); onChange?.(n) }
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => { setTimeout(() => { titleRef.current?.focus(); titleRef.current?.select() }, 30) }, [])
  const close = () => { setClosing(true); setTimeout(onClose, 160) }
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const save = async () => { const data = { ...d, title: d.title.trim() || 'New Event' }; if (item) await update(item.id, data); else await add('event', data); close() }
  const W = 440, sheet = !anchor && innerWidth < 760
  const pos = anchor ? (() => { const left = anchor.x + 12 + W > innerWidth - 8 ? Math.max(8, anchor.x - W - 220) : anchor.x + 12; const top = Math.min(Math.max(12, anchor.y - 60), innerHeight - 560); return { left, top: Math.max(12, top) } })() : null
  const datePart = (v: string) => v.slice(0, 10), timePart = (v: string) => v.slice(11, 16)
  return <div className={'pop-bg' + (pos ? ' anchored' : '') + (closing ? ' closing' : '')} onPointerDown={e => e.target === e.currentTarget && close()}>
    <div className={'pop' + (sheet ? ' sheet' : '')} style={pos ? { left: pos.left, top: pos.top, width: W, transformOrigin: pos.left > (anchor!.x) ? 'left top' : 'right top' } : undefined}>
      {sheet ? <div className="sheet-h"><button onClick={close}>Cancel</button><b>{item ? 'Edit Event' : 'New Event'}</b><button className="add" disabled={!item && !d.title.trim()} onClick={save}>{item ? 'Done' : 'Add'}</button></div> : <h3>{item ? 'Edit Event' : 'Add Event'}</h3>}
      <div className="pgrp">
      <input ref={titleRef} className="ttl" value={d.title} placeholder="Title" onChange={e => set({ title: e.target.value })} onKeyDown={e => e.key === 'Enter' && save()} />
      <input value={d.location || ''} onChange={e => set({ location: e.target.value })} placeholder="Location or Video Call" />
      </div><div className="pgrp">
      {!sheet && <div className="prow"><span>Calendar</span><span className="pv">Events <i className="dot" style={{ background: '#0a84ff' }} /></span></div>}
      <div className="prow"><span>{sheet ? 'All-day' : 'All Day'}</span><button className={'sw' + (d.allDay ? ' on' : '')} onClick={() => set({ allDay: !d.allDay })} aria-label="All day"><i /></button></div>
      <div className="prow"><span>Starts</span><span className="pv"><input type="date" value={datePart(d.start)} onChange={e => e.target.value && set({ start: e.target.value + 'T' + timePart(d.start) })} />{!d.allDay && <input type="time" value={timePart(d.start)} onChange={e => e.target.value && set({ start: datePart(d.start) + 'T' + e.target.value })} />}</span></div>
      <div className="prow"><span>Ends</span><span className="pv"><input type="date" value={datePart(d.end)} onChange={e => e.target.value && set({ end: e.target.value + 'T' + timePart(d.end) })} />{!d.allDay && <input type="time" value={timePart(d.end)} onChange={e => e.target.value && set({ end: datePart(d.end) + 'T' + e.target.value })} />}</span></div>
      </div>{sheet && <div className="pgrp"><div className="prow"><span>Calendar</span><span className="pv"><i className="dot" style={{ background: '#0a84ff' }} /> Events</span></div></div>}
      <div className="pgrp"><textarea rows={sheet ? 4 : 2} value={d.notes || ''} onChange={e => set({ notes: e.target.value })} placeholder="Notes" /></div>
      {item && onDuplicate && <button className="pdup" onClick={async () => { const it = await add('event', { ...d, title: d.title.trim() || 'New Event' }); if (it) { haptic(); close(); onDuplicate(it as Item<CalItem>) } }}>Duplicate</button>}
      {sheet ? item && <button className="pgrp sheet-del" onClick={async () => { await remove(item.id); close() }}>Delete Event</button>
        : <div className="pbtns">{item ? <button className="pc" onClick={async () => { await remove(item.id); close() }}>Delete</button> : <button className="pc" onClick={close}>Cancel</button>}<button className="pa" onClick={save}>{item ? 'Save' : 'Add'}</button></div>}
    </div>
  </div>
}
export { parseKey }

const toLoc = (d: Date) => `${key(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
function When({ e }: { e: Ev }) {
  const day = `${DOW3[e.start.getDay()]} ${e.start.getDate()} ${MON[e.start.getMonth()]}`
  return <div className="row" style={{ gap: 8, marginBottom: 10 }}><span className="dot" style={{ background: e.color }} /><span className="sub small">{e.allDay ? `${day} · all day` : `${day} · ${tm(e.start)} – ${tm(e.end)}`}</span></div>
}

function ClassModal({ e, onClose, onThisWeek }: { e: Ev; onClose: () => void; onThisWeek: (d: CalItem) => void }) {
  const { update } = useStore()
  const [edit, setEdit] = useState(false)
  const c = e.klass!, dk = key(e.start)
  if (edit) return <UniEditor f={{ kind: 'class', item: c }} onClose={onClose} />
  const skip = () => update(c.id, { skip: [...(c.data.skip || []), dk] })
  return <Modal title={e.title.replace(/^⚠ /, '')} onClose={onClose}>
    <When e={e} />
    {e.sub && <p className="small" style={{ margin: '0 0 14px' }}>{e.sub}</p>}
    <div className="stack small">
      <button className="btn" onClick={() => setEdit(true)}>Edit every week</button>
      <button className="btn" onClick={() => { skip(); onThisWeek({ title: e.title.replace(/^⚠ /, ''), location: c.data.venue, start: toLoc(e.start), end: toLoc(e.end) }) }}>Change just this week</button>
      <button className="btn ghost" onClick={() => { skip(); onClose() }}>Skip just this week</button>
    </div>
  </Modal>
}

function SessionModal({ e, onClose }: { e: Ev; onClose: () => void }) {
  const { settings, saveSettings } = useStore()
  const s = e.session!, moves = settings.moves || {}
  const [log, setLog] = useState(false)
  const [d, setD] = useState({ date: s.date, title: s.title, minutes: String(s.minutes), detail: s.detail, time: s.time || '' })
  if (log) return <LogModal session={s} existing={e.log} onClose={onClose} />
  const put = (o: any) => { saveSettings({ moves: { ...moves, [s.key]: o } }); onClose() }
  const reset = () => { const m = { ...moves }; delete m[s.key]; saveSettings({ moves: m }); onClose() }
  return <Modal title={s.title} onClose={onClose}>
    <div className="form">
      <div className="row between"><span className="sub small">{SPORT_LABEL[s.sport]} · {s.minutes} min{e.log ? ' · logged ✓' : ''}</span><button className="btn primary sm" onClick={() => setLog(true)}>{e.log ? 'View log' : 'Log it'}</button></div>
      <div className="three-col"><label className="f">Day<input type="date" value={d.date} onChange={x => setD({ ...d, date: x.target.value })} /></label><label className="f">Time<input type="time" value={d.time} onChange={x => setD({ ...d, time: x.target.value })} /></label><label className="f">Minutes<input inputMode="numeric" value={d.minutes} onChange={x => setD({ ...d, minutes: x.target.value })} /></label></div>
      <label className="f">Title<input value={d.title} onChange={x => setD({ ...d, title: x.target.value })} /></label>
      <label className="f">Session<textarea rows={4} value={d.detail} onChange={x => setD({ ...d, detail: x.target.value })} /></label>
      <div className="row between">
        <div className="row">{s.edited ? <button className="btn ghost" onClick={reset}>Back to plan</button> : null}<button className="btn ghost" onClick={() => put({ ...moves[s.key], skip: true })}>Skip</button></div>
        <button className="btn primary" onClick={() => put({ date: d.date && d.date !== s.key.slice(0, 10) ? d.date : undefined, title: d.title, minutes: Number(d.minutes) || s.minutes, detail: d.detail, time: d.time || undefined })}>Save</button>
      </div>
      <p className="tiny sub" style={{ margin: 0 }}>Changes only this session. The rest of your plan stays the same.</p>
    </div>
  </Modal>
}
