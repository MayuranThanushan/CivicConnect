import { useState, type PointerEvent } from "react";
import type { Category } from "./api.ts";
import { project, SHAPES, VIEW } from "./island.ts";

export type Week = { week: string; received: number; fixed: number };
type Names = { received: string; fixed: string; week: string; chart: string; table: string };

/** Two lines over twelve weeks. Point at it for exact numbers, or open the table. */
export function Trend({ weeks, names, day }: { weeks: Week[]; names: Names; day: (iso: string) => string }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 640, H = 220, L = 34, B = 26, T = 10, R = 12;
  const top = nice(Math.max(4, ...weeks.flatMap((w) => [w.received, w.fixed])));
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, weeks.length - 1), y = (n: number) => T + (1 - n / top) * (H - T - B);
  const line = (k: "received" | "fixed") => weeks.map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(w[k]).toFixed(1)}`).join("");
  const move = (e: PointerEvent<SVGSVGElement>) => { const box = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - box.left) / box.width) * W; setAt(Math.min(weeks.length - 1, Math.max(0, Math.round(((px - L) / (W - L - R)) * (weeks.length - 1))))); };
  const now = at === null ? null : weeks[at]!, last = weeks.length - 1;
  return <>
    <div className="legend"><span ref={(e) => { e?.style.setProperty("--c", "var(--s1)"); }}>{names.received}</span><span ref={(e) => { e?.style.setProperty("--c", "var(--s2)"); }}>{names.fixed}</span></div>
    <div className="trend"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={names.chart} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
      {[0, 0.5, 1].map((f) => <g key={f}><line className="grid" x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} /><text x={L - 8} y={y(top * f) + 4} textAnchor="end">{top * f}</text></g>)}
      {weeks.map((w, i) => (last - i) % 3 === 0 && <text key={w.week} x={x(i)} y={H - 6} textAnchor={i === last ? "end" : "middle"}>{day(w.week)}</text>)}
      <path className="a1" d={`${line("received")}L${x(last)} ${y(0)}L${x(0)} ${y(0)}z`} />
      {now && <line className="cross" x1={x(at!)} x2={x(at!)} y1={T} y2={y(0)} />}
      <path className="line l1" d={line("received")} /><path className="line l2" d={line("fixed")} />
      {[at ?? last].map((i) => <g key={i}><circle className="d1" cx={x(i)} cy={y(weeks[i]!.received)} r="5" /><circle className="d2" cx={x(i)} cy={y(weeks[i]!.fixed)} r="5" /></g>)}
    </svg>{now && <div className="tip" style={{ left: `${Math.min(86, Math.max(14, (x(at!) / W) * 100))}%`, top: `${(y(Math.max(now.received, now.fixed)) / H) * 100}%` }}>{names.week} {day(now.week)}<br /><b>{now.received}</b> {names.received.toLowerCase()} · <b>{now.fixed}</b> {names.fixed.toLowerCase()}</div>}</div>
    <details className="small after"><summary>{names.table}</summary><div className="scroll"><table><thead><tr><th scope="col">{names.week}</th><th scope="col">{names.received}</th><th scope="col">{names.fixed}</th></tr></thead><tbody>{weeks.map((w) => <tr key={w.week}><th scope="row">{day(w.week)}</th><td>{w.received}</td><td>{w.fixed}</td></tr>)}</tbody></table></div></details>
  </>;
}
/** A round number that splits in two, for the top of the scale. */
const nice = (n: number) => { const step = 10 ** Math.floor(Math.log10(n)); return [2, 4, 6, 10, 20].map((k) => k * step).find((k) => k >= n) ?? n; };

/** Length shows the amount, and the number is always written beside it. */
export function Bars({ rows }: { rows: { name: string; n: number; key?: Category | string }[] }) {
  const most = Math.max(1, ...rows.map((r) => r.n));
  return <ul className="bars">{rows.map((r) => <li key={r.key ?? r.name}><span className="name"><span>{r.name}</span><b className="nums">{r.n}</b></span><span className="track"><span style={{ width: `${(r.n / most) * 100}%` }} /></span></li>)}</ul>;
}

/** Sri Lanka by district. A darker (or, at night, brighter) district has more. The same choice is always available as a list, for people without a mouse. */
export function Island({ values, names, label, selected, onPick, points = [], ramp }: { values: Record<string, number>; names: Record<string, string>; label: string; selected?: string; onPick?: (id: string) => void; points?: { lat: number; lng: number }[]; ramp?: string }) {
  const [over, setOver] = useState<{ id: string; x: number; y: number } | null>(null), most = Math.max(1, ...Object.values(values));
  const move = (id: string) => (e: PointerEvent<SVGPathElement>) => { const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); setOver({ id, x: e.clientX - box.left, y: e.clientY - box.top }); };
  // The square root keeps one busy district from making all others look empty.
  return <div className={`island${onPick ? " can" : ""}`}><svg viewBox={VIEW} role="img" aria-label={label}>
    {Object.entries(SHAPES).map(([id, d]) => <path key={id} d={d} className={id === selected ? "on" : ""} ref={(e) => { e?.style.setProperty("--v", String(Math.round(Math.sqrt((values[id] ?? 0) / most) * 100))); }} onPointerMove={move(id)} onPointerLeave={() => setOver(null)} onClick={() => onPick?.(id)} />)}
    {selected && SHAPES[selected] && <path d={SHAPES[selected]} className="on" fillOpacity="0" pointerEvents="none" />}
    {points.map((p, i) => { const { x, y } = project(p); return <circle key={i} cx={x} cy={y} r="1.900" style={{ animationDelay: `${(i % 9) * 0.35}s` }} />; })}
  </svg>{over && <div className="tip" style={{ left: over.x, top: over.y }}>{names[over.id] ?? over.id} · <b>{values[over.id] ?? 0}</b></div>}
    {ramp && <div className="ramp"><span>{ramp}: 0</span><i /><span>{most}</span></div>}</div>;
}
