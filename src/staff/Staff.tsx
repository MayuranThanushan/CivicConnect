import { useEffect, useState, type FormEvent } from "react";
import { codeOf, signedIn, signIn, signOut, staffRpc, type ErrorCode, type Job, type JobDetail, type Profile } from "../api.ts";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { PhotoPair, Title, useLoad } from "../ui.tsx";
import { Form } from "../resident/Form.tsx";
import { Results } from "./Results.tsx";
import { TwoStep } from "./TwoStep.tsx";
import { BLOCKED, date, status, w } from "./shared.tsx";

const VIEWS = [["open", "To do"], ["waiting", "Waiting for the resident"], ["closed", "Closed"]] as const;
const NO_PHOTO = [["unsafe", "Not safe to take a photo"], ["dark", "Too dark"], ["no_camera", "No working camera"]];
const REMOVE = [["person", "Shows a person"], ["plate", "Shows a number plate"], ["unsuitable", "Unsuitable"]];
const REJECT = [["not_found", "No garbage found there"], ["not_council", "Not the council's responsibility"], ["unsuitable", "Unsuitable report or photo"]];

export default function Staff({ jobId }: { jobId?: string }) {
  const [inside, setInside] = useState(signedIn);
  useEffect(() => { document.documentElement.lang = "en"; }, []);
  return inside ? <Workspace jobId={jobId} leave={() => setInside(false)} /> : <main className="narrow"><SignIn done={() => setInside(true)} /></main>;
}

function SignIn({ done }: { done: () => void }) {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await signIn(email.trim(), password); done(); } catch (x) { setError(w[codeOf(x)]); setBusy(false); }
  }
  return <form onSubmit={submit}><a className="back" href="#/">← Resident page</a><Title>Staff sign in</Title>
    <label htmlFor="email">Email</label><input id="email" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
    <label htmlFor="password">Password</label><input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
    <p className="err" role="alert">{error}</p><button className="wide" disabled={busy}>Sign in</button>
    {import.meta.env.DEV && !import.meta.env.VITE_SUPABASE_URL && <p className="note small">Local practice accounts: officer@example.test, field.a@example.test, field.b@example.test. Password: local-only</p>}
  </form>;
}

function Workspace({ jobId, leave }: { jobId?: string; leave: () => void }) {
  const me = useLoad(() => staffRpc<Profile>("my_profile"), "me");
  useEffect(() => { if (me.error === "signed_out") leave(); }, [me.error, leave]);
  const out = <button className="alt" onClick={async () => { await signOut(); leave(); }}>Sign out</button>;
  if (me.error === "two_step") return <main className="narrow"><TwoStep done={me.reload} leave={leave} />{out}</main>;
  if (!me.data) return <main className="narrow">{me.error
    ? <><p className="err" role="alert">{me.error === "not_allowed" ? "This account is not on the staff list. Ask your administrator." : w[me.error]}</p><div className="row"><button onClick={me.reload}>Try again</button>{out}</div></>
    : <p>{w.wait}</p>}</main>;
  return <><header><div className="bar"><a className="brand" href="#/staff">CivicConnect</a>{me.data.role !== "field" && <nav><a href="#/staff" aria-current={jobId === "results" ? undefined : "page"}>Jobs</a><a href="#/staff/results" aria-current={jobId === "results" ? "page" : undefined}>Results</a></nav>}
    <span className="small mute">{me.data.name}, {me.data.council}</span>{out}</div></header>
    <main>{jobId === "results" ? <Results leave={leave} /> : jobId === "new" && me.data.role !== "field" ? <div className="narrow"><Form w={w} staff /></div> : jobId ? <Detail key={jobId} id={jobId} me={me.data} leave={leave} /> : <List leave={leave} lead={me.data.role !== "field"} />}</main></>;
}

function List({ leave, lead }: { leave: () => void; lead: boolean }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("open");
  const jobs = useLoad(() => staffRpc<Job[]>("list_issues", { p_view: view }), view);
  useEffect(() => { if (jobs.error === "signed_out") leave(); }, [jobs.error, leave]);
  return <><div className="row"><Title>Garbage jobs</Title>{lead && <a className="btn alt push" href="#/staff/new">New report by phone</a>}</div>
    <div className="row tabs">{VIEWS.map(([k, name]) => <button key={k} className={k === view ? "" : "alt"} aria-pressed={k === view} onClick={() => setView(k)}>{name}</button>)}<button className="alt" onClick={jobs.reload}>Refresh</button></div>
    {jobs.error && <p className="err" role="alert">{w[jobs.error]}</p>}
    {!jobs.data && !jobs.error && <p>{w.wait}</p>}
    {jobs.data?.length === 0 && <p className="mute">Nothing here.</p>}
    <div className="grid">{jobs.data?.map((j) => <a className="issue" key={j.id} href={`#/staff/${j.id}`}><b>{w[j.category]}</b><span>{j.place}</span><span className="small mute">{j.ref} · Due {date(j.due_at)}{j.team && ` · ${j.team}`}{j.people > 1 && ` · ${j.people} people`}</span><span>{status(j)}</span></a>)}</div>
  </>;
}

function Choice({ id, label, options, value, set }: { id: string; label: string; options: string[][]; value: string; set: (v: string) => void }) {
  return <><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => set(e.target.value)}><option value="">Choose</option>{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></>;
}

