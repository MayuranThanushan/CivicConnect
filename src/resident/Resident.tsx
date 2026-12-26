import { useEffect, useState } from "react";
import { codeOf, rpc, type ErrorCode, type Report } from "../api.ts";
import { firstLanguage, LANGUAGES, words, type Language, type Words } from "../i18n.ts";
import { PhotoPair, Title, useLoad } from "../ui.tsx";
import { Form } from "./Form.tsx";
import { mine } from "./saved.ts";

export function Resident({ path }: { path: string }) {
  const [lang, setLang] = useState<Language>(firstLanguage);
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem("civicconnect.lang", lang); } catch { /* private mode */ } }, [lang]);
  const w = words[lang], token = path.match(/^\/t\/(.+)$/)?.[1];
  return <>
    <header><div className="bar"><a className="brand" href="#/">CivicConnect</a>
      <div className="langs" role="group" aria-label="Language">{LANGUAGES.map(([code, name]) =>
        <button key={code} lang={code} className={code === lang ? "" : "alt"} aria-pressed={code === lang} onClick={() => setLang(code)}>{name}</button>)}</div></div></header>
    <main className="narrow">
      {path === "/privacy" ? <Privacy w={w} /> : /^\/report(\/|$)/.test(path) ? <Form key={path} w={w} start={place(path)} /> : token ? <Track key={token} token={token} w={w} lang={lang} /> : <Home w={w} />}
      <footer>{w.trial}<br /><a href="#/privacy">{w.privacyLink}</a> · <a href="#/staff">{w.staff}</a></footer>
    </main>
  </>;
}

/** A place from a poster link such as #/report/6.87470,79.86060 */
function place(path: string) {
  const m = path.match(/^\/report\/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : undefined;
}

function Privacy({ w }: { w: Words }) {
  const email: string = import.meta.env.VITE_CONTACT_EMAIL ?? "";
  return <><a className="back" href="#/">← {w.back}</a><Title>{w.p_title}</Title>
    <p>{w.p1}</p><p>{w.p2}</p><p>{w.p3}</p><p>{w.p4}</p><p>{w.p5}</p><p>{w.p6} {email && <a href={`mailto:${email}`}>{email}</a>}</p></>;
}

function Home({ w }: { w: Words }) {
  const list = mine();
  return <>
    <Title>{w.lead}</Title><p className="mute">{w.sub}</p>
    <a className="btn wide" href="#/report">{w.start}</a>
    <h2>{w.mine}</h2>
    {list.length === 0 && <p className="mute">{w.none}</p>}
    {list.map((r) => <a className="issue" key={r.token} href={`#/t/${r.token}`}><b>{w[r.category]}</b><span className="small mute">{r.ref}</span></a>)}
  </>;
}

function Track({ token, w, lang }: { token: string; w: Words; lang: Language }) {
  const { data: r, error, reload } = useLoad(() => rpc<Report>("track_report", { p_token: token }), token);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<ErrorCode | null>(null), [copied, setCopied] = useState(false);
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") void reload(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [reload]);
  const date = (iso: string, time = false) => new Intl.DateTimeFormat({ en: "en-GB", si: "si-LK", ta: "ta-LK" }[lang], { timeZone: "Asia/Colombo", dateStyle: "medium", ...(time ? { timeStyle: "short" } : {}) }).format(new Date(iso));
  async function answer(fixed: boolean) {
    setBusy(true); setProblem(null);
    try { await rpc("answer_fix", { p_token: token, p_fixed: fixed }); } catch (e) { setProblem(codeOf(e)); }
    await reload(); setBusy(false);
  }
  async function rate(n: number) {
    setBusy(true); setProblem(null);
    try { await rpc("rate_fix", { p_token: token, p_rating: n }); } catch (e) { setProblem(codeOf(e)); }
    await reload(); setBusy(false);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { prompt(w.keep, location.href); }
  }
  const back = <a className="back" href="#/">← {w.back}</a>;
  if (!r) return <>{back}{error ? <><p className="err" role="alert">{error === "not_found" ? w.badLink : w[error]}</p><button className="alt" onClick={reload}>{w.retry}</button></> : <p>{w.wait}</p>}</>;
  const open = !["closed", "unconfirmed", "rejected", "fix_submitted"].includes(r.status);
  return <>{back}
    <Title>{w[r.category]}</Title>
    <p><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span> <span className="mute">{r.ref}</span></p>
    <p>{r.place && <>{r.place}<br /></>}{r.description && <>{r.description}<br /></>}<span className="mute">{w.people}: {r.people}{open && <><br />{w.due}: {date(r.due_at)}</>}</span></p>
    {open && new Date(r.due_at) < new Date() && <p className="late-line">{w.late}</p>}
    {(problem || error) && <p className="err" role="alert">{w[(problem ?? error)!]}</p>}
    <PhotoPair photos={r.photos} load={(id) => rpc<string>("report_photo", { p_token: token, p_photo: id })} words={{ before: w.before, after: w.after, none: w.noPhoto, wait: open ? w.afterWait : w.noPhoto }} />
    {r.status === "fix_submitted" && r.answered && <p className="note">{w.answered}</p>}
    {r.status === "fix_submitted" && !r.answered && <div className="note"><b>{w.ask}</b><div className="row"><button disabled={busy} onClick={() => answer(true)}>{w.yes}</button><button className="danger" disabled={busy} onClick={() => answer(false)}>{w.no}</button></div></div>}
    {r.status === "closed" && <p>{w.thanks}</p>}
    {r.status === "closed" && r.first && (r.rating ? <p className="mute">{w.rated}</p> : <div className="note" role="group" aria-label={w.rate}><b>{w.rate}</b><p className="small">{w.rateHelp}</p>
      <div className="row">{[1, 2, 3, 4, 5].map((n) => <button key={n} className="alt" disabled={busy} onClick={() => rate(n)}>{n}</button>)}</div></div>)}
    <div className="keep"><p>{w.keep}</p><button className="alt" onClick={copy}>{copied ? w.copied : w.copy}</button></div>
    <h2>{w.updates}</h2>
    <ol className="time">{[...r.events].reverse().map((e, i) => <li key={i}><b>{w[`e_${e.kind}`]}</b>{e.note && e.kind !== "assigned" && <div>{w[`n_${e.note}` as keyof Words] ?? ""}</div>}<div className="small mute">{date(e.at, true)}</div></li>)}</ol>
  </>;
}
