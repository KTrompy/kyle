import { useState } from 'react'
import { useStore, Calendar } from '../store'
import { supabase } from '../supabase'
import { DOW } from '../dates'
import { fetchIcs } from '../ical'
import { haptic } from '../feel'
import { Reminders } from './Reminders'
import { WidgetSetup } from './WidgetSetup'
import { GoogleSync } from './GoogleSync'

const CAL_COLORS = { google: '#3d7ea6', uni: '#6a5c9c', other: '#8a6a4f' }

export default function Settings() {
  const { settings, saveSettings, add, look } = useStore()
  const [cal, setCal] = useState<{ name: string; url: string; type: Calendar['type'] }>({ name: '', url: '', type: 'google' })
  const [msg, setMsg] = useState('')
  const [habit, setHabit] = useState('')
  const addCal = async () => {
    if (!cal.url.trim()) return; setMsg('Checking link…')
    try { await fetchIcs(cal.url.trim()) } catch (e: any) { setMsg(e.message); return }
    await saveSettings({ calendars: [...settings.calendars, { name: cal.name || (cal.type === 'uni' ? 'Uni' : 'Calendar'), url: cal.url.trim(), type: cal.type, color: CAL_COLORS[cal.type] }] })
    setCal({ name: '', url: '', type: 'google' }); setMsg('Calendar added.')
  }
  const uploadIcs = async (f: File, type: Calendar['type']) => {
    const text = await f.text(); if (!text.includes('BEGIN:VCALENDAR')) { setMsg('That file is not an .ics calendar'); return }
    const it = await add('icsfile', { name: f.name, text }); if (!it) return
    await saveSettings({ calendars: [...settings.calendars, { name: f.name.replace(/\.ics$/i, ''), url: 'file:' + it.id, type, color: CAL_COLORS[type] }] }); setMsg('Calendar file imported.')
  }
  return <div>
    <div className="head"><h1>Settings</h1></div>
    <div className="grid">
      <div className="card"><h2>Look</h2><div className="theme-pick" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(92px,1fr))" }}>{([['night', 'Night', ['#1e1e1f', '#2c2c2e', '#ff453a']], ['day', 'Day', ['#f5f5f7', '#ffffff', '#ff3b30']], ['midnight', 'Midnight', ['#0a0b0f', '#14161c', '#c8f560']], ['clean', 'Clean', ['#f4f5f8', '#ffffff', '#2f5bff']], ['sunrise', 'Sunrise', ['#fbf6f0', '#ffffff', '#ff5a1f']]] as const).map(([id, name, sw]) =>
        <button key={id} className={look === id && !settings.autoLook ? 'on' : ''} onClick={() => { haptic(); saveSettings({ look: id, autoLook: false }) }}><div className="sw">{sw.map(c => <span key={c} style={{ background: c }} />)}</div>{name}</button>)}</div>
        <div className="list" style={{ marginTop: 10 }}>
          <div className="li"><div className="t">Match my phone<div className="tiny sub">Night when your phone is in dark mode, Day when it’s light.</div></div><button className={'sw' + (settings.autoLook ? ' on' : '')} onClick={() => { haptic(); saveSettings({ autoLook: !settings.autoLook }) }} aria-label="Match my phone"><i /></button></div>
          <div className="li"><div className="t">Haptics<div className="tiny sub">A small tap when you tick a habit, log a session or move an event. iPhone needs iOS 18 or later.</div></div><button className={'sw' + (settings.haptics !== false ? ' on' : '')} onClick={() => { const on = settings.haptics === false; saveSettings({ haptics: on }); if (on) setTimeout(() => haptic('medium'), 50) }} aria-label="Haptics"><i /></button></div>
        </div></div>
      <Reminders />
      <WidgetSetup />
      <div className="card"><h2>Race & training</h2><div className="form">
        <label className="f">Race<input value={settings.raceName} onChange={e => saveSettings({ raceName: e.target.value })} /></label>
        <div className="two"><label className="f">Race date<input type="date" value={settings.raceDate} onChange={e => e.target.value && saveSettings({ raceDate: e.target.value })} /></label>
          <label className="f">Plan start<input type="date" value={settings.planStart} onChange={e => e.target.value && saveSettings({ planStart: e.target.value })} /></label></div>
        <div className="two"><label className="f">Typical hours / week<input type="number" min={4} max={14} value={settings.weeklyHours} onChange={e => saveSettings({ weeklyHours: Number(e.target.value) || 8 })} /></label>
          <label className="f">Rest day<select value={settings.restDay} onChange={e => saveSettings({ restDay: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 0].map(d => <option key={d} value={d}>{DOW[d]}</option>)}</select></label></div>
        <p className="tiny sub" style={{ margin: 0 }}>Hours scale every session. Base weeks sit around your number, peak weeks go about 30% above it.</p>
      </div></div>
      <GoogleSync />
      <div className="card"><h2>Calendar links</h2>
        <div className="list">{settings.calendars.map((c, i) => <div className="li" key={i}><span className="dot" style={{ background: c.color }} /><div className="t">{c.name}<div className="tiny sub">{c.type === 'google' ? 'Google Calendar' : c.type === 'uni' ? 'Uni timetable' : 'Calendar'}{c.url.startsWith('file:') ? ' · imported file' : ''}</div></div>
          <button className="btn ghost sm" onClick={() => saveSettings({ calendars: settings.calendars.filter((_, j) => j !== i) })}>Remove</button></div>)}
          {!settings.calendars.length && <div className="empty">None yet.</div>}</div>
        <div className="form" style={{ marginTop: 12 }}>
          <div className="two"><label className="f">Type<select value={cal.type} onChange={e => setCal({ ...cal, type: e.target.value as any })}><option value="google">Google Calendar</option><option value="uni">Uni timetable</option><option value="other">Other</option></select></label>
            <label className="f">Name<input value={cal.name} onChange={e => setCal({ ...cal, name: e.target.value })} placeholder="optional" /></label></div>
          <label className="f">iCal link (.ics)<input value={cal.url} onChange={e => setCal({ ...cal, url: e.target.value })} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" /></label>
          <div className="row between wrap"><label className="btn sm" style={{ cursor: 'pointer' }}>Import .ics file<input type="file" accept=".ics,text/calendar" hidden onChange={e => e.target.files?.[0] && uploadIcs(e.target.files[0], cal.type)} /></label><button className="btn primary" onClick={addCal}>Add link</button></div>
          {msg && <div className="tiny sub">{msg}</div>}
          <details><summary>How to get your Google Calendar link</summary><p className="small sub">On a laptop: Google Calendar → Settings (gear) → click your calendar on the left → “Integrate calendar” → copy <b>Secret address in iCal format</b>. Paste it above. It stays private to your account here.</p></details>
        </div></div>
      <div className="card"><h2>Habits</h2>
        <div className="list">{settings.habits.map(h => <div className="li" key={h}><div className="t">{h}{h === 'Training' && <div className="tiny sub">Ticks itself when you log a session. Rest days don’t break the streak.</div>}</div>
          {h !== 'Training' && <button className="btn ghost sm" onClick={() => saveSettings({ habits: settings.habits.filter(x => x !== h) })}>Remove</button>}</div>)}</div>
        <form className="row" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); if (habit.trim() && !settings.habits.includes(habit.trim())) saveSettings({ habits: [...settings.habits, habit.trim()] }); setHabit('') }}>
          <input className="grow" value={habit} onChange={e => setHabit(e.target.value)} placeholder="New habit…" /><button className="btn">Add</button></form></div>
      <div className="card"><h2>Account</h2><p className="small sub" style={{ marginTop: 0 }}>Install on your phone: open this site in Safari/Chrome → Share / menu → “Add to Home Screen”.</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button></div>
    </div>
  </div>
}
