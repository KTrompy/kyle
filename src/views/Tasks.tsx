import { useState } from 'react'
import { useStore, Item } from '../store'
import { key, today, relDay, parseKey, addDays } from '../dates'
import { Icon, Modal } from '../ui'

export type Task = { title: string; done?: boolean; doneAt?: string; due?: string; priority?: 1 | 2 | 3; project?: string; notes?: string }
export type Project = { name: string; color: string; archived?: boolean }
const COLORS = ['#3d7ea6', '#c08a2e', '#b5562f', '#6a5c9c', '#3f7a52', '#8a6a4f']

export const sortTasks = (a: Item<Task>, b: Item<Task>) =>
  (a.data.priority || 2) - (b.data.priority || 2) || (a.data.due || '9999').localeCompare(b.data.due || '9999')

export function TaskRow({ t, projects, onEdit }: { t: Item<Task>; projects: Item<Project>[]; onEdit?: (t: Item<Task>) => void }) {
  const { update } = useStore()
  const p = projects.find(p => p.id === t.data.project)
  const over = t.data.due && !t.data.done && t.data.due < key(today())
  return <div className={'li' + (t.data.done ? ' done' : '')}>
    <input type="checkbox" checked={!!t.data.done} onChange={e => update(t.id, { done: e.target.checked, doneAt: e.target.checked ? key(today()) : undefined })} />
    <div className="t" onClick={() => onEdit?.(t)} style={{ cursor: onEdit ? 'pointer' : undefined }}>
      {t.data.title}
      <div className="row tiny sub" style={{ gap: 8 }}>
        {t.data.priority === 1 && <span className="prio p1">HIGH</span>}
        {t.data.due && <span style={{ color: over ? 'var(--warn)' : undefined }}>{relDay(t.data.due)}</span>}
        {p && <span className="row" style={{ gap: 4 }}><span className="dot" style={{ background: p.data.color }} />{p.data.name}</span>}
      </div>
    </div>
  </div>
}

export function QuickAdd({ defaultDue, project }: { defaultDue?: string; project?: string }) {
  const { add } = useStore()
  const [v, setV] = useState('')
  const submit = async () => {
    let title = v.trim(); if (!title) return
    let due = defaultDue, priority: 1 | 2 | 3 = 2
    if (/!$|!!/.test(title)) { priority = 1; title = title.replace(/!+/g, '').trim() }
    const m = title.match(/\b(today|tomorrow|tmr)\b/i)
    if (m) { due = key(addDays(today(), /today/i.test(m[1]) ? 0 : 1)); title = title.replace(m[0], '').trim() }
    await add('task', { title, due, priority, project } as Task); setV('')
  }
  return <form onSubmit={e => { e.preventDefault(); submit() }} className="row" style={{ marginTop: 8 }}>
    <input className="grow" value={v} onChange={e => setV(e.target.value)} placeholder="Add a task… (end with ! for high priority, add 'tomorrow')" />
    <button className="btn" type="submit" aria-label="Add" style={{ padding: '8px 10px', lineHeight: 0 }}><span style={{ width: 18, display: 'inline-block' }}>{Icon.plus}</span></button>
  </form>
}

export function TaskEditor({ t, onClose, due }: { t?: Item<Task>; onClose: () => void; due?: string }) {
  const { add, update, remove, of } = useStore()
  const projects = of<Project>('project').filter(p => !p.data.archived)
  const [d, setD] = useState<Task>(t?.data || { title: '', priority: 2, due })
  const save = async () => { if (!d.title.trim()) return; if (t) await update(t.id, d); else await add('task', d); onClose() }
  return <Modal title={t ? 'Edit task' : 'New task'} onClose={onClose}>
    <div className="form">
      <label className="f">Task<input autoFocus value={d.title} onChange={e => setD({ ...d, title: e.target.value })} /></label>
      <div className="two">
        <label className="f">Due<input type="date" value={d.due || ''} onChange={e => setD({ ...d, due: e.target.value || undefined })} /></label>
        <label className="f">Priority<select value={d.priority || 2} onChange={e => setD({ ...d, priority: Number(e.target.value) as any })}><option value={1}>High</option><option value={2}>Normal</option><option value={3}>Low</option></select></label>
      </div>
      <label className="f">Project<select value={d.project || ''} onChange={e => setD({ ...d, project: e.target.value || undefined })}><option value="">None</option>{projects.map(p => <option key={p.id} value={p.id}>{p.data.name}</option>)}</select></label>
      <label className="f">Notes<textarea rows={3} value={d.notes || ''} onChange={e => setD({ ...d, notes: e.target.value })} /></label>
      <div className="row between">{t ? <button className="btn ghost" onClick={async () => { await remove(t.id); onClose() }}>Delete</button> : <span />}<button className="btn primary" onClick={save}>Save</button></div>
    </div>
  </Modal>
}

