import { useState } from 'react'
import { useStore, Item } from '../store'
import { DOW, key, today, relDay, parseKey, daysBetween, fmtDay } from '../dates'
import { Modal, Seg } from '../ui'

export type Course = { code: string; name: string; color: string }
// term: label like "Semester 1"; from/to: date keys the class runs between; slot+alt: pick one of several options (alt = not taken)
export type Klass = { course: string; day: number; start: string; end: string; venue?: string; kind?: string; term?: string; from?: string; to?: string; slot?: string; alt?: boolean }
export const inTerm = (c: Klass, dk: string) => (!c.from || dk >= c.from) && (!c.to || dk <= c.to)
export type Assignment = { title: string; course?: string; due: string; done?: boolean; weight?: number }
export type Exam = { course?: string; title?: string; date: string; time?: string; venue?: string }
export type Grade = { course: string; title: string; mark: number; outOf: number; weight?: number }
const COLORS = ['#3d7ea6', '#c08a2e', '#6a5c9c', '#3f7a52', '#b5562f', '#8a6a4f', '#4f7f86']

export function useUni() {
  const { of } = useStore()
  const courses = of<Course>('course'), classes = of<Klass>('class'), assignments = of<Assignment>('assignment'), exams = of<Exam>('exam'), grades = of<Grade>('grade')
  const course = (id?: string) => courses.find(c => c.id === id)
  const classesOn = (d: Date) => classes.filter(c => c.data.day === d.getDay() && !c.data.alt && inTerm(c.data, key(d))).sort((a, b) => a.data.start.localeCompare(b.data.start))
  return { courses, classes, assignments, exams, grades, course, classesOn }
}