function Detail({ id, me, leave }: { id: string; me: Profile; leave: () => void }) {
  const { data: j, error, reload } = useLoad(() => staffRpc<JobDetail>("get_issue", { p_id: id }), id);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null);
  const [gone, setGone] = useState(""), [why, setWhy] = useState("");
  const [team, setTeam] = useState(""), [reason, setReason] = useState(""), [blocked, setBlocked] = useState(""), [noPhoto, setNoPhoto] = useState(""), [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { if (error === "signed_out" || problem === "signed_out") leave(); }, [error, problem, leave]);
  const back = <a className="back" href="#/staff">← All jobs</a>;
  if (!j) return <>{back}{error ? <p className="err" role="alert">{error === "not_found" || error === "unknown" ? "This job was not found, or it belongs to another team." : w[error]}</p> : <p>{w.wait}</p>}</>;

  async function act(name: string, args: object) {
    setBusy(true); setProblem(null);
    try { await staffRpc(name, name === "remove_photo" ? args : { p_id: id, ...args }); setPhoto(null); setReason(""); setBlocked(""); setNoPhoto(""); setTeam(""); setGone(""); setWhy(""); }
    catch (e) { setProblem(codeOf(e)); }
    await reload(); setBusy(false);
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem(null); setBusy(true);
    try { setPhoto(await shrinkPhoto(file)); } catch (e) { setProblem(codeOf(e)); }
    setBusy(false);
  }
  const leads = me.role !== "field", chosen = team || String(j.team_id ?? me.teams[0]?.id ?? "");
  return <>{back}<Title>{w[j.category]}</Title><p>{status(j)}</p>
    {(problem || error) && <p className="err" role="alert">{problem === "changed" ? "Someone else updated this job. Here is the latest." : w[(problem ?? error)!]}</p>}
    <div className="split"><div>
      <p><b>{j.place}</b>{j.description && <><br />{j.description}</>}<br /><span className="mute">{j.ref} · Due {date(j.due_at)}{j.team && ` · ${j.team}`}{j.people > 1 && ` · ${j.people} people reported this`}{j.reopened_count > 0 && ` · Reopened ${j.reopened_count}×`}</span></p>
      <a className="btn alt" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${j.lat},${j.lng}`}>Get directions</a>
      <PhotoPair photos={j.photos} load={(p) => staffRpc<string>("staff_photo", { p_photo: p })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: ["closed", "unconfirmed", "rejected", "fix_submitted"].includes(j.status) ? w.noPhoto : "Photo appears here when the work is done" }} />
    </div><div>
      {leads && ["submitted", "reopened", "assigned"].includes(j.status) && <section className="card"><label htmlFor="team">Give this job to</label>
        <select id="team" value={chosen} onChange={(e) => setTeam(e.target.value)}>{me.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button disabled={busy} onClick={() => act("assign_issue", { p_team: Number(chosen) })}>Assign</button></section>}
      {leads && j.status === "submitted" && <section className="card"><Choice id="reason" label="Why is it not accepted?" options={REJECT} value={reason} set={setReason} />
        <button className="danger" disabled={busy || !reason} onClick={() => act("reject_issue", { p_reason: reason })}>Do not accept</button></section>}
      {j.status === "assigned" && <section className="card"><button className="wide" disabled={busy} onClick={() => act("start_issue", {})}>Start work</button></section>}
      {j.status === "in_progress" && <section className="card"><h2>Finish the job</h2>
        {photo && <img className="preview" src={photoUrl(photo)} alt="Your after photo" />}
        <input className="file" type="file" id="after" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="btn alt" htmlFor="after">{photo ? "Change the photo" : "Add after photo"}</label>
        {!photo && <Choice id="nophoto" label="No photo? Say why" options={NO_PHOTO} value={noPhoto} set={setNoPhoto} />}
        <button className="wide" disabled={busy || !(photo || noPhoto)} onClick={() => act("submit_fix", { p_photo: photo, p_reason: photo ? null : noPhoto })}>Submit as fixed</button></section>}
      {["assigned", "in_progress"].includes(j.status) && <section className="card"><Choice id="blocked" label="Delayed? Tell the resident why" options={BLOCKED} value={blocked} set={setBlocked} />
        <button className="alt" disabled={busy || !blocked} onClick={() => act("block_issue", { p_reason: blocked })}>Record the delay</button></section>}
      {leads && j.photos.length > 0 && <details className="card"><summary>Remove a photo</summary><p className="small">For faces, number plates or unsuitable pictures. The photo is deleted for good, and the log shows who removed it.</p>
        <Choice id="gone" label="Which photo?" options={j.photos.map((p, n) => [p.id, `${n + 1}. ${p.kind === "before" ? "Before" : "After"}`])} value={gone} set={setGone} />
        <Choice id="why" label="Why?" options={REMOVE} value={why} set={setWhy} />
        <button className="danger" disabled={busy || !gone || !why} onClick={() => { if (confirm("Delete this photo for good?")) void act("remove_photo", { p_photo: gone, p_reason: why }); }}>Delete the photo</button></details>}
      <h2>Activity log</h2><ol className="time">{[...j.events].reverse().map((e, i) => <li key={i}><b>{LOG[e.kind]}</b>{e.note && <div>{e.kind === "assigned" ? e.note : w[`n_${e.note}` as keyof typeof w]}</div>}<div className="small mute">{date(e.at, true)} · {e.actor ?? (["overdue", "auto_closed", "auto_confirmed"].includes(e.kind) ? "Automatic" : "Resident")}</div></li>)}</ol>
    </div></div></>;
}
const LOG = { submitted: "Report received", assigned: "Assigned", started: "Work started", blocked: "Delayed", fix_submitted: "Submitted as fixed", confirmed: "Fix confirmed", reopened: "Reopened: not fixed", rejected: "Not accepted",
  photo_removed: "Photo removed", overdue: "Late", joined: "Another resident reported this", others_confirmed: "Another resident says it is fixed", auto_closed: "Closed after 7 days without an answer", auto_confirmed: "Closed after 7 days, with a resident's yes" };
