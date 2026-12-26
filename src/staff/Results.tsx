import { useEffect, useState } from "react";
import { codeOf, staffRpc, type Dashboard, type ExportRow } from "../api.ts";
import { PhotoPair, Title, useLoad } from "../ui.tsx";
import { BLOCKED, date, w } from "./shared.tsx";

const daysLate = (due: string) => Math.max(1, Math.ceil((Date.now() - Date.parse(due)) / 86_400_000));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Results({ leave }: { leave: () => void }) {
  const { data: d, error, reload } = useLoad(() => staffRpc<Dashboard>("get_dashboard"), "results");
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  const [problem, setProblem] = useState("");
  async function download() {
    setProblem("");
    try {
      const rows = await staffRpc<ExportRow[]>("get_export"), columns = ["ref", "category", "status", "team", "taken_by", "created_at", "due_at", "assigned_at", "fixed_at", "closed_at", "reopened_count", "people", "rating"] as const;
      const cell = (v: string | number | null) => `"${String(v ?? "").replace(/^([=+\-@\t])/, "'$1").replaceAll('"', '""')}"`;
      const url = URL.createObjectURL(new Blob(["\ufeff" + [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\r\n")], { type: "text/csv" }));
      Object.assign(document.createElement("a"), { href: url, download: `civicconnect-${new Date().toISOString().slice(0, 10)}.csv` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setProblem(w[codeOf(e)]); }
  }
  if (!d) return error ? <><p className="err" role="alert">{w[error]}</p>{error !== "not_allowed" && <button className="alt" onClick={reload}>Try again</button>}</> : <p>{w.wait}</p>;

  const late = d.attention.filter((a) => a.late_step > 0);
  // References only: no places or words written by residents leave the app.
  const share = `Late garbage jobs (${late.length}):\n` + late.slice(0, 20).map((a) => `${a.ref}: ${w[a.category]}, ${a.team ?? "no team yet"}, ${count(daysLate(a.due_at), "day")} late`).join("\n");
  return <>
    <div className="row"><Title>Results</Title><button className="alt push" onClick={reload}>Refresh</button></div>
    {error && <p className="err" role="alert">{w[error]}</p>}
    <section className="card">
      {d.decided > 0
        ? <p className="big"><strong>{Math.round((d.on_time / d.decided) * 100)}%</strong> fixed on time, first time <span className="mute">({d.on_time} of {d.decided})</span></p>
        : <p className="big">Not enough finished work yet to give a result.</p>}
      <p className="small mute">Reports from the last {d.days} days that are finished, late or were reopened. Jobs still within their deadline are not counted.</p>
    </section>
    <h2>Right now</h2>
    <dl className="nums"><Num n={d.open} name="still to do" /><Num n={d.overdue} name="late" bad /><Num n={d.waiting} name="waiting for the resident" /></dl>
    <h2>Last {d.days} days</h2>
    <dl className="nums"><Num n={d.confirmed} name="confirmed fixed" /><Num n={d.unconfirmed} name="closed, not confirmed" /><Num n={d.reopened} name="reopened" /></dl>

    {d.rated > 0 && <p className="tabs">Residents who rated the service 4 or 5: <b>{d.happy} of {d.rated}</b></p>}
    <p className="row tabs"><button className="alt" onClick={download}>Download spreadsheet</button></p><p className="err" role="alert">{problem}</p>

    <h2>Needs attention</h2>
    {d.attention.length === 0 && <p className="mute">Nothing is late.</p>}
    {late.length > 0 && <p><a className="btn alt" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(share)}`}>Share the late list on WhatsApp</a></p>}
    <div className="grid">{d.attention.map((a) => <section className="card" key={a.id}>
      <b>{w[a.category]}, {a.place}</b>
      <p>{a.late_step > 0 && <span className="tag late">{count(daysLate(a.due_at), "day")} late</span>} {a.reopened_count >= 2 && <span className="tag late">Reopened {a.reopened_count}×</span>}</p>
      <p className="small">{a.ref} · {a.team ?? "No team yet"} · {count(a.people, "person", "people")} reported this<br />
        {a.reason ? `Reason: ${BLOCKED.find(([k]) => k === a.reason)?.[1]}` : "No reason given"}
        {a.late_step === 2 && <><br />Now with the head of department</>}</p>
      <a href={`#/staff/${a.id}`}>Open the job</a></section>)}</div>

    <h2>By team</h2>
    <div className="scroll"><table><thead><tr><th scope="col">Team</th><th scope="col">To do</th><th scope="col">Late</th><th scope="col">Confirmed fixed</th><th scope="col">Not confirmed</th></tr></thead>
      <tbody>{d.teams.map((t) => <tr key={t.name}><th scope="row">{t.name}</th><td>{t.open}</td><td>{t.overdue}</td><td>{t.confirmed}</td><td>{t.unconfirmed}</td></tr>)}</tbody></table></div>

    <h2>Recently confirmed by residents</h2>
    {d.recent.length === 0 && <p className="mute">Nothing yet.</p>}
    <div className="grid">{d.recent.map((r) => <section className="card" key={r.id}><b>{w[r.category]}, {r.place}</b>
      <PhotoPair photos={r.photos} load={(p) => staffRpc<string>("staff_photo", { p_photo: p })} words={{ before: w.before, after: w.after, wait: w.noPhoto, none: w.noPhoto }} />
      <p className="small mute">{r.ref} · Reported {date(r.created_at)}, fixed {date(r.fixed_at)}</p></section>)}</div>
  </>;
}
const Num = ({ n, name, bad }: { n: number; name: string; bad?: boolean }) => <div><dt>{name}</dt><dd className={bad && n > 0 ? "bad" : ""}>{n}</dd></div>;
