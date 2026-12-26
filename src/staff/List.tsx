import { useEffect, useState } from "react";
import { PRIORITIES, staffRpc, type JobList, type Places, type Profile, type View } from "../api.ts";
import { Icon } from "../icons.tsx";
import { PriorityTag, Title, useLoad } from "../ui.tsx";
import { Choice, council, CouncilChoice, date, departmentName, departmentOptions, status, w } from "./shared.tsx";

const VIEWS: [View, string][] = [["new", "New"], ["open", "In progress"], ["waiting", "Waiting for the citizen"], ["closed", "Closed"]];

export function List({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const field = me.role === "field";
  const [view, setView] = useState<View>(field ? "open" : "new"), [where, setWhere] = useState(""), [department, setDepartment] = useState(""), [priority, setPriority] = useState(""), [typed, setTyped] = useState(""), [search, setSearch] = useState("");
  useEffect(() => { const t = setTimeout(() => setSearch(typed), 300); return () => clearTimeout(t); }, [typed]);
  const args = { p_view: view, p_council: where || null, p_department: department || null, p_priority: priority || null, p_search: search || null };
  const { data, error, reload } = useLoad(() => staffRpc<JobList>("list_issues", args), JSON.stringify(args));
  // Keep the last numbers on the tabs while the next list loads.
  const [counts, setCounts] = useState<JobList["counts"]>();
  useEffect(() => { if (data) setCounts(data.counts); }, [data]);
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  return <>
    <div className="row"><Title>{field ? "My jobs" : "Complaints"}</Title><button className="alt push" onClick={reload}>Refresh</button></div>
    <div className="tabs" role="group" aria-label="Show">{VIEWS.filter(([k]) => !field || k !== "new").map(([k, name]) => <button key={k} aria-pressed={k === view} onClick={() => setView(k)}>{name}{counts && <span className="count">{counts[k]}</span>}</button>)}</div>
    <div className="filters"><div className="field"><label htmlFor="search">Search</label><input id="search" type="search" placeholder="Reference or street" value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
      <Choice id="f-priority" label="Priority" options={PRIORITIES.map((p) => [p, w[`pr_${p}`]])} value={priority} set={setPriority} all="Any" />
      {!me.department && <Choice id="f-department" label="Department" options={departmentOptions} value={department} set={setDepartment} all="All" />}
      {!me.council && <CouncilChoice id="f-council" label="Council" places={places} value={where} set={setWhere} all="All" />}</div>
    {error && <p className="err" role="alert">{w[error]}</p>}
    {!data && !error && <p>{w.wait}</p>}
    {data?.rows.length === 0 && <p className="card mute">{search || priority || department || where ? "Nothing matches these filters." : "Nothing here."}</p>}
    {data && data.rows.length > 0 && <div className="sheet"><table className="queue"><thead><tr><th scope="col">Problem</th>{!me.department && <th scope="col">Department</th>}{!me.council && <th scope="col">Council</th>}<th scope="col">Priority</th><th scope="col">{view === "closed" ? "Filed" : "Due"}</th><th scope="col">Status</th></tr></thead>
      <tbody>{data.rows.map((j) => <tr key={j.id}><th scope="row"><a href={`#/staff/c/${j.id}`}><Icon name={j.category} /><span><b>{w[j.category]}</b><span>{j.place}</span><span className="small mute">{j.ref}{j.people > 1 && ` · ${j.people} people`}</span></span></a></th>
        {!me.department && <td>{departmentName(j.department)}{j.assignee && <div className="small mute">{j.assignee}</div>}</td>}{!me.council && <td>{council(places, j.council)}</td>}
        <td><PriorityTag p={j.priority} w={w} /></td><td>{date(view === "closed" ? j.created_at : j.due_at)}</td><td>{status(j)}{j.unanswered && <> <span className="tag fix_submitted">New message</span></>}</td></tr>)}</tbody></table></div>}
    {data && data.rows.length < data.counts[view] && <p className="mute after">Showing the first {data.rows.length} of {data.counts[view]}. Search or filter to find others.</p>}
  </>;
}
