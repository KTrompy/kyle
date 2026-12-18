// Copied from src/dates.ts for the edge function.
export const DAY = 86400000
export const pad = (n: number) => String(n).padStart(2, '0')
export const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const startOfWeek = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); const wd = (x.getDay() + 6) % 7; return addDays(x, -wd) }
export const daysBetween = (a: Date, b: Date) => Math.round((startDay(b).getTime() - startDay(a).getTime()) / DAY)
export const startDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDay = (d: Date) => `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
export const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const fmtMin = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}` : `${m} min`
export const relDay = (k: string) => {
  const n = daysBetween(today(), parseKey(k))
  if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday'
  if (n < 0) return `${-n}d overdue`; if (n < 7) return DOW[parseKey(k).getDay()]
  return fmtDay(parseKey(k))
}
