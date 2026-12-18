import { useEffect, useState } from 'react'
import { supabase, SUPABASE_URL } from '../supabase'
import { widgetScript } from '../widgetScript'
import { haptic } from '../feel'

const FN = `${SUPABASE_URL}/functions/v1/widget?t=`
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')

export function WidgetSetup() {
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const [msg, setMsg] = useState(''); const [open, setOpen] = useState(false)
  useEffect(() => { supabase.from('widget_tokens').select('token').order('created_at', { ascending: false }).limit(1).then(({ data }) => setToken(data?.[0]?.token || null), () => setToken(null)) }, [])
  const make = async () => {
    setMsg('')
    const { data: u } = await supabase.auth.getUser()
    await supabase.from('widget_tokens').delete().eq('user_id', u.user?.id || '')
    const t = newToken()
    const { error } = await supabase.from('widget_tokens').insert({ token: t, user_id: u.user?.id })
    if (error) { setMsg(error.message); return }
    setToken(t); setOpen(true); haptic('success')
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(widgetScript(FN + token)); setMsg('Copied. Now paste it into Scriptable (step 3).'); haptic('success') }
    catch { setMsg('Couldn’t copy automatically. Press and hold the box below, Select All, then Copy.') }
  }
  return <div className="card"><h2>Home screen widget</h2>
    <p className="small sub" style={{ marginTop: 0 }}>An iPhone widget showing what’s on today, what’s next and today’s training. It uses the free Scriptable app and refreshes about every 15 minutes.</p>
    {token === undefined ? null : !token
      ? <button className="btn primary sm" onClick={make}>Set up widget</button>
      : <>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn primary sm" onClick={copy}>Copy widget script</button>
          <button className="btn ghost sm" onClick={() => setOpen(!open)}>{open ? 'Hide steps' : 'Show steps'}</button>
          <button className="btn ghost sm" onClick={() => { if (confirm('Make a new link? Your current widget stops working until you paste the new script.')) make() }}>New link</button>
        </div>
        {msg && <div className="tiny sub" style={{ marginTop: 8 }}>{msg}</div>}
        {open && <ol className="small widget-steps">
          <li>Install <b>Scriptable</b> from the App Store (free).</li>
          <li>On your iPhone, tap <b>Copy widget script</b> above.</li>
          <li>Open Scriptable, tap <b>+</b>, paste, and rename it <b>Kyle</b> (tap the title at the top). Tap ▶ to preview, then Done.</li>
          <li>On your home screen, press and hold an empty spot, tap <b>Edit → Add Widget</b>, pick <b>Scriptable</b>, choose small, medium or large, and add it.</li>
          <li>Press and hold the new widget, tap <b>Edit Widget</b>, and set Script to <b>Kyle</b>.</li>
        </ol>}
        {open && <textarea readOnly className="widget-code" value={widgetScript(FN + token)} onFocus={e => e.currentTarget.select()} />}
        <p className="tiny sub" style={{ marginBottom: 0 }}>The link only shows this summary, nothing can be changed through it. Tap “New link” if you ever share it by mistake.</p>
      </>}
  </div>
}
