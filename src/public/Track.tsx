import { useEffect, useState, type FormEvent } from "react";
import { codeOf, rpc, type ErrorCode, type Progress, type Report } from "../api.ts";
import type { Words } from "../i18n.ts";
import { Icon, Tile } from "../icons.tsx";
import { shrinkPhoto } from "../photo.ts";
import { nameOf, usePlaces } from "../places.ts";
import { agoIn, dateIn, PhotoPair, PriorityTag, Skeleton, Title, toast, useLoad } from "../ui.tsx";
import { Finder } from "./Home.tsx";
import type { Page } from "./Site.tsx";

export const isOpen = (s: Report["status"]) => !["closed", "unconfirmed", "rejected", "fix_submitted"].includes(s);

/** Four steps, so anyone can see at a glance how far a complaint has come. */
export function Stages({ status, w }: { status: Report["status"]; w: Words }) {
  if (status === "rejected") return null;
  const at = { submitted: 0, reopened: 0, assigned: 1, in_progress: 2, fix_submitted: 3, closed: 4, unconfirmed: 4 }[status];
  const names = [w.s_submitted, w.s_assigned, w.s_in_progress, status === "unconfirmed" ? w.s_unconfirmed : w.s_closed];
  return <ol className="stages">{names.map((n, i) => <li key={i} className={i < at || at === 4 ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}><span className="dot">{(i < at || at === 4) && <Icon name="check" />}</span>{n}</li>)}</ol>;
}

export function Lookup({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), date = dateIn(lang);
  const { data: r, error, reload } = useLoad(() => (start ? rpc<Progress>("check_ref", { p_ref: start }) : Promise.resolve(null)), start);
  if (!start || error === "not_found") return <><Title>{w.nav_track}</Title><p className="lead">{w.haveRef}</p>{error && <p className="err after" role="alert">{w.noRef}</p>}<div className="after"><Finder w={w} plain /></div><p><a href="#/account">{w.myComplaints}</a></p></>;
  if (!r) return <><Title>{start}</Title>{error ? <><p className="err after" role="alert">{w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <Skeleton label={w.wait} />}</>;
  return <><div className="head"><Tile c={r.category} /><div><Title>{w[r.category]}</Title><span className="mute nums">{r.ref}</span></div><span className={`tag push ${r.status}`}>{w[`s_${r.status}`]}</span></div>
    <section className="card"><Stages status={r.status} w={w} /><p className="after">{w[`nx_${r.status}`]}</p></section>
    <section className="card"><dl className="facts"><Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.priority}><PriorityTag p={r.priority} w={w} /></Fact><Fact name={w.filed}>{date(r.created_at)}</Fact>
      {isOpen(r.status) && <Fact name={w.due}>{date(r.due_at)}</Fact>}<Fact name={w.updated}>{date(r.updated_at, true)}</Fact></dl></section>
    <p className="note blue">{w.refOnly} <a href="#/account">{w.myComplaints}</a></p></>;
}
const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

export function Track({ token, w, lang }: Page & { token: string }) {
  const { places } = usePlaces();
  const { data: r, error, reload } = useLoad(() => rpc<Report>("track_report", { p_token: token }), token);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null), [copied, setCopied] = useState(false), [text, setText] = useState("");
  const date = dateIn(lang), ago = agoIn(lang), byLink = !/^[A-Z]{3,4}-\d+$/.test(token);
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
  async function write(e: FormEvent) { e.preventDefault(); if (text.trim() && await act("send_message", { p_body: text })) setText(""); }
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
  const mine = r.photos.filter((p) => p.kind === "before").length, link = `${location.origin}${location.pathname}#/track/${r.ref}`;
  return <>
    <div className="head"><Tile c={r.category} /><div><Title>{w[r.category]}</Title><span className="mute"><span className="nums">{r.ref}</span> · {ago(r.created_at)}</span></div>
      <div className="push"><PriorityTag p={r.priority} w={w} /><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span></div></div>
    {(problem || error) && <p className="err" role="alert">{w[(problem ?? error)!]}</p>}
    <div className="split"><div>
      {r.status === "fix_submitted" && r.answered && <p className="note ok">{w.answered}</p>}
      {r.status === "fix_submitted" && !r.answered && <div className="note"><h2>{w.ask}</h2><p>{w.nx_fix_submitted}</p><div className="row"><button disabled={busy} onClick={() => act("answer_fix", { p_fixed: true })}><Icon name="check" />{w.yes}</button><button className="danger" disabled={busy} onClick={() => act("answer_fix", { p_fixed: false })}>{w.no}</button></div></div>}
      {r.status === "closed" && r.first && (r.rating ? <p className="note ok">{w.thanks} {w.rated}</p> : <div className="note blue" role="group" aria-label={w.rate}><b>{w.rate}</b><p className="small">{w.rateHelp}</p>
        <div className="stars">{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-label={String(n)} disabled={busy} onClick={() => act("rate_fix", { p_rating: n })}><Icon name="star" /></button>)}</div></div>)}
      <section className="card"><Stages status={r.status} w={w} />{r.status !== "fix_submitted" && <p className="after"><b>{w.nextT}:</b> {w[`nx_${r.status}`]}</p>}{open && new Date(r.due_at) < new Date() && <p className="bad"><b>{w.late}</b></p>}</section>
      <section className="card">{r.description && <p className="quote">{r.description}</p>}
        <PhotoPair photos={r.photos} load={(id) => rpc<string>("report_photo", { p_token: token, p_photo: id })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: open ? w.afterWait : w.noPhoto, close: w.close }} />
        {r.first && open && mine < 3 && <><input className="file" type="file" id="extra" accept="image/*" disabled={busy} onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} /><label className="btn alt after" htmlFor="extra"><Icon name="camera" />{mine ? w.addPhoto : w.take}</label></>}</section>
      {r.first && (writable || r.messages.length > 0) && <section className="card"><h2>{w.messages}</h2>
        <ol className="chat">{r.messages.map((m, i) => <li key={i} className={m.staff ? "" : "mine"}><p>{m.body}</p><span className="small mute">{m.staff ? w.council : w.you} · {date(m.at, true)}</span></li>)}</ol>
        {writable && <form onSubmit={write}><label htmlFor="msg">{w.msg}</label><textarea id="msg" rows={2} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} /><button className="after" disabled={busy}>{w.msgSend}</button></form>}</section>}
    </div><div>
      <section className="card"><dl className="facts one">{open && <Fact name={w.due}>{date(r.due_at)}</Fact>}{r.place && <Fact name={w.place}>{r.place}</Fact>}<Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.department}>{w[`d_${r.department}`]}</Fact><Fact name={w.people}>{r.people}</Fact></dl>
        <a className="btn alt wide" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${w[r.category]}, ${r.ref}: ${link}`)}`}><Icon name="share" />{w.share}</a></section>
      {byLink && <section className="card"><p>{w.keep}</p><button className="alt" onClick={copy}>{copied ? w.copied : w.copy}</button></section>}
      <section className="card"><h2>{w.updates}</h2>
        <ol className="time">{[...r.events].reverse().map((e, i) => { const n = note(e.kind, e.note); return <li key={i}><b>{w[`e_${e.kind}`]}</b>{n && <div>{n}</div>}<div className="small mute">{date(e.at, true)}</div></li>; })}</ol></section>
    </div></div>
  </>;
  function note(kind: string, n: string | null) {
    if (!n) return "";
    if (kind === "transferred") return nameOf(places, n, w, lang);
    return w[`${kind === "assigned" ? "d_" : kind === "priority" ? "pr_" : "n_"}${n}` as keyof Words] ?? "";
  }
}
