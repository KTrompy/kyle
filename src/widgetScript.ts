// The Scriptable (iOS) script for Kyle's home-screen widget. The app fills in the URL with the user's token.
export const widgetScript = (url: string) => `// Kyle widget for Scriptable. Small, medium or large.
const URL_ = "${url}"
const APP = "https://kyle.kyletrompeter0.workers.dev/#today"
const BG = new Color("#1c1c1e"), INK = new Color("#f2f2f7"), SUB = new Color("#8e8e93"), RED = new Color("#ff453a")

let d
try { const r = new Request(URL_); r.timeoutInterval = 15; d = await r.loadJSON() } catch (e) { d = { error: "offline" } }
const fam = config.widgetFamily || "medium"
const w = new ListWidget()
w.backgroundColor = BG; w.url = APP
w.setPadding(12, 14, 12, 14)
w.refreshAfterDate = new Date(Date.now() + 15 * 60000)

function line(stack, text, size, color, weight) {
  const t = stack.addText(text); t.font = weight === "b" ? Font.semiboldSystemFont(size) : weight === "h" ? Font.boldSystemFont(size) : Font.systemFont(size)
  t.textColor = color || INK; t.lineLimit = 1; return t
}
function dot(stack, hex, size) { const s = stack.addStack(); s.size = new Size(size || 4, (size || 4) * 3.5); s.backgroundColor = new Color(hex); s.cornerRadius = 2; return s }
function row(stack, r, size) {
  const h = stack.addStack(); h.centerAlignContent(); h.spacing = 6
  dot(h, r.color)
  const v = h.addStack(); v.layoutVertically()
  line(v, (r.done ? "✓ " : "") + r.title, size, r.done ? SUB : INK, "b")
  const sub = [r.time ? r.time + (r.end ? "–" + r.end : "") : "All day", r.sub].filter(Boolean).join(" · ")
  line(v, sub, size - 2, SUB)
}
function trainingRows(stack, list, size) {
  if (!list.length) { line(stack, "Rest day", size, SUB); return }
  for (const s of list) {
    const h = stack.addStack(); h.centerAlignContent(); h.spacing = 6
    dot(h, s.color)
    line(h, (s.done ? "✓ " : "") + s.title + (s.time ? " · " + s.time : ""), size, s.done ? SUB : INK, "b")
    h.addSpacer()
    line(h, s.minutes ? s.minutes + "m" : "", size - 2, SUB)
  }
}
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const dayName = k => { const [y, m, dd] = k.split("-").map(Number); return DOW[new Date(y, m - 1, dd).getDay()] }

if (d.error) {
  line(w, "Kyle", 13, RED, "h"); w.addSpacer(4)
  line(w, d.error === "offline" ? "Can't reach Kyle right now." : "Widget link not valid. Set it up again in Kyle → Settings.", 12, SUB).lineLimit = 3
} else {
  const items = d.upcoming.filter(r => r.kind !== "training").concat(d.today.allDay)
  const head = w.addStack(); head.centerAlignContent()
  const [y, m, dd] = d.today.date.split("-").map(Number)
  line(head, fam === "small" ? DOW[new Date(y, m - 1, dd).getDay()] + " " + dd : "Today · " + DOW[new Date(y, m - 1, dd).getDay()] + " " + dd, 13, RED, "h")
  head.addSpacer()
  if (fam !== "small" && d.race && d.race.days >= 0) line(head, d.race.days + " days to race", 11, SUB)
  w.addSpacer(6)

  if (fam === "small") {
    if (d.next) row(w, d.next, 13); else if (d.today.allDay[0]) row(w, d.today.allDay[0], 13); else line(w, "Nothing else today", 12, SUB)
    w.addSpacer()
    line(w, "TRAINING", 9, SUB, "b"); w.addSpacer(3)
    trainingRows(w, d.today.training.slice(0, 2), 11)
  } else {
    const body = w.addStack(); body.spacing = 12; body.topAlignContent()
    const left = body.addStack(); left.layoutVertically(); left.spacing = 5
    const n = fam === "large" ? 6 : 3
    if (!items.length) line(left, "Nothing else on today", 12, SUB)
    for (const r of items.slice(0, n)) row(left, r, 12)
    if (items.length > n) line(left, "+" + (items.length - n) + " more", 10, SUB)
    left.addSpacer()
    body.addSpacer()
    const right = body.addStack(); right.layoutVertically(); right.spacing = 4; right.size = new Size(fam === "large" ? 0 : 128, 0)
    line(right, "TRAINING", 9, SUB, "b")
    trainingRows(right, d.today.training, 11)
    if (fam === "large") {
      w.addSpacer(10)
      line(w, "TOMORROW", 9, SUB, "b"); w.addSpacer(4)
      const t = d.tomorrow, list = t.rows.concat(t.allDay)
      const tw = w.addStack(); tw.layoutVertically(); tw.spacing = 4
      for (const r of list.slice(0, 3)) row(tw, r, 11)
      trainingRows(tw, t.training, 11)
      if (d.soon.length) {
        w.addSpacer(10); line(w, "DUE SOON", 9, SUB, "b"); w.addSpacer(4)
        for (const s of d.soon.slice(0, 4)) { const h = w.addStack(); h.spacing = 6; h.centerAlignContent(); dot(h, s.color); line(h, s.title, 11, INK, "b"); h.addSpacer(); line(h, dayName(s.date), 10, SUB) }
      }
    }
  }
  w.addSpacer()
}
if (config.runsInWidget) Script.setWidget(w); else await w["present" + (fam === "small" ? "Small" : fam === "large" ? "Large" : "Medium")]()
Script.complete()
`
