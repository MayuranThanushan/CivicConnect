import { useEffect, useState, type FormEvent } from "react";
import { codeOf, PRIORITIES, staffRpc, type ErrorCode, type JobDetail, type LogEntry, type Places, type Profile } from "../api.ts";
import { Icon } from "../icons.tsx";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { PhotoPair, PriorityTag, Title, useLoad } from "../ui.tsx";
import { BLOCKED, Choice, council, CouncilChoice, date, departmentName, departmentOptions, status, w } from "./shared.tsx";

const NO_PHOTO = [["unsafe", "Not safe to take a photo"], ["dark", "Too dark"], ["no_camera", "No working camera"]];
const REMOVE = [["person", "Shows a person"], ["plate", "Shows a number plate"], ["unsuitable", "Unsuitable"]];
const REJECT = [["not_found", "Problem not found there"], ["not_council", "Not a council responsibility"], ["duplicate", "Already reported"], ["unsuitable", "Unsuitable complaint or photo"]];
const LOG: Record<LogEntry["kind"], string> = { submitted: "Complaint received", assigned: "Assigned", started: "Work started", blocked: "Delayed", fix_submitted: "Submitted as fixed", confirmed: "Fix confirmed", reopened: "Reopened: not fixed", rejected: "Not accepted",
  photo_removed: "Photo removed", overdue: "Late", joined: "Another citizen reported this", others_confirmed: "Another citizen says it is fixed", auto_closed: "Closed after 7 days without an answer", auto_confirmed: "Closed after 7 days, with a citizen's yes",
  priority: "Priority changed", transferred: "Moved to another council" };
const AUTOMATIC = ["overdue", "auto_closed", "auto_confirmed"];
const EMPTY = { reason: "", blocked: "", noPhoto: "", gone: "", why: "", moveTo: "", department: "", person: "" };

