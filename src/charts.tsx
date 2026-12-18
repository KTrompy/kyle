import { ReactNode, useRef, useState } from 'react'

// Small hand-rolled SVG charts: thin marks, rounded data-ends, recessive grid, hover tooltips.
type Tip = { x: number; y: number; body: ReactNode } | null
function useTip() {
  const [tip, setTip] = useState<Tip>(null)
  const ref = useRef<HTMLDivElement>(null)
  const show = (ev: React.PointerEvent, body: ReactNode) => { const r = ref.current!.getBoundingClientRect(); setTip({ x: ev.clientX - r.left, y: ev.clientY - r.top, body }) }
  const el = tip && <div className="ch-tip" style={{ left: tip.x, top: tip.y }}>{tip.body}</div>
  return { ref, show, hide: () => setTip(null), el }
}
const nice = (m: number) => { if (m <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(m))); const n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p }

// d = rounded-top bar path anchored on the baseline
const bar = (x: number, y: number, w: number, h: number, r = 4) => { if (h <= 0) return ''; const rr = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z` }

export type BarDatum = { label: string; value: number; tip: ReactNode; faded?: boolean }
export function Bars({ data, color, height = 120, fmt = (v: number) => String(v) }: { data: BarDatum[]; color: string; height?: number; fmt?: (v: number) => string }) {
  const t = useTip()
  const W = 300, H = height, L = 28, B = 18, max = nice(Math.max(...data.map(d => d.value), 0))
  const bw = (W - L) / data.length, gap = Math.max(2, bw * .28)
  return <div className="ch" ref={t.ref} onPointerLeave={t.hide}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
      {[0, .5, 1].map(f => <g key={f}><line x1={L} x2={W} y1={(H - B) * (1 - f)} y2={(H - B) * (1 - f)} className="ch-grid" /><text x={L - 5} y={(H - B) * (1 - f) + 3} className="ch-ax" textAnchor="end">{fmt(max * f)}</text></g>)}
      {data.map((d, i) => { const h = d.value / max * (H - B - 2), x = L + i * bw + gap / 2; return <g key={i}>
        <path d={bar(x, H - B - h, bw - gap, h)} fill={color} opacity={d.faded ? .4 : 1} />
        <rect x={L + i * bw} y={0} width={bw} height={H} fill="transparent" onPointerMove={ev => t.show(ev, d.tip)} onPointerDown={ev => t.show(ev, d.tip)} />
        {(i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && <text x={x + (bw - gap) / 2} y={H - 4} className="ch-ax" textAnchor="middle">{d.label}</text>}
      </g> })}
    </svg>{t.el}</div>
}

export type Pt = { x: number; y: number; label: string; tip: ReactNode }
export function LineChart({ pts, color, height = 140, fmt = (v: number) => String(v) }: { pts: Pt[]; color: string; height?: number; fmt?: (v: number) => string }) {
  const t = useTip()
  const W = 300, H = height, L = 30, B = 18, R = 8, T = 8
  const lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y))
  const pad = (hi - lo) * .15 || Math.max(1, hi * .1), y0 = Math.max(0, lo - pad), y1 = hi + pad
  const x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)) || x0 + 1
  const X = (x: number) => L + (x1 === x0 ? (W - L - R) / 2 : (x - x0) / (x1 - x0) * (W - L - R)), Y = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - B - T)
  const [hov, setHov] = useState<number | null>(null)
  const near = (ev: React.PointerEvent<SVGRectElement>) => { const r = (ev.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect(); const sx = (ev.clientX - r.left) / r.width * W; let bi = 0; pts.forEach((p, i) => { if (Math.abs(X(p.x) - sx) < Math.abs(X(pts[bi].x) - sx)) bi = i }); setHov(bi); t.show(ev, pts[bi].tip) }
  return <div className="ch" ref={t.ref} onPointerLeave={() => { t.hide(); setHov(null) }}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
      {[0, .5, 1].map(f => { const v = y0 + (y1 - y0) * f; return <g key={f}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="ch-grid" /><text x={L - 5} y={Y(v) + 3} className="ch-ax" textAnchor="end">{fmt(v)}</text></g> })}
      {hov !== null && <line x1={X(pts[hov].x)} x2={X(pts[hov].x)} y1={T} y2={H - B} className="ch-cross" />}
      <polyline points={pts.map(p => `${X(p.x)},${Y(p.y)}`).join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={hov === i ? 5 : 4} fill={color} className="ch-dot" />)}
      {[pts[0], pts[pts.length - 1]].filter((p, i, a) => i === 0 || p !== a[0]).map((p, i) => <text key={i} x={X(p.x)} y={H - 4} className="ch-ax" textAnchor={i ? 'end' : 'start'}>{p.label}</text>)}
      <rect x={0} y={0} width={W} height={H} fill="transparent" onPointerMove={near} onPointerDown={near} />
    </svg>{t.el}</div>
}

export type StackDatum = { label: string; parts: number[]; tip: ReactNode; mark?: boolean; current?: boolean; faded?: boolean }
export function StackBars({ data, colors, names, height = 150, fmt = (v: number) => String(v) }: { data: StackDatum[]; colors: string[]; names: string[]; height?: number; fmt?: (v: number) => string }) {
  const t = useTip()
  const W = 600, H = height, L = 34, B = 18, max = nice(Math.max(...data.map(d => d.parts.reduce((a, b) => a + b, 0)), 0))
  const bw = (W - L) / data.length, gap = Math.max(2, bw * .22), sc = (H - B - 2) / max
  return <div className="ch" ref={t.ref} onPointerLeave={t.hide}>
    <div className="ch-legend">{names.map((n, i) => <span key={n}><i style={{ background: colors[i] }} />{n}</span>)}</div>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
      {[0, .5, 1].map(f => <g key={f}><line x1={L} x2={W} y1={(H - B) * (1 - f)} y2={(H - B) * (1 - f)} className="ch-grid" /><text x={L - 5} y={(H - B) * (1 - f) + 3} className="ch-ax" textAnchor="end">{fmt(max * f)}</text></g>)}
      {data.map((d, i) => { let y = H - B; const x = L + i * bw + gap / 2, w = bw - gap, top = d.parts.reduce((a, b, j) => b > 0 ? j : a, -1)
        return <g key={i} opacity={d.faded ? .45 : 1}>
          {d.parts.map((v, j) => { const h = v * sc; if (h <= 0) return null; y -= h; const seg = j === top ? bar(x, y, w, Math.max(0, h - (j ? 0 : 0))) : `M${x},${y + 1}h${w}v${Math.max(0, h - 2)}h${-w}Z`; return <path key={j} d={seg} fill={colors[j]} /> })}
          {d.current && <path d={`M${x + w / 2 - 4},${H - B + 4}h8l-4,-5z`} className="ch-now" />}
          <rect x={L + i * bw} y={0} width={bw} height={H} fill="transparent" onPointerMove={ev => t.show(ev, d.tip)} onPointerDown={ev => t.show(ev, d.tip)} />
          {d.mark && <text x={x + w / 2} y={H - 4} className="ch-ax" textAnchor="middle">{d.label}</text>}
        </g> })}
    </svg>{t.el}</div>
}

export function Meter({ label, value, sub }: { label: string; value: number; sub: string }) {
  const v = Math.max(0, Math.min(1, value))
  return <div className="rd"><div className="row between small"><span>{label}</span><b>{Math.round(v * 100)}%</b></div>
    <div className="meter" style={{ marginTop: 5 }}><div style={{ width: `${v * 100}%`, background: 'var(--accent)' }} /></div><div className="tiny sub" style={{ marginTop: 3 }}>{sub}</div></div>
}
