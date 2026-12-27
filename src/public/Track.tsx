import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { codeOf, rpc, type ErrorCode, type LogEntry, type Places, type Progress, type Report } from "../api.ts";
import { badText } from "../check.ts";
import type { Words } from "../i18n.ts";
import { Icon, Tile } from "../icons.tsx";
import { shrinkPhoto } from "../photo.ts";
import { nameOf, usePlaces } from "../places.ts";
import { dateIn, dayIn, PhotoPair, Safe, Skeleton, Title, toast, useLoad } from "../ui.tsx";
import { Board } from "../sign.tsx";
import { Finder } from "./Home.tsx";
import { mine } from "./saved.ts";
import type { Page } from "./Site.tsx";

const MyVoice = lazy(() => import("./Voice.tsx").then((m) => ({ default: m.MyVoice })));
export const isOpen = (s: Report["status"]) => !["closed", "unconfirmed", "rejected", "fix_submitted"].includes(s);

const step = (s: Report["status"]) => ({ submitted: 0, reopened: 0, assigned: 1, in_progress: 2, fix_submitted: 3, closed: 4, unconfirmed: 4, rejected: 0 })[s];
/** The four steps as a short piece of road, for lists. */
export const Road = ({ status }: { status: Report["status"] }) => status === "rejected" ? null : <span className="road" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i < step(status) ? "done" : i === step(status) ? "now" : ""} />)}</span>;
/** Four steps with names, so anyone can see at a glance how far a report has come. */
function Stages({ status, w }: { status: Report["status"]; w: Words }) {
  if (status === "rejected") return null;
  const at = step(status), names = [w.s_submitted, w.s_assigned, w.s_in_progress, status === "unconfirmed" ? w.s_unconfirmed : w.s_closed];
  return <ol className="stages">{names.map((n, i) => <li key={i} className={i < at || at === 4 ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span className="dot">{(i < at || at === 4) && <Icon name="check" />}</span>{n}</li>)}</ol>;
}
/** Everything that has happened, newest first. */
export function Steps({ events, w, lang, places }: Page & { events: LogEntry[]; places: Places | null }) {
  const date = dateIn(lang);
  const note = (kind: string, n: string | null) => !n ? "" : ["merged", "grouped"].includes(kind) ? n : kind === "transferred" ? nameOf(places, n, w, lang) : w[`${kind === "assigned" ? "d_" : kind === "priority" ? "pr_" : "n_"}${n}` as keyof Words] ?? "";
  return <ol className="time">{[...events].reverse().map((e, i) => { const n = note(e.kind, e.note); return <li key={i}><b>{w[`e_${e.kind}`]}</b>{n && <div>{n}</div>}<div className="small mute">{date(e.at, true)}</div></li>; })}</ol>;
}
/** One block of colour that answers the only question people come with: where is it now? */
function State({ r, w, lang, children }: Page & { r: Progress; children?: React.ReactNode }) {
  const day = dayIn(lang), late = isOpen(r.status) && new Date(r.due_at) < new Date();
  return <section className={`state is-${r.status}`}><div className="state-top"><Icon name={r.category} /><Title>{w[r.category]}</Title><span className="nums">{r.ref}</span><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span></div>
    <p className="big">{w[`b_${r.status}`]}</p><p className="lead">{w[`nx_${r.status}`]} {isOpen(r.status) && <b className="nowrap">{w.fixBy.replace("{0}", day(r.due_at))}</b>}</p>{late && <p className="late-line"><b>{w.late}</b></p>}
    {children}<Stages status={r.status} w={w} /></section>;
}

export function Lookup({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), date = dateIn(lang);
  const { data: r, error, reload } = useLoad(() => (start ? rpc<Progress>("check_ref", { p_ref: start }) : Promise.resolve(null)), start);
  const here = mine().slice(0, 5);
  if (!start || error === "not_found") return <div className="ask-ref"><section><Title>{w.nav_track}</Title><p className="lead">{w.trackHelp}</p>{error && <p className="err after" role="alert">{w.noRef}</p>}<Finder w={w} plain /><a className="more-link" href="#/account">{w.myComplaints}<Icon name="right" /></a></section>
    {here.length ? <section className="card"><h2>{w.onPhone}</h2><ul className="lines">{here.map((r) => <li key={r.token}><a href={`#/t/${r.token}`}><Tile c={r.category} /><span><b>{w[r.category]}</b><span className="small mute nums">{r.ref}</span></span></a></li>)}</ul></section> : <div className="stand" aria-hidden="true"><Board c="road_damage" top={<><b className="nums">CMB-1024</b><span>{w.example}</span></>} /></div>}</div>;
  if (!r) return <><Title>{start}</Title>{error ? <><p className="err after" role="alert">{w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <Skeleton label={w.wait} />}</>;
  return <><State r={r} w={w} lang={lang} />
    <div className="split"><section className="card"><h2>{w.updates}</h2><Steps events={r.events} w={w} lang={lang} places={places} /></section>
      <div><section className="card"><dl className="facts one"><Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.department}>{w[`d_${r.department}`]}</Fact><Fact name={w.filed}>{date(r.created_at)}</Fact><Fact name={w.people}>{r.people}</Fact></dl></section>
        <p className="note blue">{w.refOnly} <a href="#/account">{w.myComplaints}</a></p></div></div></>;
}
const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

export function Track({ token, w, lang }: Page & { token: string }) {
  const { places } = usePlaces();
  const { data: r, error, reload } = useLoad(() => rpc<Report>("track_report", { p_token: token }), token);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null), [copied, setCopied] = useState(false), [text, setText] = useState(""), [said, setSaid] = useState<ReturnType<typeof badText>>(null);
  const date = dateIn(lang), byLink = !/^[A-Z]{3,4}-\d+$/.test(token);
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [reload]);
  async function act(name: string, args: object) {
    setBusy(true); setProblem(null);
    let ok = true;
    try { await rpc(name, { p_token: token, ...args }); } catch (e) { ok = false; setProblem(codeOf(e)); }
    await reload(); setBusy(false);
    return ok;
  }
  async function write(e: FormEvent) { e.preventDefault(); const bad = badText(text); setSaid(bad); if (!bad && text.trim() && await act("send_message", { p_body: text })) setText(""); }
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { prompt(w.keep, location.href); }
  }
  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true); setProblem(null);
    try { await rpc("add_evidence", { p_token: token, p_photo: await shrinkPhoto(file) }); toast(w.e_photo_added); } catch (e) { setProblem(codeOf(e)); }
    await reload(); setBusy(false);
  }
  if (!r) return error ? <><Title>{w.nav_track}</Title><p className="err" role="alert">{error === "not_found" ? w.badLink : w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <Skeleton label={w.wait} rows={4} />;
  const open = isOpen(r.status), writable = open || r.status === "fix_submitted";
  const spoken = r.events.filter((e) => e.kind === "voice_added" || e.kind === "voice_removed").at(-1)?.kind === "voice_added";
  const mine = r.photos.filter((p) => p.kind === "before").length, link = `${location.origin}${location.pathname}#/track/${r.ref}`;
  return <>
    {(problem || error) && <p className="err" role="alert">{w[(problem ?? error)!]}</p>}
    <State r={{ ...r, updated_at: r.created_at }} w={w} lang={lang}>
      {r.status === "fix_submitted" && (r.answered ? <p><b>{w.answered}</b></p> : <div className="row"><button className="bigger" disabled={busy} onClick={() => act("answer_fix", { p_fixed: true })}><Icon name="check" />{w.yes}</button><button className="line bigger" disabled={busy} onClick={() => act("answer_fix", { p_fixed: false })}>{w.no}</button></div>)}
      {r.status === "closed" && r.first && (r.rating ? <p><b>{w.thanks} {w.rated}</b></p> : <div role="group" aria-label={w.rate}><b>{w.rate}</b><div className="stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={String(n)} disabled={busy} onClick={() => act("rate_fix", { p_rating: n })}><Icon name="star" /></button>)}</div><p className="small">{w.rateHelp}</p></div>)}
    </State>
    <div className="split"><div>
      {(r.description || r.photos.length > 0 || (r.first && (open || spoken))) && <section className="card">{r.description && <p className="said">{r.description}</p>}
        {r.photos.length > 0 && <PhotoPair photos={r.photos} load={(id) => rpc<string>("report_photo", { p_token: token, p_photo: id })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: open ? w.afterWait : w.noPhoto, close: w.close }} />}
        {r.first && open && mine < 3 && <><input className="file" type="file" id="extra" accept="image/*" disabled={busy} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} /><label className="btn alt" htmlFor="extra"><Icon name="camera" />{mine ? w.addPhoto : w.take}</label></>}
        {r.first && (open || spoken) && <Safe w={w}><Suspense><MyVoice key={String(spoken)} w={w} lang={lang} token={token} spoken={spoken} reload={reload} /></Suspense></Safe>}</section>}
      {r.first && (writable || r.messages.length > 0) && <section className="card"><h2>{w.messages}</h2>
        <ol className="chat">{r.messages.map((m, i) => <li key={i} className={m.staff ? "" : "mine"}><p>{m.body}</p><span className="small mute">{m.staff ? w.council : w.you} · {date(m.at, true)}</span></li>)}</ol>
        {writable && <form onSubmit={write}><label htmlFor="msg">{w.msg}</label><textarea id="msg" rows={2} maxLength={1000} required value={text} aria-invalid={Boolean(said)} aria-describedby={said ? "msg-wrong" : undefined} onChange={(e) => { setText(e.target.value); setSaid(null); }} />{said && <p id="msg-wrong" className="wrong" role="alert">{w[said]}</p>}<button className="after" disabled={busy}>{w.msgSend}</button></form>}</section>}
    </div><div>
      <section className="card"><dl className="facts one">{r.place && <Fact name={w.place}>{r.place}</Fact>}<Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.department}>{w[`d_${r.department}`]}</Fact><Fact name={w.people}>{r.people}</Fact></dl>
        <a className="btn alt wide" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${w[r.category]}, ${r.ref}: ${link}`)}`}><Icon name="share" />{w.share}</a></section>
      {byLink && <section className="card"><p>{w.keep}</p><button className="alt" onClick={copy}>{copied ? w.copied : w.copy}</button></section>}
      <section className="card"><h2>{w.updates}</h2>
        <Steps events={r.events} w={w} lang={lang} places={places} /></section>
      {r.first && r.status === "submitted" && r.people === 1 && <button className="alt wide" disabled={busy} onClick={() => { if (confirm(w.withdrawSure)) void act("withdraw_report", {}); }}>{w.withdraw}</button>}
    </div></div>
  </>;
}
