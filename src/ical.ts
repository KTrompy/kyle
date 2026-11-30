import ICAL from 'ical.js'
import { supabase } from './supabase'
import type { Calendar } from './store'

export type CalEvent = { id: string; title: string; start: Date; end: Date; allDay: boolean; location?: string; cal: string; color: string }

const cache = new Map<string, { at: number; text: string }>()
export async function fetchIcs(url: string): Promise<string> {
  const c = cache.get(url); if (c && Date.now() - c.at < 5 * 60000) return c.text
  const u = url.replace(/^webcal:\/\//i, 'https://')
  const { data, error } = await supabase.functions.invoke('ical', { body: { url: u } })
  if (error) throw new Error(error.message)
  const text = typeof data === 'string' ? data : data?.text
  if (!text || !text.includes('BEGIN:VCALENDAR')) throw new Error('That link did not return a calendar (.ics) file')
  cache.set(url, { at: Date.now(), text }); return text
}

export function parseIcs(text: string, cal: Calendar, from: Date, to: Date): CalEvent[] {
  const out: CalEvent[] = []
  const comp = new ICAL.Component(ICAL.parse(text))
  const tzs = comp.getAllSubcomponents('vtimezone')
  tzs.forEach((tz: any) => { try { ICAL.TimezoneService.register(tz) } catch { } })
  for (const ve of comp.getAllSubcomponents('vevent')) {
    const ev = new ICAL.Event(ve)
    if (ev.isRecurrenceException && ev.isRecurrenceException()) continue
    const push = (s: any, e: any, id: string) => {
      const start = s.toJSDate(), end = e ? e.toJSDate() : start
      if (end < from || start > to) return
      out.push({ id, title: ev.summary || '(no title)', start, end, allDay: s.isDate, location: ev.location || undefined, cal: cal.name, color: cal.color })
    }
    if (ev.isRecurring()) {
      const it = ev.iterator(); let next; let n = 0
      while ((next = it.next()) && n++ < 2000) {
        const jd = next.toJSDate(); if (jd > to) break
        const occ = ev.getOccurrenceDetails(next)
        if (occ.endDate.toJSDate() < from) continue
        push(occ.startDate, occ.endDate, ev.uid + next.toString())
      }
    } else push(ev.startDate, ev.endDate, ev.uid || Math.random().toString())
  }
  return out
}
