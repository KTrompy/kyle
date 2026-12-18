import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { StoreProvider, useStore } from './store'
import { Icon, LookToggle } from './ui'
import { isDarkLook } from './feel'
import { Boundary } from './Boundary'
import Today from './views/Today'
import CalendarView from './views/Calendar'
import Training from './views/Training'
import Uni from './views/Uni'
import Projects from './views/Projects'
import Review from './views/Review'
import Settings from './views/Settings'

const TABS = [
  { id: 'calendar', label: 'Calendar', icon: Icon.cal, C: CalendarView },
  { id: 'today', label: 'Today', icon: Icon.today, C: Today },
  { id: 'training', label: 'Training', icon: Icon.train, C: Training },
  { id: 'uni', label: 'Uni', icon: Icon.uni, C: Uni },
  { id: 'projects', label: 'Projects', icon: Icon.proj, C: Projects },
  { id: 'review', label: 'Review', icon: Icon.review, C: Review },
  { id: 'settings', label: 'Settings', icon: Icon.settings, C: Settings },
]

function Shell() {
  const { loading, error, look } = useStore()
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'calendar')
  useEffect(() => { const f = () => setTab(location.hash.slice(1) || 'calendar'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const go = (id: string) => { location.hash = id; window.scrollTo(0, 0) }
  const T = TABS.find(t => t.id === (tab === 'plan' ? 'today' : tab)) || TABS[0]
  return <div className={'app' + (T.id === 'calendar' ? ' cal-dark' + (isDarkLook(look) ? '' : ' cal-light') : '')}>
    <nav className="side"><div className="brand"><span className="logo">K</span>Kyle</div>
      {TABS.map(t => <button key={t.id} className={'nav' + (t.id === T.id ? ' on' : '')} onClick={() => go(t.id)}>{t.icon}{t.label}</button>)}<div className="side-foot"><LookToggle /></div></nav>
    <main className="main page-in" key={T.id}>{error && <div className="chip warn" style={{ marginBottom: 12 }}>{error}</div>}{loading ? <div className="sub">Loading…</div> : <Boundary key={T.id}><T.C /></Boundary>}</main>
    <nav className="tabbar">{TABS.map(t => <button key={t.id} className={'nav' + (t.id === T.id ? ' on' : '')} onClick={() => go(t.id)}>{t.icon}{t.label}</button>)}</nav>
  </div>
}

function Auth() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in'); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg('')
    const r = mode === 'in' ? await supabase.auth.signInWithPassword({ email, password: pw })
      : await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } })
    setBusy(false)
    if (r.error) setMsg(r.error.message)
    else if (mode === 'up' && !r.data.session) setMsg('Account created. Check your email to confirm, then sign in here.')
  }
  return <div className="auth"><div className="brand" style={{ padding: 0, marginBottom: 6 }}><span className="logo">K</span>Kyle</div>
    <p className="sub" style={{ marginTop: 0 }}>Training, uni and habits in one place.</p>
    <form className="card form" onSubmit={submit}>
      <label className="f">Email<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
      <label className="f">Password<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} value={pw} onChange={e => setPw(e.target.value)} required /></label>
      <button className="btn primary" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>
      {msg && <div className="small sub">{msg}</div>}
      <button type="button" className="btn ghost sm" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'First time? Create your account' : 'Have an account? Sign in'}</button>
    </form></div>
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <div className="sub" style={{ padding: 32 }}>Loading…</div>
  if (!session) return <Auth />
  return <Boundary><StoreProvider key={session.user.id}><Shell /></StoreProvider></Boundary>
}
