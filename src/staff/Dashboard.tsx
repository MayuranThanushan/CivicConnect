import { useEffect, useState } from "react";
import { codeOf, EXPORT_COLUMNS, PRIORITIES, staffRpc, type Dashboard as Data, type ExportRow, type Places, type Profile } from "../api.ts";
import { PriorityTag, Title, useLoad } from "../ui.tsx";
import { BLOCKED, council, CouncilChoice, departmentName, w } from "./shared.tsx";

const daysLate = (due: string) => Math.max(1, Math.ceil((Date.now() - Date.parse(due)) / 86_400_000));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Dashboard({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const [where, setWhere] = useState(""), [problem, setProblem] = useState("");
  const { data: d, error, reload } = useLoad(() => staffRpc<Data>("get_dashboard", { p_council: where || null }), where);
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  async function download() {
    setProblem("");
    try {
      const rows = await staffRpc<ExportRow[]>("get_export", { p_council: where || null });
      const cell = (v: string | number | null) => `"${String(v ?? "").replace(/^([=+\-@\t])/, "'$1").replaceAll('"', '""')}"`;
      const url = URL.createObjectURL(new Blob(["\ufeff" + [EXPORT_COLUMNS.join(","), ...rows.map((r) => EXPORT_COLUMNS.map((c) => cell(r[c])).join(","))].join("\r\n")], { type: "text/csv" }));
      Object.assign(document.createElement("a"), { href: url, download: `civicconnect-${new Date().toISOString().slice(0, 10)}.csv` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setProblem(w[codeOf(e)]); }
  }
  const late = d?.attention.filter((a) => a.late_step > 0) ?? [];
  // References only: no places or words written by citizens leave the app.
  const share = `Late complaints (${late.length}):\n` + late.slice(0, 20).map((a) => `${a.ref}: ${w[a.category]}, ${departmentName(a.department)}, ${count(daysLate(a.due_at), "day")} late`).join("\n");
  return <>
    <div className="row"><Title>Dashboard</Title><span className="row push"><button className="alt" onClick={download}>Download spreadsheet</button><button className="alt" onClick={reload}>Refresh</button></span></div>
    {!me.council && <div className="filters"><CouncilChoice id="d-council" label="Council" places={places} value={where} set={setWhere} all="All of Sri Lanka" /></div>}
    {(problem || error) && <p className="err" role="alert">{problem || w[error!]}</p>}
    {!d && !error && <p>{w.wait}</p>}
    {d && <>
      <dl className="tiles"><Tile n={d.open} name="open now" /><Tile n={d.overdue} name="overdue" bad /><Tile n={d.waiting} name="waiting for the citizen" /><Tile n={d.received} name={`received in ${d.days} days`} />
        <Tile n={d.decided ? `${Math.round((d.on_time / d.decided) * 100)}%` : "–"} name={d.decided ? `fixed on time, first time (${d.on_time} of ${d.decided})` : "fixed on time: no finished work yet"} /></dl>

      <section className="card"><div className="row"><h2>Needs attention</h2>{late.length > 0 && <a className="btn alt push" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(share)}`}>Share the late list on WhatsApp</a>}</div>
        {d.attention.length === 0 ? <p className="mute">Nothing is late.</p> : <ul className="attention">{d.attention.map((a) => <li key={a.id}><PriorityTag p={a.priority} w={w} /><span><a href={`#/staff/c/${a.id}`}>{w[a.category]}, {a.place}</a>
          <span className="small mute">{a.ref} · {departmentName(a.department)}{!me.council && ` · ${council(places, a.council)}`} · {a.reason ? BLOCKED.find(([k]) => k === a.reason)?.[1] : "No reason given"}{a.late_step === 2 && " · With the council manager"}</span></span>
          <span>{a.late_step > 0 && <span className="tag late">{count(daysLate(a.due_at), "day")} late</span>} {a.reopened_count >= 2 && <span className="tag late">Reopened {a.reopened_count}×</span>}</span></li>)}</ul>}</section>

      <div className="halves"><section className="card"><h2>Open, by priority</h2><Bars rows={PRIORITIES.map((p) => [w[`pr_${p}`], d.priorities[p]])} /></section>
        <section className="card"><h2>Received in {d.days} days, by problem</h2>{d.categories.length ? <Bars rows={d.categories.slice(0, 8).map((c) => [w[c.id], c.received])} /> : <p className="mute">Nothing received yet.</p>}</section></div>

      <section className="card"><h2>By department</h2><Table first="Department" rows={d.departments.map((x) => ({ ...x, name: departmentName(x.id) }))} /></section>
      {d.councils.length > 1 && <section className="card"><h2>By council</h2><Table first="Council" rows={d.councils.map((x) => ({ ...x, name: council(places, x.id) }))} /></section>}
      <p className="mute">Last {d.days} days: {d.confirmed} confirmed fixed by citizens, {d.unconfirmed} closed without an answer, {d.reopened} reopened.{d.rated > 0 && ` ${d.happy} of ${d.rated} ratings were 4 or 5.`}</p>
    </>}
  </>;
}
const Tile = ({ n, name, bad }: { n: number | string; name: string; bad?: boolean }) => <div className={bad && n !== 0 ? "bad" : ""}><dd>{n}</dd><dt>{name}</dt></div>;
/** Length shows the amount, and the number is always written beside it. */
function Bars({ rows }: { rows: [string, number][] }) {
  const most = Math.max(1, ...rows.map(([, n]) => n));
  return <ul className="bars">{rows.map(([name, n]) => <li key={name}><span>{name}</span><span className="track"><span style={{ width: `${(n / most) * 100}%` }} /></span><b>{n}</b></li>)}</ul>;
}
const Table = ({ first, rows }: { first: string; rows: { id: string; name: string; received: number; open: number; overdue: number; fixed: number }[] }) => rows.length === 0 ? <p className="mute">Nothing yet.</p> :
  <div className="scroll"><table><thead><tr><th scope="col">{first}</th><th scope="col">Received</th><th scope="col">Open</th><th scope="col">Overdue</th><th scope="col">Fixed</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.name}</th><td>{r.received}</td><td>{r.open}</td><td className={r.overdue ? "bad" : ""}>{r.overdue}</td><td>{r.fixed}</td></tr>)}</tbody></table></div>;