export default function Tasks() {
  const { of, add, update } = useStore()
  const tasks = of<Task>('task'), projects = of<Project>('project').filter(p => !p.data.archived)
  const [view, setView] = useState<'open' | 'done'>('open')
  const [edit, setEdit] = useState<Item<Task> | null | undefined>(undefined)
  const [newProj, setNewProj] = useState('')
  const tk = key(today()), wk = key(addDays(today(), 7))
  const open = tasks.filter(t => !t.data.done).sort(sortTasks)
  const groups = [
    { name: 'Overdue & today', list: open.filter(t => t.data.due && t.data.due <= tk) },
    { name: 'Next 7 days', list: open.filter(t => t.data.due && t.data.due > tk && t.data.due <= wk) },
    { name: 'Later', list: open.filter(t => t.data.due && t.data.due > wk) },
    { name: 'No date', list: open.filter(t => !t.data.due && !t.data.project) },
  ]
  const done = tasks.filter(t => t.data.done).sort((a, b) => (b.data.doneAt || '').localeCompare(a.data.doneAt || '')).slice(0, 60)
  return <div>
    <div className="head"><div><h1>Tasks</h1><div className="sub">{open.length} open · {tasks.filter(t => t.data.doneAt && parseKey(t.data.doneAt) >= addDays(today(), -6)).length} done this week</div></div>
      <div className="row"><div className="seg"><button className={view === 'open' ? 'on' : ''} onClick={() => setView('open')}>Open</button><button className={view === 'done' ? 'on' : ''} onClick={() => setView('done')}>Done</button></div>
        <button className="btn primary" onClick={() => setEdit(null)}>New task</button></div></div>
    {view === 'done' ? <div className="card"><div className="list">{done.length ? done.map(t => <TaskRow key={t.id} t={t} projects={projects} />) : <div className="empty">Nothing completed yet.</div>}</div></div> :
      <div className="grid">
        <div className="card"><h2>Inbox</h2><QuickAdd />
          {groups.map(g => g.list.length > 0 && <div key={g.name} style={{ marginTop: 16 }}><div className="tiny sub" style={{ marginBottom: 2, fontWeight: 600 }}>{g.name}</div><div className="list">{g.list.map(t => <TaskRow key={t.id} t={t} projects={projects} onEdit={setEdit} />)}</div></div>)}
          {!open.length && <div className="empty" style={{ marginTop: 12 }}>All clear.</div>}
        </div>
        <div className="stack">
          {projects.map(p => {
            const pt = tasks.filter(t => t.data.project === p.id), po = pt.filter(t => !t.data.done).sort(sortTasks)
            return <div className="card" key={p.id}>
              <div className="row between"><h3 className="row"><span className="dot" style={{ background: p.data.color }} />{p.data.name}</h3>
                <span className="row tiny sub">{pt.length - po.length}/{pt.length}<button className="btn ghost sm" onClick={() => update(p.id, { archived: true })}>Archive</button></span></div>
              {pt.length > 0 && <div className="meter" style={{ margin: '8px 0' }}><div style={{ width: `${(pt.length - po.length) / pt.length * 100}%`, background: p.data.color }} /></div>}
              <div className="list">{po.map(t => <TaskRow key={t.id} t={t} projects={[]} onEdit={setEdit} />)}</div>
              <QuickAdd project={p.id} />
            </div>
          })}
          <form className="card row" onSubmit={async e => { e.preventDefault(); if (!newProj.trim()) return; await add('project', { name: newProj.trim(), color: COLORS[projects.length % COLORS.length] }); setNewProj('') }}>
            <input className="grow" value={newProj} onChange={e => setNewProj(e.target.value)} placeholder="New project…" /><button className="btn">Add project</button>
          </form>
        </div>
      </div>}
    {edit !== undefined && <TaskEditor t={edit || undefined} onClose={() => setEdit(undefined)} />}
  </div>
}
