import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { codeOf, PRIORITIES, staffRpc, type ErrorCode, type JobDetail, type LogEntry, type Places, type Profile } from "../api.ts";
import { Icon, Tile } from "../icons.tsx";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { agoIn, PhotoPair, PriorityTag, Skeleton, Title, useLoad } from "../ui.tsx";
import { Around } from "./Context.tsx";
import { BLOCKED, Choice, council, CouncilChoice, date, departmentName, departmentOptions, LOG, REPLIES, status, w } from "./shared.tsx";

const LiveMap = lazy(() => import("../public/LiveMap.tsx")), ago = agoIn("en");
const NO_PHOTO = [["unsafe", "Not safe to take a photo"], ["dark", "Too dark"], ["no_camera", "No working camera"]];
const REMOVE = [["person", "Shows a person"], ["plate", "Shows a number plate"], ["unsuitable", "Unsuitable"]];
const REJECT = [["not_found", "Problem not found there"], ["not_council", "Not a council responsibility"], ["duplicate", "Already reported"], ["unsuitable", "Unsuitable complaint or photo"]];
const AUTOMATIC = ["overdue", "auto_closed", "auto_confirmed"];
const EMPTY = { reason: "", blocked: "", noPhoto: "", gone: "", why: "", moveTo: "", department: "", person: "" };

