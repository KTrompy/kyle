import { supabase } from './supabase'

export const VAPID = 'BAA81-wNPg3AU67jYOyKx2Xx6rEn426rB371UoYHVnSB-Phlv-1G1Af7akcWFqtfELxnDZJsE9ZIUVRAisJmKy0'
const b64 = (s: string) => { const p = '='.repeat((4 - s.length % 4) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)) }
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export async function pushState(): Promise<'unsupported' | 'install' | 'denied' | 'off' | 'on'> {
  if (isIOS() && !standalone()) return 'install'
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}

export async function enablePush() {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Notifications were not allowed. You can turn them on in your phone’s Settings → Notifications → Kyle.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) })
  const j = sub.toJSON()
  const { error } = await supabase.from('push_subs').upsert({ endpoint: j.endpoint, sub: j }, { onConflict: 'endpoint' })
  if (error) throw new Error(error.message)
}
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (sub) { await supabase.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe() }
}
export async function testPush() {
  const { data, error } = await supabase.functions.invoke('remind', { body: { action: 'test' } })
  if (error) throw new Error(error.message)
  return data?.sent as number
}
export async function askClaudeReview() {
  const { data, error } = await supabase.functions.invoke('remind', { body: { action: 'review' } })
  if (error) { let m = error.message; try { const b = await (error as any).context?.json(); if (b?.error) m = b.error } catch { } throw new Error(m) }
  return data as { week: string; text: string }
}
