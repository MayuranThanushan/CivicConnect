import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { codeOf, PRIORITIES, staffRpc, type Flag, type Job, type JobList, type Places, type Profile, type View } from "../api.ts";
import { Icon, Tile } from "../icons.tsx";
import { metres, type Point } from "../places.ts";
import { agoIn, Blank, PriorityTag, Skeleton, Title, toast, useFresh, useLoad } from "../ui.tsx";
import { Choice, council, CouncilChoice, date, departmentName, departmentOptions, status, w } from "./shared.tsx";

const LiveMap = lazy(() => import("../public/LiveMap.tsx"));
const VIEWS: [View, string][] = [["new", "New"], ["open", "In progress"], ["waiting", "Waiting for the citizen"], ["closed", "Closed"], ["active", "Everything open"]];
const FLAGS: [Flag, string][] = [["late", "Late"], ["unassigned", "No person yet"], ["unanswered", "Unanswered"]];
const COLUMNS: [string, Job["status"][]][] = [["New", ["submitted"]], ["Assigned", ["assigned", "reopened"]], ["In progress", ["in_progress"]], ["Waiting for the citizen", ["fix_submitted"]]];
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

// Kept while the tab is open, so coming back from a complaint shows the same list.
type Filters = { view: View; as: "table" | "board" | "map"; where: string; department: string; priority: string; typed: string; flag: string; sort: string };
const KEEP = "civicconnect.list";
const kept = (): Partial<Filters> => { try { return JSON.parse(sessionStorage.getItem(KEEP) ?? "{}"); } catch { return {}; } };
export const keepFilters = (f: Partial<Filters>) => { try { sessionStorage.setItem(KEEP, JSON.stringify(f)); } catch { /* private mode */ } };