type Form = { kind: 'course' | 'class' | 'assignment' | 'exam' | 'grade'; item?: Item }
function Editor({ f, onClose }: { f: Form; onClose: () => void }) {
  const { add, update, remove } = useStore()
  const { courses } = useUni()
  const init: any = f.item?.data || ({ course: { code: '', name: '' }, class: { course: courses[0]?.id, day: 1, start: '08:00', end: '08:45' }, assignment: { title: '', course: courses[0]?.id, due: key(today()) }, exam: { course: courses[0]?.id, date: key(today()), time: '09:00' }, grade: { course: courses[0]?.id, title: '', mark: '', outOf: 100, weight: '' } } as any)[f.kind]
  const [d, setD] = useState<any>(init)
  const set = (p: any) => setD({ ...d, ...p })
  const save = async () => {
    let data = { ...d }
    if (f.kind === 'course') { if (!d.code && !d.name) return; data.color ||= COLORS[courses.length % COLORS.length] }
    if (f.kind === 'grade') { data.mark = Number(d.mark); data.outOf = Number(d.outOf) || 100; data.weight = d.weight === '' ? undefined : Number(d.weight); if (isNaN(data.mark)) return }
    if (f.kind === 'class') data.day = Number(d.day)
    if (f.kind === 'assignment' && d.weight !== undefined && d.weight !== '') data.weight = Number(d.weight)
    if (f.item) await update(f.item.id, data); else await add(f.kind, data); onClose()
  }
  const CoursePick = <label className="f">Course<select value={d.course || ''} onChange={e => set({ course: e.target.value || undefined })}><option value="">—</option>{courses.map(c => <option key={c.id} value={c.id}>{c.data.code} {c.data.name}</option>)}</select></label>
  const titles = { course: 'Course', class: 'Class', assignment: 'Assignment', exam: 'Exam', grade: 'Grade' }
  return <Modal title={(f.item ? 'Edit ' : 'Add ') + titles[f.kind].toLowerCase()} onClose={onClose}>
    <div className="form">
      {f.kind === 'course' && <div className="two"><label className="f">Code<input autoFocus value={d.code} onChange={e => set({ code: e.target.value })} placeholder="e.g. MAM1000W" /></label><label className="f">Name<input value={d.name} onChange={e => set({ name: e.target.value })} /></label></div>}
      {f.kind === 'class' && <>{CoursePick}<div className="two"><label className="f">Day<select value={d.day} onChange={e => set({ day: e.target.value })}>{[1, 2, 3, 4, 5, 6, 0].map(i => <option key={i} value={i}>{DOW[i]}</option>)}</select></label><label className="f">Type<input value={d.kind || ''} onChange={e => set({ kind: e.target.value })} placeholder="Lecture, tut, prac" /></label></div>
        <div className="two"><label className="f">Start<input type="time" value={d.start} onChange={e => set({ start: e.target.value })} /></label><label className="f">End<input type="time" value={d.end} onChange={e => set({ end: e.target.value })} /></label></div>
        <label className="f">Venue<input value={d.venue || ''} onChange={e => set({ venue: e.target.value })} /></label>
        <label className="f">Term<input value={d.term || ''} onChange={e => set({ term: e.target.value || undefined })} placeholder="e.g. Semester 1 (optional)" /></label>
        <div className="two"><label className="f">Runs from<input type="date" value={d.from || ''} onChange={e => set({ from: e.target.value || undefined })} /></label><label className="f">Until<input type="date" value={d.to || ''} onChange={e => set({ to: e.target.value || undefined })} /></label></div></>}
      {f.kind === 'assignment' && <><label className="f">Title<input autoFocus value={d.title} onChange={e => set({ title: e.target.value })} /></label>{CoursePick}
        <div className="two"><label className="f">Due<input type="date" value={d.due} onChange={e => set({ due: e.target.value })} /></label><label className="f">Weight (%)<input inputMode="decimal" value={d.weight ?? ''} onChange={e => set({ weight: e.target.value })} /></label></div></>}
      {f.kind === 'exam' && <>{CoursePick}<label className="f">Title<input value={d.title || ''} onChange={e => set({ title: e.target.value })} placeholder="e.g. Final exam, Test 2" /></label>
        <div className="two"><label className="f">Date<input type="date" value={d.date} onChange={e => set({ date: e.target.value })} /></label><label className="f">Time<input type="time" value={d.time || ''} onChange={e => set({ time: e.target.value })} /></label></div>
        <label className="f">Venue<input value={d.venue || ''} onChange={e => set({ venue: e.target.value })} /></label></>}
      {f.kind === 'grade' && <>{CoursePick}<label className="f">Assessment<input value={d.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Test 1" /></label>
        <div className="two"><label className="f">Mark<input inputMode="decimal" value={d.mark} onChange={e => set({ mark: e.target.value })} /></label><label className="f">Out of<input inputMode="decimal" value={d.outOf} onChange={e => set({ outOf: e.target.value })} /></label></div>
        <label className="f">Weight of final mark (%)<input inputMode="decimal" value={d.weight ?? ''} onChange={e => set({ weight: e.target.value })} placeholder="optional" /></label></>}
      <div className="row between">{f.item ? <button className="btn ghost" onClick={async () => { await remove(f.item!.id); onClose() }}>Delete</button> : <span />}<button className="btn primary" onClick={save}>Save</button></div>
    </div>
  </Modal>
}

export function courseAverage(gs: Item<Grade>[]) {
  if (!gs.length) return null
  const w = gs.every(g => g.data.weight) ? gs.map(g => g.data.weight!) : gs.map(() => 1)
  const tot = w.reduce((a, b) => a + b, 0)
  return gs.reduce((a, g, i) => a + g.data.mark / g.data.outOf * 100 * w[i], 0) / tot
}

export default function Uni() {
  const { update } = useStore()
  const { courses, classes, assignments, exams, grades, course } = useUni()
  const [f, setF] = useState<Form | null>(null)
  const tk = key(today())
  const openA = assignments.filter(a => !a.data.done).sort((a, b) => a.data.due.localeCompare(b.data.due))
  const upExams = exams.filter(e => e.data.date >= tk).sort((a, b) => a.data.date.localeCompare(b.data.date))
  const Tag = ({ id }: { id?: string }) => { const c = course(id); return c ? <span className="row tiny sub" style={{ gap: 4 }}><span className="dot" style={{ background: c.data.color }} />{c.data.code || c.data.name}</span> : null }
  const terms = [...new Map(classes.map(c => [c.data.term || '', c.data.from || ''])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const current = terms.find(([t]) => classes.some(c => (c.data.term || '') === t && (!c.data.to || c.data.to >= tk)))?.[0] ?? terms[0]?.[0] ?? ''
  const [termSel, setTerm] = useState<string | null>(null)
  const term = termSel ?? current
  const shown = classes.filter(c => terms.length < 2 || (c.data.term || '') === term)
  const { update: upd } = useStore()
  const takeSlot = (c: Item<Klass>) => classes.filter(o => o.data.slot === c.data.slot).forEach(o => upd(o.id, { alt: o.id !== c.id }))
  const range = (() => { const t = shown.find(c => c.data.from || c.data.to); return t ? `${t.data.from ? fmtDay(parseKey(t.data.from)) : '…'} to ${t.data.to ? fmtDay(parseKey(t.data.to)) : '…'}` : '' })()
  const days = [1, 2, 3, 4, 5, 6, 0].filter(d => d < 6 && d > 0 || shown.some(c => c.data.day === d))
  return <div>
    <div className="head"><div><h1>Uni</h1><div className="sub">{openA.length} assignments open{upExams[0] ? ` · next exam in ${daysBetween(today(), parseKey(upExams[0].data.date))} days` : ''}</div></div>
      <button className="btn" onClick={() => setF({ kind: 'course' })}>Add course</button></div>
    <div className="grid">
      <div className="card"><div className="row between"><h2>Assignments</h2><button className="btn ghost sm" onClick={() => setF({ kind: 'assignment' })}>+ Add</button></div>
        <div className="list">{openA.map(a => <div className="li" key={a.id}>
          <input type="checkbox" checked={false} onChange={() => update(a.id, { done: true })} />
          <div className="t" style={{ cursor: 'pointer' }} onClick={() => setF({ kind: 'assignment', item: a })}>{a.data.title}<div className="row" style={{ gap: 10 }}><Tag id={a.data.course} /><span className="tiny" style={{ color: a.data.due < tk ? 'var(--warn)' : 'var(--muted)' }}>{relDay(a.data.due)}</span>{a.data.weight ? <span className="tiny sub">{a.data.weight}%</span> : null}</div></div>
        </div>)}{!openA.length && <div className="empty">Nothing due. Add assignments as they’re set.</div>}</div></div>
      <div className="card"><div className="row between"><h2>Exams & tests</h2><button className="btn ghost sm" onClick={() => setF({ kind: 'exam' })}>+ Add</button></div>
        <div className="list">{upExams.map(e => <div className="li" key={e.id} style={{ cursor: 'pointer' }} onClick={() => setF({ kind: 'exam', item: e })}>
          <div className="t">{e.data.title || 'Exam'} <Tag id={e.data.course} /><div className="tiny sub">{relDay(e.data.date)}{e.data.time ? ` · ${e.data.time}` : ''}{e.data.venue ? ` · ${e.data.venue}` : ''}</div></div>
          <span className="chip">{daysBetween(today(), parseKey(e.data.date))}d</span></div>)}{!upExams.length && <div className="empty">No exams scheduled.</div>}</div></div>
      <div className="card" style={{ gridColumn: '1/-1' }}><div className="row between"><h2>Weekly timetable</h2><button className="btn ghost sm" onClick={() => setF({ kind: 'class' })}>+ Add class</button></div>
        {terms.length > 1 && <div style={{ marginBottom: 10 }}><Seg value={term} options={terms.map(([t]) => [t, t || 'Other'] as [string, string])} onChange={setTerm} /></div>}
        <p className="tiny sub" style={{ marginTop: -4 }}>{range ? `Repeats weekly, ${range}. ` : 'Classes repeat weekly. '}Faded slots are alternatives you’re not taking: tap one to switch to it.</p>
        <div className="week" style={{ gridTemplateColumns: innerWidth > 900 ? `repeat(${days.length},1fr)` : undefined }}>{days.map(d => <div className="day" key={d} style={{ minHeight: 0 }}><div className="dh">{DOW[d]}</div>
          {shown.filter(c => c.data.day === d).sort((a, b) => a.data.start.localeCompare(b.data.start)).map(c => { const co = course(c.data.course); return <div key={c.id} className="it" style={{ borderLeftColor: co?.data.color, cursor: 'pointer', opacity: c.data.alt ? .45 : 1, borderStyle: c.data.alt ? 'dashed' : undefined }} onClick={() => c.data.alt && c.data.slot ? takeSlot(c) : setF({ kind: 'class', item: c })}>
            <b>{c.data.start}</b> {co?.data.code || co?.data.name}{c.data.kind ? ` ${c.data.kind}` : ''}{c.data.alt ? <div className="tiny sub">Alternative · tap to take this one</div> : c.data.venue ? <div className="tiny sub">{c.data.venue}</div> : null}</div> })}
        </div>)}</div></div>
      <div className="card"><div className="row between"><h2>Courses & grades</h2><button className="btn ghost sm" onClick={() => setF({ kind: 'grade' })}>+ Grade</button></div>
        <div className="list">{courses.map(c => { const gs = grades.filter(g => g.data.course === c.id); const avg = courseAverage(gs); return <div key={c.id} className="li" style={{ alignItems: 'flex-start' }}>
          <span className="dot" style={{ background: c.data.color, marginTop: 7 }} />
          <div className="t"><span style={{ cursor: 'pointer' }} onClick={() => setF({ kind: 'course', item: c })}><b>{c.data.code}</b> {c.data.name}</span>
            <div className="tiny sub">{gs.map(g => <span key={g.id} style={{ marginRight: 10, cursor: 'pointer' }} onClick={() => setF({ kind: 'grade', item: g })}>{g.data.title}: {Math.round(g.data.mark / g.data.outOf * 100)}%</span>)}</div></div>
          <b style={{ color: avg == null ? 'var(--faint)' : avg >= 75 ? 'var(--ok)' : avg < 50 ? 'var(--warn)' : undefined }}>{avg == null ? '—' : `${avg.toFixed(0)}%`}</b>
        </div> })}{!courses.length && <div className="empty">Add your courses first, then classes, assignments and grades.</div>}</div></div>
      <div className="card"><h2>Completed</h2><div className="list">{assignments.filter(a => a.data.done).slice(-8).reverse().map(a => <div className="li done" key={a.id}><input type="checkbox" checked onChange={() => update(a.id, { done: false })} /><div className="t">{a.data.title}</div><Tag id={a.data.course} /></div>)}
        {!assignments.some(a => a.data.done) && <div className="empty">Ticked-off assignments land here.</div>}</div></div>
    </div>
    {f && <Editor f={f} onClose={() => setF(null)} />}
  </div>
}
