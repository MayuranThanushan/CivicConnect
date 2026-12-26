import { useEffect, useState, type FormEvent } from "react";
import { codeOf, rpc, type ErrorCode, type Progress, type Report } from "../api.ts";
import type { Language, Words } from "../i18n.ts";
import { nameOf, usePlaces } from "../places.ts";
import { PhotoPair, PriorityTag, Title, useLoad } from "../ui.tsx";
import { Finder } from "./Home.tsx";
import type { Page } from "./Site.tsx";

export const dateIn = (lang: Language) => (iso: string, time = false) =>
  new Intl.DateTimeFormat({ en: "en-GB", si: "si-LK", ta: "ta-LK" }[lang], { timeZone: "Asia/Colombo", dateStyle: "medium", ...(time ? { timeStyle: "short" } : {}) }).format(new Date(iso));
export const isOpen = (s: Report["status"]) => !["closed", "unconfirmed", "rejected", "fix_submitted"].includes(s);

/** Four steps, so anyone can see at a glance how far a complaint has come. */
function Stages({ status, w }: { status: Report["status"]; w: Words }) {
  if (status === "rejected") return null;
  const at = { submitted: 0, reopened: 0, assigned: 1, in_progress: 2, fix_submitted: 3, closed: 4, unconfirmed: 4 }[status];
  const names = [w.s_submitted, w.s_assigned, w.s_in_progress, status === "unconfirmed" ? w.s_unconfirmed : w.s_closed];
  return <ol className="stages">{names.map((n, i) => <li key={i} className={i < at || at === 4 ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>{n}</li>)}</ol>;
}

export function Lookup({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), date = dateIn(lang);
  const { data: r, error, reload } = useLoad(() => (start ? rpc<Progress>("check_ref", { p_ref: start }) : Promise.resolve(null)), start);
  if (!start || error === "not_found") return <><Title>{w.nav_track}</Title>{error && <p className="err" role="alert">{w.noRef}</p>}<Finder w={w} /></>;
  if (!r) return <><Title>{start}</Title>{error ? <><p className="err" role="alert">{w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <p>{w.wait}</p>}</>;
  return <><Title>{w[r.category]}</Title><p><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span> <span className="mute">{r.ref}</span></p>
    <Stages status={r.status} w={w} />
    <dl className="facts"><Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.priority}><PriorityTag p={r.priority} w={w} /></Fact><Fact name={w.filed}>{date(r.created_at)}</Fact>
      {isOpen(r.status) && <Fact name={w.due}>{date(r.due_at)}</Fact>}<Fact name={w.updated}>{date(r.updated_at, true)}</Fact></dl>
    <p className="note">{w.refOnly}</p><p><a href="#/account">{w.myComplaints}</a></p></>;
}
const Fact = ({ name, children }: { name: string; children: React.ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

export function Track({ token, w, lang }: Page & { token: string }) {
  const { places } = usePlaces();
  const { data: r, error, reload } = useLoad(() => rpc<Report>("track_report", { p_token: token }), token);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null), [copied, setCopied] = useState(false), [text, setText] = useState("");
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
  async function write(e: FormEvent) { e.preventDefault(); if (text.trim() && await act("send_message", { p_body: text })) setText(""); }
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { prompt(w.keep, location.href); }
  }
  if (!r) return error ? <><Title>{w.nav_track}</Title><p className="err" role="alert">{error === "not_found" ? w.badLink : w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <p>{w.wait}</p>;
  const open = isOpen(r.status), writable = open || r.status === "fix_submitted";
  return <>
    <Title>{w[r.category]}</Title>
    <p><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span> <PriorityTag p={r.priority} w={w} /> <span className="mute">{r.ref}</span></p>
    {(problem || error) && <p className="err" role="alert">{w[(problem ?? error)!]}</p>}
    {r.status === "fix_submitted" && r.answered && <p className="note">{w.answered}</p>}
    {r.status === "fix_submitted" && !r.answered && <div className="note"><b>{w.ask}</b><div className="row"><button disabled={busy} onClick={() => act("answer_fix", { p_fixed: true })}>{w.yes}</button><button className="danger" disabled={busy} onClick={() => act("answer_fix", { p_fixed: false })}>{w.no}</button></div></div>}
    {r.status === "closed" && r.first && (r.rating ? <p className="note ok">{w.thanks} {w.rated}</p> : <div className="note" role="group" aria-label={w.rate}><b>{w.rate}</b><p className="small">{w.rateHelp}</p>
      <div className="row">{[1, 2, 3, 4, 5].map((n) => <button key={n} className="alt" disabled={busy} onClick={() => act("rate_fix", { p_rating: n })}>{n}</button>)}</div></div>)}
    <Stages status={r.status} w={w} />
    {open && new Date(r.due_at) < new Date() && <p className="late-line">{w.late}</p>}
    <dl className="facts">{r.place && <Fact name={w.place}>{r.place}</Fact>}<Fact name={w.council}>{nameOf(places, r.council, w, lang)}</Fact><Fact name={w.department}>{w[`d_${r.department}`]}</Fact>
      {open && <Fact name={w.due}>{date(r.due_at)}</Fact>}<Fact name={w.people}>{r.people}</Fact></dl>
    {r.description && <p className="quote">{r.description}</p>}
    <PhotoPair photos={r.photos} load={(id) => rpc<string>("report_photo", { p_token: token, p_photo: id })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: open ? w.afterWait : w.noPhoto }} />
    {byLink && <div className="keep"><p>{w.keep}</p><button className="alt" onClick={copy}>{copied ? w.copied : w.copy}</button></div>}
    {r.first && (writable || r.messages.length > 0) && <section><h2>{w.messages}</h2>
      <ol className="chat">{r.messages.map((m, i) => <li key={i} className={m.staff ? "" : "mine"}><p>{m.body}</p><span className="small mute">{m.staff ? w.council : w.you} · {date(m.at, true)}</span></li>)}</ol>
      {writable && <form onSubmit={write}><label htmlFor="msg">{w.msg}</label><textarea id="msg" rows={2} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} /><button className="alt after" disabled={busy}>{w.msgSend}</button></form>}</section>}
    <h2>{w.updates}</h2>
    <ol className="time">{[...r.events].reverse().map((e, i) => { const n = note(e.kind, e.note); return <li key={i}><b>{w[`e_${e.kind}`]}</b>{n && <div>{n}</div>}<div className="small mute">{date(e.at, true)}</div></li>; })}</ol>
  </>;
  function note(kind: string, n: string | null) {
    if (!n) return "";
    if (kind === "transferred") return nameOf(places, n, w, lang);
    return w[`${kind === "assigned" ? "d_" : kind === "priority" ? "pr_" : "n_"}${n}` as keyof Words] ?? "";
  }
}
