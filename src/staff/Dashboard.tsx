import { useEffect, useState } from "react";
import { codeOf, EXPORT_COLUMNS, PRIORITIES, staffRpc, type Dashboard as Data, type ExportRow, type Insights, type Places, type Profile, type View } from "../api.ts";
import { Bars, Island, Trend } from "../charts.tsx";
import { Icon, Tile } from "../icons.tsx";
import { agoIn, Blank, dayIn, PriorityTag, Skeleton, Title, useFresh, useLoad } from "../ui.tsx";
import { keepFilters } from "./List.tsx";
import { StormSwitch, TroubleSpots } from "./Watch.tsx";
import { BLOCKED, council, CouncilChoice, departmentName, Face, LOG, w } from "./shared.tsx";

const daysLate = (due: string) => Math.max(1, Math.ceil((Date.now() - Date.parse(due)) / 86_400_000));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const hello = () => { const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "numeric", hourCycle: "h23" }).format(new Date())); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const ago = agoIn("en");

export function Dashboard({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const [where, setWhere] = useState(""), [problem, setProblem] = useState(""), [every, setEvery] = useState(false), [part, setPart] = useState<"today" | "numbers">("today");
  const { data, error, reload } = useLoad(() => Promise.all([staffRpc<Data>("get_dashboard", { p_council: where || null }), staffRpc<Insights>("get_insights", { p_council: where || null })]), where);
  useFresh(reload);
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
  const [d, x] = data ?? [], late = d?.attention.filter((a) => a.late_step > 0) ?? [];
  // References only: no places or words written by citizens leave the app.
  const share = `Late complaints (${late.length}):\n` + late.slice(0, 20).map((a) => `${a.ref}: ${w[a.category]}, ${departmentName(a.department)}, ${count(daysLate(a.due_at), "day")} late`).join("\n");
  const open = (flag: string, view: View = "active") => () => { keepFilters({ view, flag, where }); location.hash = "#/staff/list"; };
  return <>
    <div className="head"><div><Title>{hello()}, {me.name.split(" ")[0]}</Title><p className="lead">{me.council ? council(places, me.council) : where ? council(places, where) : "All of Sri Lanka"}</p></div>
      <div className="push">{!me.council && <CouncilChoice id="d-council" label="Council" places={places} value={where} set={setWhere} all="All of Sri Lanka" bare />}<div className="seg" role="group" aria-label="Show"><button aria-pressed={part === "today"} onClick={() => setPart("today")}>Today</button><button aria-pressed={part === "numbers"} onClick={() => setPart("numbers")}>Numbers</button></div><button className="round" aria-label="Refresh" onClick={reload}><Icon name="refresh" /></button></div></div>
    {(problem || error) && <p className="err" role="alert">{problem || w[error!]}</p>}
    {!d && !error && <Skeleton label={w.wait} rows={6} />}
    {d && x && part === "today" && <>
      <div className="acts"><Act n={x.unassigned} kind="new" go={open("unassigned")}>{x.unassigned === 1 ? "needs a person" : "need a person"}</Act>
        <Act n={d.overdue} kind={d.overdue ? "late" : "calm"} go={open("late")}>{d.overdue === 1 ? "is late" : "are late"}</Act>
        <Act n={d.waiting} kind="wait" go={open("", "waiting")}>waiting for a citizen’s yes</Act>
        <Act n={d.open} kind="calm" go={open("")}>open in all</Act></div>
      {["manager", "admin"].includes(me.role) && <StormSwitch where={me.council ?? (where || null)} places={places} />}
      <div className="thirds"><div><section className="card"><div className="row"><h2>Do these first</h2>{late.length > 0 && <a className="btn alt push" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(share)}`}>Share the late list on WhatsApp</a>}</div>
        {d.attention.length === 0 ? <Blank icon="check">Nothing is late.</Blank> : <><ul className="attention">{d.attention.slice(0, 8).map((a) => <li key={a.id}><Tile c={a.category} /><span><a href={`#/staff/c/${a.id}`}>{w[a.category]}, {a.place}</a>
          <span className="small mute">{a.ref} · {departmentName(a.department)}{!me.council && ` · ${council(places, a.council)}`} · {a.reason ? BLOCKED.find(([k]) => k === a.reason)?.[1] : "No reason given"}{a.late_step === 2 && " · With the council manager"}</span></span>
          <span className="ends">{a.late_step > 0 && <span className="tag late">{count(daysLate(a.due_at), "day")} late</span>}{a.reopened_count >= 2 && <span className="tag late">Reopened {a.reopened_count}×</span>}<PriorityTag p={a.priority} w={w} /></span></li>)}</ul>{d.attention.length > 8 && <button className="alt after" onClick={open("late")}>See all {d.attention.length}</button>}</>}</section>
        <TroubleSpots where={me.council ? "" : where} places={places} all={!me.council && !where} />
        <section className="card"><h2>Field team</h2>{x.crew.length === 0 ? <Blank icon="people">No field workers yet.</Blank> : <ul className="crew">{x.crew.map((c) => <li key={c.id}><Face name={c.name} /><span><b>{c.name}</b><span className="small mute">{departmentName(c.department)}{!me.council && `, ${council(places, c.council)}`} · {c.fixed} fixed in 30 days</span></span><span className="row">{c.overdue > 0 && <span className="tag late">{c.overdue} late</span>}<b className="nums">{c.open} open</b></span></li>)}</ul>}</section></div>
        <section className="card"><h2>Latest activity</h2>{x.recent.length === 0 ? <Blank icon="list">Nothing yet.</Blank> : <ol className="time">{x.recent.map((r, i) => <li key={i}><a href={`#/staff/c/${r.id}`}>{r.ref}</a> {r.kind === "overdue" ? `Late. ${w[`n_${r.note}` as keyof typeof w]}` : LOG[r.kind]}<div className="small mute">{r.actor && `${r.actor} · `}{ago(r.at)}</div></li>)}</ol>}</section></div>
    </>}
    {d && x && part === "numbers" && <>
      <div className="row numbers-top"><button className="alt" onClick={download}><Icon name="download" />Download spreadsheet</button></div>
      <dl className="kpis six"><Kpi n={d.open} name="Open now"><button className="link" onClick={open("unassigned")}>{x.unassigned} without a person</button></Kpi>
        <Kpi n={d.overdue} name="Overdue" bad={d.overdue > 0}>{d.overdue > 0 ? <button className="link" onClick={open("late")}>See them</button> : "Nothing is late"}</Kpi>
        <Kpi n={d.waiting} name="Waiting for the citizen">to confirm the fix</Kpi>
        <Kpi n={x.fixed[0]} name="Fixed in 30 days"><Change now={x.fixed[0]} before={x.fixed[1]} moreIsGood /></Kpi>
        <Kpi n={x.days[0] ?? "–"} name="Average days to fix"><Change now={x.days[0]} before={x.days[1]} /></Kpi>
        <Kpi n={d.decided ? `${Math.round((d.on_time / d.decided) * 100)}%` : "–"} name="On time, first time">{d.decided ? `${d.on_time} of ${d.decided} finished` : "no finished work yet"}</Kpi></dl>

      <div className="thirds"><section className="card"><h2>Received and fixed each week</h2><Trend weeks={x.weeks} day={dayIn("en")} names={{ received: "Received", fixed: "Fixed", week: "Week from", chart: "Received and fixed each week", table: "Show the numbers" }} /></section>
        <section className="card"><h2>Open, by priority</h2><Bars rows={PRIORITIES.map((p) => ({ name: w[`pr_${p}`], n: d.priorities[p] }))} />
          <p className="small mute after">Last {d.days} days: {d.confirmed} confirmed by citizens, {d.unconfirmed} closed without an answer, {d.reopened} reopened.{d.rated > 0 && ` ${d.happy} of ${d.rated} ratings were 4 or 5.`}</p></section></div>

      <div className="halves"><section className="card"><h2>Received in {d.days} days, by problem</h2>{d.categories.length ? <Bars rows={d.categories.slice(0, 8).map((c) => ({ name: w[c.id], n: c.received }))} /> : <Blank icon="chart">Nothing received yet.</Blank>}</section>
        <section className="card"><h2>By department</h2><Table first="Department" rows={d.departments.map((r) => ({ ...r, name: departmentName(r.id) }))} /></section></div>

      {d.councils.length > 1 && <div className={x.districts && !where ? "thirds" : ""}><section className="card"><h2>By council</h2><Table first="Council" rows={d.councils.slice(0, every ? undefined : 12).map((r) => ({ ...r, name: council(places, r.id) }))} />{!every && d.councils.length > 12 && <button className="alt after" onClick={() => setEvery(true)}>Show all {d.councils.length}</button>}</section>
        {x.districts && !where && <section className="card"><h2>Open now, by district</h2><Island ramp="Open" values={Object.fromEntries(x.districts.map((r) => [r.id, r.open]))} names={Object.fromEntries(places?.districts.map((r) => [r.id, r.name]) ?? [])} label="Open complaints by district. The table by council has the numbers." /></section>}</div>}
    </>}
  </>;
}
const Act = ({ n, kind, go, children }: { n: number; kind: string; go: () => void; children: React.ReactNode }) => <button className={`todo ${kind}`} onClick={go}><b className="nums">{n}</b><span>{children}</span><Icon name="right" /></button>;
const Kpi = ({ n, name, bad, children }: { n: number | string; name: string; bad?: boolean; children?: React.ReactNode }) => <div className={bad ? "bad" : ""}><dt>{name}</dt><dd className="nums">{n}</dd><div className="sub">{children}</div></div>;
/** Compared with the 30 days before. The words say which way it went, so colour is only extra. */
function Change({ now, before, moreIsGood }: { now: number | null; before: number | null; moreIsGood?: boolean }) {
  if (now === null || before === null) return <>no earlier figure</>;
  const by = Math.round((now - before) * 10) / 10;
  return by === 0 ? <>same as before</> : <><span className={by > 0 === Boolean(moreIsGood) ? "up" : "down"}>{Math.abs(by)} {moreIsGood ? (by > 0 ? "more" : "fewer") : by > 0 ? "slower" : "faster"}</span> than before</>;
}
const Table = ({ first, rows }: { first: string; rows: { id: string; name: string; received: number; open: number; overdue: number; fixed: number }[] }) => rows.length === 0 ? <p className="mute">Nothing yet.</p> :
  <div className="scroll"><table><thead><tr><th scope="col">{first}</th><th scope="col">Received</th><th scope="col">Open</th><th scope="col">Overdue</th><th scope="col">Fixed</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id}><th scope="row">{r.name}</th><td>{r.received}</td><td>{r.open}</td><td className={r.overdue ? "bad" : ""}>{r.overdue}</td><td>{r.fixed}</td></tr>)}</tbody></table></div>;
