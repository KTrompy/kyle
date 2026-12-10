import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useStore, Item } from '../store'
import { addDays, key, MON, parseKey, today } from '../dates'
import { Icon, Modal, useEvents, sportColor } from '../ui'
import { sessionsFor, Session, SPORT_LABEL } from '../plan'
import { Log, LogModal } from '../log'
import { Task, TaskEditor } from './Tasks'
import { useUni } from './Uni'

type View = 'day' | 'week' | 'month'
export type CalItem = { title: string; location?: string; start: string; end: string; allDay?: boolean; notes?: string }
type Ev = { item?: Item<CalItem>; id: string; cal: string; title: string; sub?: string; color: string; allDay: boolean; start: Date; end: Date; done?: boolean; session?: Session; task?: Item<Task>; log?: Item<Log> }
const DOW3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const sunday = (d: Date) => addDays(d, -d.getDay())
const sameDay = (a: Date, b: Date) => key(a) === key(b)
const h12 = (h: number) => h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? 'Noon' : `${h - 12} PM`
const tm = (d: Date) => { const h = d.getHours(), m = d.getMinutes(); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` }
const at = (d: Date, hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); const x = new Date(d); x.setHours(h, m || 0, 0, 0); return x }

function useCalEvents(from: Date, to: Date) {
  const { of, settings } = useStore()
  const { events } = useEvents(from, to)
  const { classesOn, course, assignments, exams } = useUni()
  const logs = of<Log>('log'), tasks = of<Task>('task'), mine = of<CalItem>('event')
  return useMemo(() => {
    const out: Ev[] = []
    for (let d = new Date(from); d < to; d = addDays(d, 1)) {
      const dk = key(d)
      sessionsFor(d, settings).filter(s => s.sport !== 'rest').forEach(s => {
        const log = logs.find(l => l.data.sessionKey === s.key)
        out.push({ id: s.key, cal: 'training', title: s.title.replace(/:.*/, ''), sub: `${SPORT_LABEL[s.sport]} · ${s.minutes} min`, color: sportColor(s.sport), allDay: true, start: d, end: addDays(d, 1), done: !!log, session: s, log })
      })
      classesOn(d).forEach(c => { const co = course(c.data.course); out.push({ id: c.id + dk, cal: 'classes', title: `${co?.data.code || co?.data.name || 'Class'}${c.data.kind ? ' ' + c.data.kind : ''}`, sub: c.data.venue, color: co?.data.color || '#7c8ea6', allDay: false, start: at(d, c.data.start), end: at(d, c.data.end) }) })
      assignments.filter(a => a.data.due === dk && !a.data.done).forEach(a => out.push({ id: a.id, cal: 'uni', title: `Due: ${a.data.title}`, sub: course(a.data.course)?.data.code, color: 'var(--warn)', allDay: true, start: d, end: addDays(d, 1) }))
      exams.filter(e => e.data.date === dk).forEach(e => { const s = e.data.time ? at(d, e.data.time) : d; out.push({ id: e.id, cal: 'uni', title: `${e.data.title || 'Exam'}${course(e.data.course) ? ' · ' + course(e.data.course)!.data.code : ''}`, sub: e.data.venue, color: 'var(--warn)', allDay: !e.data.time, start: s, end: e.data.time ? new Date(+s + 2 * 3600e3) : addDays(d, 1) }) })
      tasks.filter(t => t.data.due === dk).forEach(t => out.push({ id: t.id, cal: 'tasks', title: t.data.title, color: '#9a9aa2', allDay: true, start: d, end: addDays(d, 1), done: !!t.data.done, task: t }))
    }
    mine.forEach(it => { const s = new Date(it.data.start), e = new Date(it.data.end); if (+e > +from && +s < +to) out.push({ id: it.id, cal: 'events', title: it.data.title, sub: it.data.location, color: '#0a84ff', allDay: !!it.data.allDay, start: it.data.allDay ? new Date(s.getFullYear(), s.getMonth(), s.getDate()) : s, end: e, item: it }) })
    events.forEach(e => out.push({ id: e.id, cal: 'ext:' + e.cal, title: e.title, sub: e.location, color: e.color, allDay: e.allDay, start: e.start, end: e.end }))
    return out
  }, [events, logs, tasks, mine, assignments, exams, settings, +from, +to])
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
  const { settings, saveSettings, update } = useStore()
  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState(today())
  const [dir, setDir] = useState(0)
  const [open, setOpen] = useState<Ev | null>(null)
  const [newDue, setNewDue] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ item?: Item<CalItem>; d: CalItem; x: number; y: number } | null>(null)
  const lastTap = useRef<{ t: number; k: string }>({ t: 0, k: '' })
  const toLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const startDraft = (day: Date, hour: number, x: number, y: number, allDay = false) => {
    const s = new Date(day); s.setHours(allDay ? 0 : hour, 0, 0, 0); const e = new Date(+s + 3600e3)
    setOpen(null); setDraft({ d: { title: 'New Event', start: toLocal(s), end: toLocal(e), allDay }, x, y })
  }
  const tapSlot = (ev: React.PointerEvent<HTMLDivElement>, d: Date, allDay = false) => {
    if (ev.target !== ev.currentTarget) return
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
  const hidden = new Set(settings.calHidden || [])
  const all = useCalEvents(from, to).filter(e => !hidden.has(e.cal))

  const go = (n: number) => { setDir(n); setAnchor(a => view === 'day' ? addDays(a, n) : view === 'week' ? addDays(a, 7 * n) : new Date(a.getFullYear(), a.getMonth() + n, 1)) }
  const goToday = () => { setDir(+today() > +anchor ? 1 : -1); setAnchor(today()) }
  const pick = (v: View) => { setDir(0); setView(v) }
  const openDay = (d: Date) => { setDir(0); setAnchor(d); setView('day') }

  const HOUR = mobile ? 50 : 60
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = Math.max(0, (days.some(d => sameDay(d, now)) ? now.getHours() - 1.5 : 6.5) * HOUR) }, [view])

  const title = view === 'day' ? <><b>{anchor.getDate()} {MON[anchor.getMonth()]}</b> <span>{anchor.getFullYear()}</span></> : <><b>{['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][(view === 'month' ? monthStart : days[3] || anchor).getMonth()]}</b> <span>{(view === 'month' ? monthStart : days[3] || anchor).getFullYear()}</span></>
  const cals = [{ id: 'events', name: 'Events', color: '#0a84ff' }, { id: 'training', name: 'Training', color: '#ff6b4a' }, { id: 'classes', name: 'Classes', color: '#4cc9f0' }, { id: 'uni', name: 'Deadlines & exams', color: '#ffb703' }, { id: 'tasks', name: 'Tasks', color: '#9a9aa2' }, ...settings.calendars.map(c => ({ id: 'ext:' + c.name, name: c.name, color: c.color }))]
  const toggle = (id: string) => saveSettings({ calHidden: hidden.has(id) ? [...hidden].filter(x => x !== id) : [...hidden, id] })
  const animKey = `${view}-${key(view === 'month' ? monthStart : days[0])}`
  const anim = dir > 0 ? 'cal-in-r' : dir < 0 ? 'cal-in-l' : 'cal-in-f'

  const Chip = ({ e }: { e: Ev }) => <button className={'cal-ad' + (e.done ? ' done' : '')} style={{ ['--c' as any]: e.color }} onClick={ev => { ev.stopPropagation(); setOpen(e) }} title={e.title}>{e.done ? '✓ ' : ''}{e.title}</button>

  return <div className="cal">
    <aside className="cal-side">
      <div className="row between" style={{ marginBottom: 10 }}><h3>Calendars</h3></div>
      {cals.map(c => <label key={c.id} className={'cal-tog' + (hidden.has(c.id) ? '' : ' on')}>
        <input type="checkbox" checked={!hidden.has(c.id)} onChange={() => toggle(c.id)} style={{ ['--c' as any]: c.color }} /><span>{c.name}</span></label>)}
    </aside>
    <section className="cal-main">
      <header className="cal-head">
        <div className="cal-title">{title}</div>
        <div className="cal-seg" style={{ ['--i' as any]: ['day', 'week', 'month'].indexOf(view) }}>
          <span className="pill" />{(['day', 'week', 'month'] as View[]).map(v => <button key={v} className={view === v ? 'on' : ''} onClick={() => pick(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <div className="cal-nav">
          <button onClick={() => go(-1)} aria-label="Previous">{Icon.left}</button>
          <button className="today" onClick={goToday}>Today</button>
          <button onClick={() => go(1)} aria-label="Next">{Icon.right}</button>
          <button onClick={() => setNewDue(key(view === 'month' ? today() : anchor))} aria-label="New task" className="plus">{Icon.plus}</button>
        </div>
      </header>

      {view === 'month' ? <div key={animKey} className={'cal-month ' + anim}>
        {DOW3.map(d => <div key={d} className="mh">{d}</div>)}
        {Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).map(d => {
          const evs = all.filter(e => +e.start < +addDays(d, 1) && +e.end > +d).sort((a, b) => +b.allDay - +a.allDay || +a.start - +b.start)
          const max = mobile ? 2 : 3
          return <div key={key(d)} className={'mc' + (d.getMonth() !== monthStart.getMonth() ? ' out' : '')} onPointerUp={ev => { if (ev.target !== ev.currentTarget) return; const k = key(d) + ':m', t = Date.now(); const r = ev.currentTarget.getBoundingClientRect(); if (t - lastTap.current.t < 350 && lastTap.current.k === k) { lastTap.current = { t: 0, k: '' }; startDraft(d, 9, r.right, r.top) } else { lastTap.current = { t, k }; setTimeout(() => { if (lastTap.current.k === k && lastTap.current.t === t) openDay(d) }, 360) } }}>
            <span className={'num' + (sameDay(d, now) ? ' now' : '')}>{d.getDate()}</span>
            {evs.slice(0, max).map(e => <button key={e.id} className="mev" style={{ ['--c' as any]: e.color }} onClick={ev => { ev.stopPropagation(); setOpen(e) }}><i />{!e.allDay && <em>{tm(e.start)} </em>}{e.title}</button>)}
            {evs.length > max && <span className="more">{evs.length - max} more</span>}
          </div>
        })}
      </div> : <div key={animKey} className={'cal-grid ' + anim} style={{ ['--n' as any]: days.length, ['--h' as any]: HOUR + 'px' }}>
        <div className="cal-dh"><div className="gut" />{days.map(d => <button key={key(d)} className={'dh' + (sameDay(d, now) ? ' now' : '')} onClick={() => view === 'week' && openDay(d)}>
          {mobile && view === 'week' ? <><span className="w">{DOW3[d.getDay()][0]}</span><span className="d">{d.getDate()}</span></> : <><span className="d">{d.getDate()}</span> <span className="w">{DOW3[d.getDay()]}</span></>}
        </button>)}</div>
        <div className="cal-allday"><div className="gut">all-day</div>{days.map(d => <div key={key(d)} className="adc" onPointerUp={ev => tapSlot(ev, d, true)}>{all.filter(e => e.allDay && sameDay(e.start, d)).map(e => <Chip key={e.id} e={e} />)}</div>)}</div>
        <div className="cal-body" ref={scroller}>
          <div className="cal-hours" style={{ height: HOUR * 24 }}>
            <div className="gut">{Array.from({ length: 23 }, (_, h) => <span key={h} style={{ top: (h + 1) * HOUR }}>{h12(h + 1)}</span>)}</div>
            {days.map(d => {
              const evs = layout(all.filter(e => !e.allDay && sameDay(e.start, d)))
              const isNow = sameDay(d, now)
              return <div key={key(d)} className="col" onPointerUp={ev => tapSlot(ev, d)}>
                {draft && !draft.d.allDay && !draft.item && sameDay(new Date(draft.d.start), d) && (() => { const s = new Date(draft.d.start), e = new Date(draft.d.end); return <div className="tev ghost" style={{ top: (s.getHours() + s.getMinutes() / 60) * HOUR, height: Math.max(20, (+e - +s) / 3600e3 * HOUR) - 2, left: 2, width: 'calc(100% - 4px)', ['--c' as any]: '#0a84ff' }}><b>{draft.d.title || 'New Event'}</b></div> })()}
                {evs.map(({ e, col, cols }) => { const top = (e.start.getHours() + e.start.getMinutes() / 60) * HOUR, h = Math.max(HOUR / 2.4, (+e.end - +e.start) / 3600e3 * HOUR)
                  return <button key={e.id} className="tev" style={{ top, height: h - 2, left: `calc(${col / cols * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)`, ['--c' as any]: e.color }} onClick={ev => { ev.stopPropagation(); setOpen(e) }}>
                    <b>{e.title}</b>{h > 34 && <span>{tm(e.start)}{e.sub ? ` · ${e.sub}` : ''}</span>}</button> })}
                {isNow && <div className="nowline" style={{ top: (now.getHours() + now.getMinutes() / 60) * HOUR }}><i /></div>}
              </div>
            })}
          </div>
        </div>
      </div>}
    </section>

    {open && open.item && <EventPopover key={open.id} item={open.item} init={open.item.data} anchor={null} onClose={() => setOpen(null)} />}
    {open && !open.item && !open.session && !open.task && <Modal title={open.title} onClose={() => setOpen(null)}>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}><span className="dot" style={{ background: open.color }} /><span className="sub small">{open.allDay ? `${DOW3[open.start.getDay()]} ${open.start.getDate()} ${MON[open.start.getMonth()]} · all day` : `${DOW3[open.start.getDay()]} ${open.start.getDate()} ${MON[open.start.getMonth()]} · ${tm(open.start)} – ${tm(open.end)}`}</span></div>
      {open.sub && <p className="small" style={{ margin: 0 }}>{open.sub}</p>}
    </Modal>}
    {open?.session && <LogModal session={open.session} existing={open.log} onClose={() => setOpen(null)} />}
    {open?.task && <Modal title={open.task.data.title} onClose={() => setOpen(null)}>
      <div className="row between"><span className="sub small">Due {DOW3[open.start.getDay()]} {open.start.getDate()} {MON[open.start.getMonth()]}</span>
        <button className="btn primary" onClick={() => { update(open.task!.id, { done: !open.task!.data.done, doneAt: open.task!.data.done ? undefined : key(today()) }); setOpen(null) }}>{open.task.data.done ? 'Mark not done' : 'Mark done'}</button></div>
    </Modal>}
    {draft && <EventPopover init={draft.d} anchor={mobile ? null : { x: draft.x, y: draft.y }} onChange={d => setDraft(dr => dr && { ...dr, d })} onClose={() => setDraft(null)} />}
    {newDue && <TaskEditor due={newDue} onClose={() => setNewDue(null)} />}
  </div>
}

function EventPopover({ item, init, anchor, onClose, onChange }: { item?: Item<CalItem>; init: CalItem; anchor: { x: number; y: number } | null; onClose: () => void; onChange?: (d: CalItem) => void }) {
  const { add, update, remove } = useStore()
  const [d, setD] = useState<CalItem>(init)
  const [closing, setClosing] = useState(false)
  const set = (p: Partial<CalItem>) => { const n = { ...d, ...p }; if (p.start && +new Date(n.end) <= +new Date(p.start)) { const x = new Date(+new Date(p.start) + 3600e3); n.end = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}T${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` }; setD(n); onChange?.(n) }
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => { setTimeout(() => { titleRef.current?.focus(); titleRef.current?.select() }, 30) }, [])
  const close = () => { setClosing(true); setTimeout(onClose, 160) }
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const save = async () => { const data = { ...d, title: d.title.trim() || 'New Event' }; if (item) await update(item.id, data); else await add('event', data); close() }
  const W = 440
  const pos = anchor ? (() => { const left = anchor.x + 12 + W > innerWidth - 8 ? Math.max(8, anchor.x - W - 220) : anchor.x + 12; const top = Math.min(Math.max(12, anchor.y - 60), innerHeight - 560); return { left, top: Math.max(12, top) } })() : null
  const datePart = (v: string) => v.slice(0, 10), timePart = (v: string) => v.slice(11, 16)
  return <div className={'pop-bg' + (pos ? ' anchored' : '') + (closing ? ' closing' : '')} onPointerDown={e => e.target === e.currentTarget && close()}>
    <div className="pop" style={pos ? { left: pos.left, top: pos.top, width: W, transformOrigin: pos.left > (anchor!.x) ? 'left top' : 'right top' } : undefined}>
      <h3>{item ? 'Edit Event' : 'Add Event'}</h3>
      <input ref={titleRef} className="ttl" value={d.title} onChange={e => set({ title: e.target.value })} onKeyDown={e => e.key === 'Enter' && save()} />
      <input value={d.location || ''} onChange={e => set({ location: e.target.value })} placeholder="Location or Video Call" />
      <div className="prow"><span>Calendar</span><span className="pv">Events <i className="dot" style={{ background: '#0a84ff' }} /></span></div>
      <div className="prow"><span>All Day</span><button className={'sw' + (d.allDay ? ' on' : '')} onClick={() => set({ allDay: !d.allDay })} aria-label="All day"><i /></button></div>
      <div className="prow"><span>Starts</span><span className="pv"><input type="date" value={datePart(d.start)} onChange={e => e.target.value && set({ start: e.target.value + 'T' + timePart(d.start) })} />{!d.allDay && <input type="time" value={timePart(d.start)} onChange={e => e.target.value && set({ start: datePart(d.start) + 'T' + e.target.value })} />}</span></div>
      <div className="prow"><span>Ends</span><span className="pv"><input type="date" value={datePart(d.end)} onChange={e => e.target.value && set({ end: e.target.value + 'T' + timePart(d.end) })} />{!d.allDay && <input type="time" value={timePart(d.end)} onChange={e => e.target.value && set({ end: datePart(d.end) + 'T' + e.target.value })} />}</span></div>
      <textarea rows={2} value={d.notes || ''} onChange={e => set({ notes: e.target.value })} placeholder="Notes" />
      <div className="pbtns">{item ? <button className="pc" onClick={async () => { await remove(item.id); close() }}>Delete</button> : <button className="pc" onClick={close}>Cancel</button>}<button className="pa" onClick={save}>{item ? 'Save' : 'Add'}</button></div>
    </div>
  </div>
}
export { parseKey }
