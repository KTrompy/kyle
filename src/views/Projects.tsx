import { useState } from 'react'
import { useStore, Item } from '../store'
import { relDay, key, today } from '../dates'
import { Modal } from '../ui'

export type Step = { id: string; text: string; due?: string; done?: boolean; time?: string; mins?: number }
export type Proj = { name: string; goal?: string; color: string; steps: Step[] }
const COLORS = ['#ff9f0a', '#30d158', '#64d2ff', '#bf5af2', '#ff375f', '#ffd60a', '#5e5ce6']
const uid = () => Math.random().toString(36).slice(2, 9)

function ProjectEditor({ p, onClose }: { p?: Item<Proj>; onClose: () => void }) {
  const { add, update, remove, of } = useStore()
  const [name, setName] = useState(p?.data.name || '')
  const [goal, setGoal] = useState(p?.data.goal || '')
  const save = async () => {
    if (!name.trim()) return
    if (p) await update(p.id, { name: name.trim(), goal: goal.trim() || undefined })
    else await add('proj', { name: name.trim(), goal: goal.trim() || undefined, color: COLORS[of('proj').length % COLORS.length], steps: [] })
    onClose()
  }
  return <Modal title={p ? 'Edit project' : 'New project'} onClose={onClose}><div className="form">
    <label className="f">Name<input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && save()} placeholder="e.g. Build a bike setup" /></label>
    <label className="f">Goal<input value={goal} onChange={e => setGoal(e.target.value)} placeholder="optional, one line" /></label>
    <div className="row between">{p ? <button className="btn ghost" onClick={async () => { await remove(p.id); onClose() }}>Delete</button> : <span />}<button className="btn primary" onClick={save}>Save</button></div>
  </div></Modal>
}

export function StepEditor({ p, step, onClose }: { p: Item<Proj>; step: Step; onClose: () => void }) {
  const { update } = useStore()
  const [text, setText] = useState(step.text), [due, setDue] = useState(step.due || '')
  const put = (steps: Step[]) => { update(p.id, { steps }); onClose() }
  return <Modal title={p.data.name} onClose={onClose}><div className="form">
    <label className="f">Step<input value={text} onChange={e => setText(e.target.value)} /></label>
    <label className="f">Due<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
    <div className="row between">
      <div className="row"><button className="btn ghost" onClick={() => put(p.data.steps.filter(s => s.id !== step.id))}>Delete</button>
        <button className="btn ghost" onClick={() => put(p.data.steps.map(s => s.id === step.id ? { ...s, done: !s.done } : s))}>{step.done ? 'Not done' : 'Mark done'}</button></div>
      <button className="btn primary" onClick={() => put(p.data.steps.map(s => s.id === step.id ? { ...s, text: text.trim() || s.text, due: due || undefined } : s))}>Save</button>
    </div>
  </div></Modal>
}

function ProjectCard({ p, onEdit, onStep }: { p: Item<Proj>; onEdit: () => void; onStep: (s: Step) => void }) {
  const { update } = useStore()
  const [text, setText] = useState(''), [due, setDue] = useState('')
  const steps = p.data.steps, done = steps.filter(s => s.done).length, tk = key(today())
  const addStep = () => { if (!text.trim()) return; update(p.id, { steps: [...steps, { id: uid(), text: text.trim(), due: due || undefined }] }); setText(''); setDue('') }
  return <div className="card proj" style={{ ['--c' as any]: p.data.color }}>
    <div className="row between" style={{ alignItems: 'flex-start' }}>
      <div className="grow" style={{ cursor: 'pointer' }} onClick={onEdit}><div className="proj-name"><span className="dot" style={{ background: p.data.color }} />{p.data.name}</div>{p.data.goal && <div className="small sub" style={{ marginTop: 4 }}>{p.data.goal}</div>}</div>
      <span className="small sub">{done}/{steps.length}</span>
    </div>
    <div className="proj-bar"><i style={{ width: `${steps.length ? done / steps.length * 100 : 0}%` }} /></div>
    <div className="list">{steps.map(s => <div className={'li' + (s.done ? ' done' : '')} key={s.id}>
      <input type="checkbox" checked={!!s.done} onChange={() => update(p.id, { steps: steps.map(x => x.id === s.id ? { ...x, done: !x.done } : x) })} />
      <div className="t" style={{ cursor: 'pointer' }} onClick={() => onStep(s)}>{s.text}</div>
      {s.due && <span className="tiny" style={{ color: !s.done && s.due < tk ? 'var(--accent)' : 'var(--muted)' }}>{relDay(s.due)}</span>}
    </div>)}</div>
    <div className="row proj-add"><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && addStep()} placeholder="Add a step…" /><input type="date" value={due} onChange={e => setDue(e.target.value)} aria-label="Due date" /><button className="btn" onClick={addStep}>Add</button></div>
  </div>
}

export default function Projects() {
  const { of } = useStore()
  const projects = of<Proj>('proj')
  const [edit, setEdit] = useState<Item<Proj> | 'new' | null>(null)
  const [step, setStep] = useState<{ p: Item<Proj>; s: Step } | null>(null)
  return <div>
    <div className="head"><div><h1>Projects</h1><div className="sub">{projects.length ? `${projects.length} on the go` : 'Personal projects, broken into steps'}</div></div>
      <button className="btn primary" onClick={() => setEdit('new')}>New project</button></div>
    <div className="grid">{projects.map(p => <ProjectCard key={p.id} p={p} onEdit={() => setEdit(p)} onStep={s => setStep({ p, s })} />)}</div>
    {!projects.length && <div className="card empty" style={{ textAlign: 'center' }}>No projects yet. Start one and add its first few steps.</div>}
    {edit && <ProjectEditor p={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    {step && <StepEditor p={step.p} step={step.s} onClose={() => setStep(null)} />}
  </div>
}