export function List({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const field = me.role === "field", leads = !field;
  const [f, setF] = useState<Filters>(() => ({ view: field ? "open" : "new", as: "table", where: "", department: "", priority: "", typed: "", flag: "", sort: "", ...kept() }));
  const set = (more: Partial<Filters>) => { setF((x) => ({ ...x, ...more })); setPages(1); };
  const [search, setSearch] = useState(f.typed), [pages, setPages] = useState(1), [here, setHere] = useState<Point | null>(null), [ticked, setTicked] = useState<string[]>([]), [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { keepFilters(f); }, [f]);
  useEffect(() => { const t = setTimeout(() => setSearch(f.typed), 300); return () => clearTimeout(t); }, [f.typed]);
  useEffect(() => {
    if (f.sort !== "near") return;
    const no = () => { toast("We could not get your location."); setF((x) => ({ ...x, sort: "" })); };
    if (!navigator.geolocation) return no();
    navigator.geolocation.getCurrentPosition((p) => setHere({ lat: p.coords.latitude, lng: p.coords.longitude }), no, { timeout: 15_000 });
  }, [f.sort]);
  // The board and map always show everything open; the tabs belong to the table.
  const view: View = f.as === "table" ? f.view : "active";
  const args = { p_view: view, p_council: f.where || null, p_department: f.department || null, p_priority: f.priority || null, p_search: search || null, p_flag: f.flag || null, p_sort: ["due", "newest"].includes(f.sort) ? f.sort : null }, key = JSON.stringify([args, pages]);
  const { data, error, reload } = useLoad(async () => {
    const [first, ...rest] = await Promise.all(Array.from({ length: view === "active" ? 1 : pages }, (_, i) => staffRpc<JobList>("list_issues", { ...args, p_offset: i * 50 })));
    // Something may move between pages while they load, so the same complaint is kept once.
    return { counts: first!.counts, rows: [...new Map([first!, ...rest].flatMap((p) => p.rows).map((r) => [r.id, r])).values()] };
  }, key);
  useFresh(reload);
  // Keep the last numbers on the tabs while the next list loads.
  const [counts, setCounts] = useState<JobList["counts"]>();
  useEffect(() => { if (data) { setCounts(data.counts); setTicked((t) => t.filter((id) => data.rows.some((r) => r.id === id))); } }, [data]);
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  const rows = useMemo(() => (here && f.sort === "near" ? [...(data?.rows ?? [])].sort((a, b) => metres(a, here) - metres(b, here)) : data?.rows ?? []), [data, here, f.sort]);
  const marks = useMemo(() => rows.map((j) => ({ id: j.id, lat: j.lat, lng: j.lng, colour: j.overdue ? "#d03223" : j.status === "submitted" ? "#17181a" : j.status === "fix_submitted" ? "#128a60" : "#f86308", title: `${j.ref}: ${w[j.category]}, ${j.place}` })), [rows]);
  const [narrow, setNarrow] = useState(false), used = [f.priority, f.department, f.where, f.flag, f.sort].filter(Boolean).length;
  const filtered = Boolean(search || f.priority || f.department || f.where || f.flag), tick = leads && view !== "closed" && view !== "waiting", chosen = rows.find((r) => r.id === picked);
  return <>
    <div className="head list-head"><Title>{field ? "My jobs" : "Complaints"}</Title><div className="push"><div className="seg" role="group" aria-label="Show as">{([["table", "list", "List"], ["board", "board", "Board"], ["map", "map", "Map"]] as const).map(([k, icon, n]) => <button key={k} aria-pressed={f.as === k} onClick={() => set({ as: k })}><Icon name={icon} />{n}</button>)}</div><button className="round" aria-label="Refresh" onClick={reload}><Icon name="refresh" /></button></div></div>
    {f.as === "table" && <div className="tabs" role="group" aria-label="Show">{VIEWS.filter(([k]) => !field || k !== "new").map(([k, name]) => <button key={k} aria-pressed={k === f.view} onClick={() => set({ view: k })}>{name}{counts && <span className="count">{counts[k]}</span>}</button>)}</div>}
    <div className="tools" data-open={narrow}><div className="filters"><div className="search"><label htmlFor="search">Search</label><Icon name="search" /><input id="search" type="search" placeholder="Reference or street" value={f.typed} onChange={(e) => set({ typed: e.target.value })} /></div>
      <button className="alt only-phone" aria-expanded={narrow} onClick={() => setNarrow(!narrow)}><Icon name="filter" />Filters{used > 0 && <span className="count">{used}</span>}</button>
      <Choice id="f-priority" label="Priority" options={PRIORITIES.map((p) => [p, w[`pr_${p}`]])} value={f.priority} set={(v) => set({ priority: v })} all="Any priority" />
      {!me.department && <Choice id="f-department" label="Department" options={departmentOptions} value={f.department} set={(v) => set({ department: v })} all="All departments" />}
      {!me.council && <CouncilChoice id="f-council" label="Council" places={places} value={f.where} set={(v) => set({ where: v })} all="All councils" />}</div>
    <div className="chips">{FLAGS.filter(([k]) => leads || k === "late").map(([k, n]) => <button key={k} aria-pressed={f.flag === k} onClick={() => set({ flag: f.flag === k ? "" : k })}>{n}</button>)}
      {filtered && <button className="link" onClick={() => set({ typed: "", priority: "", department: "", where: "", flag: "" })}>Clear filters</button>}
      {f.as === "table" && <select className="push" aria-label="Sort" value={f.sort} onChange={(e) => set({ sort: e.target.value })}><option value="">Most urgent first</option><option value="due">Due soonest</option><option value="newest">Newest first</option><option value="near">Nearest to me</option></select>}</div></div>
    {error && <p className="err" role="alert">{w[error]}</p>}
    {!data && !error && <Skeleton label={w.wait} rows={5} />}
    {data && rows.length === 0 && f.as !== "map" && <div className="card"><Blank icon="list">{filtered ? "Nothing matches these filters." : "Nothing here."}</Blank></div>}

    {data && rows.length > 0 && f.as === "table" && field && <ul className="jobs">{rows.map((j) => <li key={j.id} className={j.overdue ? "is-late" : ""}><a href={`#/staff/c/${j.id}`}><Tile c={j.category} /><span><b>{w[j.category]}</b><span>{j.place}</span></span></a>
      <p><b className={j.overdue ? "bad" : ""}>{j.overdue ? "Was due" : "Due"} {agoIn("en")(j.due_at)}</b><span className="mute">{j.ref}{here && f.sort === "near" && ` · ${km(metres(j, here))} away`}</span><span className="row push">{["urgent", "high"].includes(j.priority) && <PriorityTag p={j.priority} w={w} />}{j.unanswered && <span className="tag fix_submitted">New message</span>}</span></p>
      <div className="row"><a className="btn bigger" href={`#/staff/c/${j.id}`} aria-label={`Open job ${j.ref}: ${w[j.category]}`}>{j.status === "assigned" ? "Start" : j.status === "in_progress" ? "Finish" : "Open"}<Icon name="right" /></a><a className="btn alt bigger" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`}><Icon name="pin" />Directions</a></div></li>)}</ul>}
    {data && rows.length > 0 && f.as === "table" && leads && <div className="sheet"><table className="queue"><thead><tr>{tick && <th className="tick"><input type="checkbox" aria-label="Choose all" checked={ticked.length === Math.min(rows.length, 100)} onChange={(e) => setTicked(e.target.checked ? rows.slice(0, 100).map((r) => r.id) : [])} /></th>}<th scope="col">Problem</th>{!me.department && <th scope="col">Department</th>}{!me.council && <th scope="col">Council</th>}<th scope="col">Priority</th><th scope="col">{view === "closed" ? "Filed" : "Due"}</th><th scope="col">Status</th></tr></thead>
      <tbody>{rows.map((j) => <tr key={j.id} className={ticked.includes(j.id) ? "on" : ""}>{tick && <td className="tick"><input type="checkbox" aria-label={`Choose ${j.ref}`} checked={ticked.includes(j.id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, j.id] : t.filter((x) => x !== j.id)))} /></td>}<th scope="row"><a href={`#/staff/c/${j.id}`}><Tile c={j.category} /><span><b>{w[j.category]}</b><span>{j.place}</span><span className="small mute">{j.ref}{j.people > 1 && ` · ${j.people} people`}{here && f.sort === "near" && ` · ${km(metres(j, here))} away`}</span></span></a></th>
        {!me.department && <td>{departmentName(j.department)}{j.assignee && <div className="small mute">{j.assignee}</div>}</td>}{!me.council && <td>{council(places, j.council)}</td>}
        <td><PriorityTag p={j.priority} w={w} /></td><td>{date(view === "closed" ? j.created_at : j.due_at)}</td><td><span className="row">{status(j)}{j.unanswered && <span className="tag fix_submitted">New message</span>}</span></td></tr>)}</tbody></table></div>}
    {data && f.as === "table" && rows.length < data.counts[view] && <button className="alt" onClick={() => setPages(pages + 1)}>Show more ({data.counts[view] - rows.length} left)</button>}

    {data && rows.length > 0 && f.as === "board" && <div className="board">{COLUMNS.filter(([n]) => leads || n !== "New").map(([name, which]) => { const cards = rows.filter((r) => which.includes(r.status)); return <section key={name} aria-label={name}><h2>{name}<span className="count">{cards.length}</span></h2>{cards.map((j) => <Card key={j.id} j={j} />)}{cards.length === 0 && <p className="small mute">Nothing here.</p>}</section>; })}</div>}

    {f.as === "map" && data && <>{chosen && <Card j={chosen} />}<div className="field-map after"><Suspense fallback={w.wait}><LiveMap marks={marks} selected={picked} onPick={setPicked} label="Open complaints" fit={key} /></Suspense><div className="key small">{[["#17181a", "New"], ["#f86308", "Being handled"], ["#128a60", "Waiting"], ["#d03223", "Late"]].map(([c, n]) => <span key={n} style={{ "--c": c } as React.CSSProperties}>{n}</span>)}</div></div></>}
    {data && f.as !== "table" && data.counts.active > rows.length && <p className="mute after">Showing the {rows.length} most urgent of {data.counts.active}. Use the filters to see others.</p>}
    {tick && f.as === "table" && ticked.length > 0 && <Bulk ids={ticked} department={me.department} done={async () => { setTicked([]); await reload(); }} />}
  </>;
  function Card({ j }: { j: Job }) { return <a className="issue" href={`#/staff/c/${j.id}`}><Tile c={j.category} small /><span><b>{w[j.category]}</b><span>{j.place}</span><span className="small mute">{j.ref} · due {agoIn("en")(j.due_at)}</span><span className="row"><PriorityTag p={j.priority} w={w} />{j.overdue && <span className="tag late">Overdue</span>}{j.unanswered && <span className="tag fix_submitted">New message</span>}</span>{j.assignee && <span className="small">{j.assignee}</span>}</span></a>; }
}

function Bulk({ ids, department, done }: { ids: string[]; department: string | null; done: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  async function run(args: object, text: string) {
    setBusy(true);
    try { const n = await staffRpc<number>("bulk_update", { p_ids: ids, ...args }); toast(`${n} ${n === 1 ? "complaint" : "complaints"} ${text}.`); await done(); }
    catch (e) { toast(codeOf(e) === "changed" ? "Nothing was changed: at least one of these cannot be assigned or changed any more." : w[codeOf(e)]); }
    setBusy(false);
  }
  return <div className="bulk" role="group" aria-label="Chosen complaints"><b>{ids.length} chosen</b>
    <select aria-label="Set priority" value="" disabled={busy} onChange={(e) => run({ p_priority: e.target.value }, `set to ${w[`pr_${e.target.value}` as keyof typeof w].toLowerCase()}`)}><option value="">Set priority…</option>{PRIORITIES.map((p) => <option key={p} value={p}>{w[`pr_${p}`]}</option>)}</select>
    <select aria-label="Assign to department" value="" disabled={busy} onChange={(e) => run({ p_department: e.target.value }, "assigned")}><option value="">Assign to department…</option>{departmentOptions.filter(([k]) => !department || k === department).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>;
}