export function Detail({ id, me, places, leave }: { id: string; me: Profile; places: Places | null; leave: () => void }) {
  const { data: j, error, reload } = useLoad(() => staffRpc<JobDetail>("get_issue", { p_id: id }), id);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null);
  const [pick, setPick] = useState(EMPTY), [photo, setPhoto] = useState<string | null>(null), [text, setText] = useState(""), [internal, setInternal] = useState(me.role === "field");
  const set = (k: keyof typeof EMPTY) => (v: string) => setPick((p) => ({ ...p, [k]: v }));
  useEffect(() => { if (error === "signed_out" || problem === "signed_out") leave(); }, [error, problem, leave]);
  const back = <a className="back" href="#/staff/list">← {me.role === "field" ? "My jobs" : "All complaints"}</a>;
  if (!j) return <>{back}{error ? <p className="err" role="alert">{["not_found", "unknown"].includes(error) ? "This complaint was not found, or it belongs to another department or council." : w[error]}</p> : <p>{w.wait}</p>}</>;

  async function act(name: string, args: object, whole = false) {
    setBusy(true); setProblem(null);
    let ok = true;
    try { await staffRpc(name, whole ? args : { p_id: id, ...args }); setPhoto(null); setPick(EMPTY); } catch (e) { ok = false; setProblem(codeOf(e)); }
    // After moving a complaint away, or handing it over, this person may no longer see it.
    if (ok && name === "transfer_issue") { location.hash = "#/staff/list"; return ok; }
    await reload(); setBusy(false);
    return ok;
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem(null); setBusy(true);
    try { setPhoto(await shrinkPhoto(file)); } catch (e) { setProblem(codeOf(e)); }
    setBusy(false);
  }
  async function write(e: FormEvent) { e.preventDefault(); if (text.trim() && await act("staff_message", { p_body: text, p_internal: internal })) setText(""); }
  const leads = me.role !== "field", active = ["submitted", "assigned", "in_progress", "reopened"].includes(j.status), giving = leads && ["submitted", "reopened", "assigned"].includes(j.status);
  const department = pick.department || j.department, crew = j.crew.filter((c) => c.department === department);
  const note = (e: LogEntry) => !e.note ? "" : e.kind === "assigned" ? departmentName(e.note as JobDetail["department"]) : e.kind === "transferred" ? council(places, e.note) : w[`${e.kind === "priority" ? "pr_" : "n_"}${e.note}` as keyof typeof w];
  return <>{back}<Title>{w[j.category]}</Title><p>{status(j)} <PriorityTag p={j.priority} w={w} /> <span className="mute">{j.ref}</span></p>
    {(problem || error) && <p className="err" role="alert">{problem === "changed" ? "Someone else updated this complaint. Here is the latest." : w[(problem ?? error)!]}</p>}
    <div className="split"><div>
      <section className="card"><dl className="facts"><div><dt>Place</dt><dd>{j.place}</dd></div><div><dt>Council</dt><dd>{council(places, j.council)}</dd></div><div><dt>Department</dt><dd>{departmentName(j.department)}</dd></div><div><dt>Given to</dt><dd>{j.assignee ?? "Nobody yet"}</dd></div>
        <div><dt>Filed</dt><dd>{date(j.created_at, true)}</dd></div>{active && <div><dt>Due</dt><dd>{date(j.due_at)}</dd></div>}<div><dt>People reporting</dt><dd>{j.people}</dd></div>{j.reopened_count > 0 && <div><dt>Reopened</dt><dd>{j.reopened_count}×</dd></div>}
        {j.contact && <div><dt>Filed by</dt><dd>{j.contact.name || "Name not given"}{j.contact.phone && <><br /><a href={`tel:${j.contact.phone}`}>{j.contact.phone}</a></>}</dd></div>}</dl>
        {j.description && <p className="quote">{j.description}</p>}
        <a className="btn alt" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`}><Icon name="pin" /> Get directions</a>
        <PhotoPair photos={j.photos} load={(p) => staffRpc<string>("staff_photo", { p_photo: p })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: active ? "Photo appears here when the work is done" : w.noPhoto }} /></section>

      <section className="card"><h2>Messages and notes</h2>
        {j.messages.length === 0 && <p className="mute">Nothing written yet.</p>}
        <ol className="chat">{j.messages.map((m, i) => <li key={i} className={m.internal ? "internal" : m.staff ? "mine" : ""}><p>{m.body}</p><span className="small mute">{m.internal && "Internal note · "}{m.staff ? m.name ?? "Staff" : "Citizen"} · {date(m.at, true)}</span></li>)}</ol>
        <form onSubmit={write}>
          {leads && <div className="switch" role="group" aria-label="Who can read this"><button type="button" aria-pressed={!internal} onClick={() => setInternal(false)}>Reply to citizen</button><button type="button" aria-pressed={internal} onClick={() => setInternal(true)}>Internal note</button></div>}
          <label htmlFor="msg">{internal ? "Note for staff only" : "The citizen will read this"}</label><textarea id="msg" rows={3} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} />
          <button className="alt after" disabled={busy}>{internal ? "Save note" : "Send reply"}</button></form></section>
    </div><div>
      {giving && <section className="card"><h2>{j.status === "assigned" ? "Give to someone else" : "Accept and assign"}</h2><Choice id="department" label="Department" options={departmentOptions} value={department} set={(v) => setPick((p) => ({ ...p, department: v, person: "" }))} />
        <Choice id="person" label="Field worker" options={crew.map((c) => [c.id, c.name])} value={pick.person} set={set("person")} all="Anyone in the department" />
        <button className="wide" disabled={busy} onClick={() => act("assign_issue", { p_department: department, p_person: pick.person || null })}>Assign</button></section>}
      {j.status === "assigned" && <section className="card"><h2>Start the job</h2><button className="wide" disabled={busy} onClick={() => act("start_issue", {})}>Start work</button></section>}
      {j.status === "in_progress" && <section className="card"><h2>Finish the job</h2>
        {photo && <img className="preview" src={photoUrl(photo)} alt="Your after photo" />}
        <input className="file" type="file" id="after" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="btn alt" htmlFor="after">{photo ? "Change the photo" : "Add after photo"}</label>
        {!photo && <Choice id="nophoto" label="No photo? Say why" options={NO_PHOTO} value={pick.noPhoto} set={set("noPhoto")} />}
        <button className="wide" disabled={busy || !(photo || pick.noPhoto)} onClick={() => act("submit_fix", { p_photo: photo, p_reason: photo ? null : pick.noPhoto })}>Submit as fixed</button></section>}
      {leads && active && <section className="card"><h2>Priority</h2><div className="switch" role="group" aria-label="Priority">{PRIORITIES.map((p) => <button key={p} disabled={busy} aria-pressed={p === j.priority} onClick={() => act("set_priority", { p_priority: p })}>{w[`pr_${p}`]}</button>)}</div><p className="small mute">Changing this moves the due date, counted from the day it was filed or reopened.</p></section>}
      {["assigned", "in_progress"].includes(j.status) && <section className="card"><h2>Delayed?</h2><Choice id="blocked" label="Tell the citizen why" options={BLOCKED} value={pick.blocked} set={set("blocked")} />
        <button className="alt" disabled={busy || !pick.blocked} onClick={() => act("block_issue", { p_reason: pick.blocked })}>Record the delay</button></section>}
      {leads && j.status === "submitted" && <details className="card"><summary>Do not accept</summary><Choice id="reason" label="Why is it not accepted?" options={REJECT} value={pick.reason} set={set("reason")} />
        <button className="danger" disabled={busy || !pick.reason} onClick={() => act("reject_issue", { p_reason: pick.reason })}>Close as not accepted</button></details>}
      {giving && <details className="card"><summary>Wrong council?</summary><CouncilChoice id="move" label="Move it to" places={places} value={pick.moveTo} set={set("moveTo")} />
        <button className="alt" disabled={busy || !pick.moveTo || pick.moveTo === j.council} onClick={() => act("transfer_issue", { p_council: pick.moveTo })}>Move the complaint</button></details>}
      {leads && j.photos.length > 0 && <details className="card"><summary>Remove a photo</summary><p className="small">For faces, number plates or unsuitable pictures. The photo is deleted for good, and the log shows who removed it.</p>
        <Choice id="gone" label="Which photo?" options={j.photos.map((p, n) => [p.id, `${n + 1}. ${p.kind === "before" ? "Before" : "After"}`])} value={pick.gone} set={set("gone")} />
        <Choice id="why" label="Why?" options={REMOVE} value={pick.why} set={set("why")} />
        <button className="danger" disabled={busy || !pick.gone || !pick.why} onClick={() => { if (confirm("Delete this photo for good?")) void act("remove_photo", { p_photo: pick.gone, p_reason: pick.why }, true); }}>Delete the photo</button></details>}
      <section className="card"><h2>Activity log</h2><ol className="time">{[...j.events].reverse().map((e, i) => <li key={i}><b>{LOG[e.kind]}</b>{e.note && <div>{note(e)}</div>}<div className="small mute">{date(e.at, true)} · {e.actor ?? (AUTOMATIC.includes(e.kind) ? "Automatic" : "Citizen")}</div></li>)}</ol></section>
    </div></div></>;
}