export function Detail({ id, me, places, leave }: { id: string; me: Profile; places: Places | null; leave: () => void }) {
  const { data: j, error, reload } = useLoad(() => staffRpc<JobDetail>("get_issue", { p_id: id }), id);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null);
  const [pick, setPick] = useState(EMPTY), [photo, setPhoto] = useState<string | null>(null), [text, setText] = useState(""), [internal, setInternal] = useState(me.role === "field");
  const set = (k: keyof typeof EMPTY) => (v: string) => setPick((p) => ({ ...p, [k]: v }));
  const mark = useMemo(() => (j ? [{ id: j.id, lat: j.lat, lng: j.lng, colour: "#f86308", size: 10, title: j.place }] : []), [j?.id, j?.lat, j?.lng, j?.place]);
  useEffect(() => { if (error === "signed_out" || problem === "signed_out") leave(); }, [error, problem, leave]);
  const back = <a className="back" href="#/staff/list"><Icon name="left" />{me.role === "field" ? "My jobs" : "All complaints"}</a>;
  if (!j) return <>{back}{error ? <p className="err" role="alert">{["not_found", "unknown"].includes(error) ? "This complaint was not found, or it belongs to another department or council." : w[error]}</p> : <Skeleton label={w.wait} rows={4} />}</>;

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
  const note = (e: LogEntry) => !e.note ? "" : ["merged", "grouped"].includes(e.kind) ? e.note : e.kind === "assigned" ? departmentName(e.note as JobDetail["department"]) : e.kind === "transferred" ? council(places, e.note) : w[`${e.kind === "priority" ? "pr_" : "n_"}${e.note}` as keyof typeof w];
  const from = Date.parse(j.created_at), due = Date.parse(j.due_at), used = Math.min(100, Math.max(3, ((Date.now() - from) / Math.max(1, due - from)) * 100));
  const log = <section className="card"><h2>Activity log</h2><ol className="time">{[...j.events].reverse().map((e, i) => <li key={i}><b>{LOG[e.kind]}</b>{e.note && <div>{note(e)}</div>}<div className="small mute">{date(e.at, true)} · {e.actor ?? (AUTOMATIC.includes(e.kind) ? "Automatic" : "Citizen")}</div></li>)}</ol></section>;
  return <>{back}<div className="head"><Tile c={j.category} /><div><Title>{w[j.category]}</Title><span className="mute"><span className="nums">{j.ref}</span> · {j.place}</span></div><div className="push"><PriorityTag p={j.priority} w={w} /><span className="row">{status(j)}</span></div></div>
    {(problem || error) && <p className="err" role="alert">{problem === "changed" ? "Someone else updated this complaint. Here is the latest." : w[(problem ?? error)!]}</p>}
    <div className={`split${active ? " act" : ""}`}><div>
      <Around j={j} leads={leads} act={act} />
      {active && <section className={`card sla${j.overdue ? " is-late" : ""}`}><div className="row"><b className={j.overdue ? "bad" : ""}>{j.overdue ? "Was due" : "Due"} {ago(j.due_at)}</b><span className="mute small push">{date(j.due_at)}</span></div><span className="track"><span style={{ width: `${used}%` }} /></span></section>}
      <section className="card"><dl className="facts"><div><dt>Place</dt><dd>{j.place}</dd></div><div><dt>Council</dt><dd>{council(places, j.council)}</dd></div><div><dt>Department</dt><dd>{departmentName(j.department)}</dd></div><div><dt>Given to</dt><dd>{j.assignee ?? "Nobody yet"}</dd></div>
        <div><dt>Filed</dt><dd>{date(j.created_at, true)}</dd></div><div><dt>People reporting</dt><dd>{j.people}</dd></div>{j.reopened_count > 0 && <div><dt>Reopened</dt><dd>{j.reopened_count}×</dd></div>}
        {j.contact && <div><dt>Filed by</dt><dd>{j.contact.name || "Name not given"}{j.contact.phone && <><br /><a href={`tel:${j.contact.phone}`}>{j.contact.phone}</a></>}</dd></div>}</dl>
        {j.description && <p className="quote">{j.description}</p>}
        {(j.photos?.length ?? 0) > 0 && <PhotoPair photos={j.photos} veil={j.status === "submitted" ? "Not checked yet. Press to look." : undefined} load={(p) => staffRpc<string>("staff_photo", { p_photo: p })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: active ? "Photo appears here when the work is done" : w.noPhoto, close: "Close" }} />}
        <div className="spot-map"><Suspense fallback={w.wait}><LiveMap marks={mark} label="Where it is" fit={j.id} /></Suspense></div>
        <a className="btn alt after" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`}><Icon name="pin" />Get directions</a></section>

      <section className="card"><h2>Messages and notes</h2>
        {j.messages.length === 0 && <p className="mute">Nothing written yet.</p>}
        <ol className="chat">{j.messages.map((m, i) => <li key={i} className={m.internal ? "internal" : m.staff ? "mine" : ""}><p>{m.body}</p><span className="small mute">{m.internal && "Internal note · "}{m.staff ? m.name ?? "Staff" : "Citizen"} · {date(m.at, true)}</span></li>)}</ol>
        <form onSubmit={write}>
          {leads && <div className="seg" role="group" aria-label="Who can read this"><button type="button" aria-pressed={!internal} onClick={() => setInternal(false)}>Reply to citizen</button><button type="button" aria-pressed={internal} onClick={() => setInternal(true)}>Internal note</button></div>}
          <label htmlFor="msg">{internal ? "Note for staff only" : "The citizen will read this"}</label><textarea id="msg" rows={3} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} />
          {!internal && <select className="after" aria-label="Use a ready reply" value="" onChange={(e) => setText(e.target.value)}><option value="">Use a ready reply…</option>{REPLIES.map(([lang, list]) => <optgroup key={lang} label={lang}>{list.map((x) => <option key={x} value={x}>{x}</option>)}</optgroup>)}</select>}
          <button className="after" disabled={busy}>{internal ? "Save note" : "Send reply"}</button></form></section>
      {active && log}
    </div><div>
      {j.status === "assigned" && <section className="card do"><h2>Start the job</h2><button className="wide bigger" disabled={busy} onClick={() => act("start_issue", {})}>Start work</button></section>}
      {giving && <section className={`card${j.status === "assigned" ? "" : " do"}`}><h2>{j.status === "assigned" ? "Give to someone else" : "Accept and assign"}</h2><Choice id="department" label="Department" options={departmentOptions} value={department} set={(v) => setPick((p) => ({ ...p, department: v, person: "" }))} />
        <Choice id="person" label="Field worker" options={crew.map((c) => [c.id, c.name])} value={pick.person} set={set("person")} all="Anyone in the department" />
        <button className="wide bigger" disabled={busy} onClick={() => act("assign_issue", { p_department: department, p_person: pick.person || null })}>Assign</button></section>}
      {j.status === "in_progress" && <section className="card do"><h2>Finish the job</h2>
        {photo && <img className="preview" src={photoUrl(photo)} alt="Your after photo" />}
        <input className="file" type="file" id="after" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="btn alt" htmlFor="after">{photo ? "Change the photo" : "Add after photo"}</label>
        {!photo && <Choice id="nophoto" label="No photo? Say why" options={NO_PHOTO} value={pick.noPhoto} set={set("noPhoto")} />}
        <button className="wide bigger" disabled={busy || !(photo || pick.noPhoto)} onClick={() => act("submit_fix", { p_photo: photo, p_reason: photo ? null : pick.noPhoto })}>Submit as fixed</button></section>}
      {leads && active && <section className="card"><h2>Priority</h2><div className="switch" role="group" aria-label="Priority">{PRIORITIES.map((p) => <button key={p} disabled={busy} aria-pressed={p === j.priority} onClick={() => act("set_priority", { p_priority: p })}>{w[`pr_${p}`]}</button>)}</div><p className="small mute">Changing this moves the due date, counted from the day it was filed or reopened.</p></section>}
      <div className="folds">{["assigned", "in_progress"].includes(j.status) && <details><summary>Held up?</summary><Choice id="blocked" label="Tell the citizen why" options={BLOCKED} value={pick.blocked} set={set("blocked")} />
        <button className="alt" disabled={busy || !pick.blocked} onClick={() => act("block_issue", { p_reason: pick.blocked })}>Record the delay</button></details>}
      {leads && j.status === "submitted" && <details><summary>Do not accept</summary><Choice id="reason" label="Why is it not accepted?" options={REJECT} value={pick.reason} set={set("reason")} />
        <button className="danger" disabled={busy || !pick.reason} onClick={() => act("reject_issue", { p_reason: pick.reason })}>Close as not accepted</button></details>}
      {giving && <details><summary>Wrong council?</summary><CouncilChoice id="move" label="Move it to" places={places} value={pick.moveTo} set={set("moveTo")} />
        <button className="alt" disabled={busy || !pick.moveTo || pick.moveTo === j.council} onClick={() => act("transfer_issue", { p_council: pick.moveTo })}>Move the complaint</button></details>}
      {leads && j.photos.length > 0 && <details><summary>Remove a photo</summary><p className="small">For faces, number plates or unsuitable pictures. The photo is deleted for good, and the log shows who removed it.</p>
        <Choice id="gone" label="Which photo?" options={j.photos.map((p, n) => [p.id, `${n + 1}. ${p.kind === "before" ? "Before" : "After"}`])} value={pick.gone} set={set("gone")} />
        <Choice id="why" label="Why?" options={REMOVE} value={pick.why} set={set("why")} />
        <button className="danger" disabled={busy || !pick.gone || !pick.why} onClick={() => { if (confirm("Delete this photo for good?")) void act("remove_photo", { p_photo: pick.gone, p_reason: pick.why }, true); }}>Delete the photo</button></details>}</div>
      {!active && log}
    </div></div></>;
}
