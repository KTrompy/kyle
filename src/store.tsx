import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react'
import { supabase } from './supabase'
import { prefersDark, setHaptics } from './feel'

export type Item<T = any> = { id: string; kind: string; data: T; created_at: string; updated_at: string }
type Ctx = {
  items: Item[]; loading: boolean
  of: <T = any>(kind: string) => Item<T>[]
  add: (kind: string, data: any) => Promise<Item | null>
  update: (id: string, patch: any) => Promise<void>
  remove: (id: string) => Promise<void>
  reload: () => Promise<void>; syncGoogle: () => Promise<any>
  settings: Settings; saveSettings: (p: Partial<Settings>) => Promise<void>
  error: string | null
  look: Theme
}
export type Theme = 'night' | 'day' | 'midnight' | 'clean' | 'sunrise'
export type Calendar = { name: string; url: string; color: string; type: 'google' | 'uni' | 'other' }
export type Settings = {
  raceName: string; raceDate: string; planStart: string; weeklyHours: number; restDay: number
  calendars: Calendar[]; habits: string[]; level: 'new' | 'some' | 'experienced'; theme: Theme; look: Theme; calHidden: string[]
  // per-session edits to the generated plan, keyed by session key; hiddenEvents: synced event ids hidden locally
  moves?: Record<string, SessionEdit>; hiddenEvents?: string[]; hiddenCals?: string[]
  autoLook?: boolean; haptics?: boolean; studyHours?: number
  reminders?: Reminders; gcalOn?: boolean
}
export type Reminders = { on?: boolean; training?: string; trainingNudge?: string; read?: string; plan?: string; classes?: boolean; deadlines?: boolean; review?: boolean }
export const REMINDER_DEFAULTS: Required<Reminders> = { on: true, training: '06:30', trainingNudge: '19:30', read: '21:00', plan: '20:30', classes: true, deadlines: true, review: true }
export type SessionEdit = { date?: string; skip?: boolean; title?: string; minutes?: number; detail?: string; time?: string }
export const DEFAULT_SETTINGS: Settings = {
  raceName: 'IRONMAN 70.3 Durban', raceDate: '2027-06-13', planStart: '2026-11-30', weeklyHours: 8, restDay: 1,
  calendars: [], habits: ['Training', 'Read', 'Plan tomorrow'], level: 'some', theme: 'sunrise', look: 'night', calHidden: []
}
const C = createContext<Ctx>(null as any)
export const useStore = () => useContext(C)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<Item[]>([]); ref.current = items

  const load = useCallback(async () => {
    const all: Item[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('items').select('*').order('created_at').range(from, from + 999)
      if (error) { setError(error.message); break }
      all.push(...(data as Item[])); if (!data || data.length < 1000) break
    }
    setItems(all); setLoading(false)
  }, [])
  useEffect(() => {
    load()
    const f = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [load])

  // Google Calendar two-way sync: own events are marked dirty on every change; the gcal function pushes them and pulls Google's
  const gcalOn = useRef(false)
  const syncing = useRef<Promise<any> | null>(null), lastSync = useRef(0), timer = useRef<any>(0)
  const syncGoogle = useCallback(async () => {
    if (!gcalOn.current) return null
    if (syncing.current) return syncing.current
    syncing.current = (async () => {
      try {
        const { data, error } = await supabase.functions.invoke('gcal', { body: { action: 'sync' } })
        lastSync.current = Date.now()
        if (error) throw error
        if (data && (data.pushed || data.pulled || data.removed)) await load()
        return data
      } finally { syncing.current = null }
    })()
    return syncing.current
  }, [load])
  const soon = useCallback(() => { if (!gcalOn.current) return; clearTimeout(timer.current); timer.current = setTimeout(() => syncGoogle().catch(() => {}), 1500) }, [syncGoogle])
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible' && Date.now() - lastSync.current > 60000) syncGoogle().catch(() => {}) }
    const iv = setInterval(tick, 5 * 60000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', tick) }
  }, [syncGoogle])

  const add = useCallback(async (kind: string, data: any) => {
    if (kind === 'event') { const { gid: _g, from: _f, ...rest } = data || {}; data = { ...rest, dirty: true } }
    const { data: row, error } = await supabase.from('items').insert({ kind, data }).select().single()
    if (error) { setError(error.message); return null }
    setItems(s => [...s, row as Item]); if (kind === 'event') soon(); return row as Item
  }, [soon])
  const update = useCallback(async (id: string, patch: any) => {
    const cur = ref.current.find(i => i.id === id); if (!cur) return
    const data = { ...cur.data, ...patch, ...(cur.kind === 'event' ? { dirty: true } : {}) }
    ref.current = ref.current.map(i => i.id === id ? { ...i, data } : i)
    setItems(ref.current)
    const { error } = await supabase.from('items').update({ data }).eq('id', id)
    if (error) setError(error.message)
    if (cur.kind === 'event') soon()
  }, [soon])
  const remove = useCallback(async (id: string) => {
    const cur = ref.current.find(i => i.id === id)
    if (cur?.kind === 'event' && cur.data.gid && gcalOn.current) supabase.functions.invoke('gcal', { body: { action: 'delete', gid: cur.data.gid } }).catch(() => {})
    setItems(s => s.filter(i => i.id !== id))
    const { error } = await supabase.from('items').delete().eq('id', id)
    if (error) setError(error.message)
  }, [])
  const of = useCallback(<T,>(kind: string) => items.filter(i => i.kind === kind) as Item<T>[], [items])

  const settingsItem = items.find(i => i.kind === 'settings')
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settingsItem?.data || {}) }), [settingsItem])
  useEffect(() => { const was = gcalOn.current; gcalOn.current = !!settings.gcalOn; if (!was && gcalOn.current && Date.now() - lastSync.current > 60000) syncGoogle().catch(() => {}) }, [settings.gcalOn, syncGoogle])
  const saveSettings = useCallback(async (p: Partial<Settings>) => {
    if (settingsItem) await update(settingsItem.id, p)
    else await add('settings', { ...DEFAULT_SETTINGS, ...p })
  }, [settingsItem, update, add])

  const [sysDark, setSysDark] = useState(prefersDark())
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => setSysDark(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const look: Theme = settings.autoLook ? (sysDark ? 'night' : 'day') : settings.look
  useEffect(() => { setHaptics(settings.haptics !== false) }, [settings.haptics])
  useEffect(() => { document.documentElement.dataset.theme = look; try { localStorage.setItem('look2', look) } catch { } const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()) }, [look])
  return <C.Provider value={{ items, loading, of, add, update, remove, reload: load, syncGoogle, settings, saveSettings, error, look }}>{children}</C.Provider>
}
