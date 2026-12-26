import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { COUNCIL, codeOf, rpc, type Category, type Council, type ErrorCode, type Nearby, type Report } from "../api.ts";
import { firstLanguage, LANGUAGES, words, type Language, type Words } from "../i18n.ts";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { PhotoPair, Title, useLoad } from "../ui.tsx";
import { inside, type Point } from "./area.ts";

const MapPicker = lazy(() => import("./MapPicker.tsx"));
type Saved = { token: string; ref: string; category: Category };
const MINE = "civicconnect.reports";
const mine = (): Saved[] => { try { return JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch { return []; } };
const remember = (r: Saved) => { try { localStorage.setItem(MINE, JSON.stringify([r, ...mine().filter((x) => x.token !== r.token)].slice(0, 50))); } catch { /* the page still shows the link */ } };
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

export function Resident({ path }: { path: string }) {
  const [lang, setLang] = useState<Language>(firstLanguage);
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem("civicconnect.lang", lang); } catch { /* private mode */ } }, [lang]);
  const w = words[lang], token = path.match(/^\/t\/(.+)$/)?.[1];
  return <>
    <header><div className="bar"><a className="brand" href="#/">CivicConnect</a>
      <div className="langs" role="group" aria-label="Language">{LANGUAGES.map(([code, name]) =>
        <button key={code} lang={code} className={code === lang ? "" : "alt"} aria-pressed={code === lang} onClick={() => setLang(code)}>{name}</button>)}</div></div></header>
    <main className="narrow">
      {path === "/report" ? <Form w={w} /> : token ? <Track key={token} token={token} w={w} lang={lang} /> : <Home w={w} />}
      <footer>{w.trial} <a href="#/staff">{w.staff}</a></footer>
    </main>
  </>;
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

function Form({ w }: { w: Words }) {
  const council = useLoad(() => rpc<Council>("get_council", { p_council: COUNCIL }), "council");
  // One token for the whole form: sending twice still makes one report.
  const [token] = useState(newToken);
  const [category, setCategory] = useState<Category | null>(null);
  const [point, setPoint] = useState<Point | null>(null);
  const [place, setPlace] = useState(""), [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<string | null>(null), [near, setNear] = useState<Nearby[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [mapNote, setMapNote] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "center" }); }, [error]);

  // Only a helpful extra: if this check fails, the form carries on without it.
  useEffect(() => {
    setNear([]);
    if (!point) return;
    let current = true;
    rpc<Nearby[]>("nearby_issues", { p_council: COUNCIL, p_lat: point.lat, p_lng: point.lng }).then((found) => { if (current) setNear(found); }, () => {});
    return () => { current = false; };
  }, [point]);
  async function join(n: Nearby) {
    setError(""); setBusy("sending");
    try {
      const r = await rpc<{ ref: string; category: Category }>("join_report", { p_council: COUNCIL, p_token: token, p_issue: n.id });
      remember({ token, ...r });
      location.replace(`#/t/${token}`);
    } catch (e) { setBusy(""); if (codeOf(e) === "changed") setNear((list) => list.filter((x) => x.id !== n.id)); setError(w[codeOf(e)]); }
  }
  function pick(p: Point) {
    if (council.data && !inside(council.data, p)) return setMapNote(w.outside_area);
    setMapNote(""); setPoint(p);
  }
  function locate() {
    const failed = () => { setBusy(""); setMapNote(w.noLocation); };
    if (!navigator.geolocation) return failed();
    setBusy("locating");
    navigator.geolocation.getCurrentPosition((p) => { setBusy(""); pick({ lat: p.coords.latitude, lng: p.coords.longitude }); }, failed, { enableHighAccuracy: true, timeout: 15_000 });
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setError(""); setBusy("photo");
    try { setPhoto(await shrinkPhoto(file)); } catch { setError(w.bad_photo); }
    setBusy("");
  }
  async function send() {
    if (!category || !point || !place.trim() || !photo) return setError(w.need);
    setError(""); setBusy("sending");
    try {
      const { ref } = await rpc<{ ref: string }>("create_report", { p_council: COUNCIL, p_token: token, p_category: category, p_lat: point.lat, p_lng: point.lng, p_place: place, p_description: description, p_photo: photo });
      remember({ token, ref, category });
      location.replace(`#/t/${token}`);
    } catch (e) { setBusy(""); setError(w[codeOf(e)]); }
  }

  return <>
    <a className="back" href="#/">← {w.back}</a><Title>{w.start}</Title>
    {council.error && !council.data && <p className="err" role="alert">{w[council.error]} <button className="alt" onClick={council.reload}>{w.retry}</button></p>}
    <fieldset><legend>{w.type}</legend>{(council.data?.categories ?? []).map((c) =>
      <label className="choice" key={c}><input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />{w[c]}</label>)}</fieldset>
    <div className="lab">{w.where}</div><p className="small mute">{w.tap}</p>
    <button className="alt" disabled={busy === "locating"} onClick={locate}>{busy === "locating" ? w.wait : w.locate}</button>
    <p className="small warn" role="status">{mapNote}</p>
    <div className="mapbox">{council.data && <Suspense fallback={w.wait}><MapPicker council={council.data} value={point} onPick={pick} label={w.tap} /></Suspense>}</div>
    {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
      {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
      <p className="small">{w.nearNo}</p></div>}
    <label htmlFor="place">{w.place}</label><input id="place" maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" />
    <div className="lab">{w.photo}</div>
    {photo && <img className="preview" src={photoUrl(photo)} alt={w.yourPhoto} />}
    <input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
    <label className="btn alt" htmlFor="photo">{busy === "photo" ? w.wait : photo ? w.change : w.take}</label>
    <p className="small mute">{w.warn}</p>
    <label htmlFor="more">{w.desc}</label><textarea id="more" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
    <p ref={alert} className="err" role="alert">{error}</p>
    <button className="wide" disabled={busy !== "" || !council.data} onClick={send}>{busy === "sending" ? w.sending : w.send}</button>
    <p className="small mute">{w.privacy}</p>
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
    <PhotoPair photos={r.photos} load={(id) => rpc<string>("report_photo", { p_token: token, p_photo: id })} words={{ before: w.before, after: w.after, wait: w.afterWait }} />
    {r.status === "fix_submitted" && r.answered && <p className="note">{w.answered}</p>}
    {r.status === "fix_submitted" && !r.answered && <div className="note"><b>{w.ask}</b><div className="row"><button disabled={busy} onClick={() => answer(true)}>{w.yes}</button><button className="danger" disabled={busy} onClick={() => answer(false)}>{w.no}</button></div></div>}
    {r.status === "closed" && <p>{w.thanks}</p>}
    <div className="keep"><p>{w.keep}</p><button className="alt" onClick={copy}>{copied ? w.copied : w.copy}</button></div>
    <h2>{w.updates}</h2>
    <ol className="time">{[...r.events].reverse().map((e, i) => <li key={i}><b>{w[`e_${e.kind}`]}</b>{e.note && e.kind !== "assigned" && <div>{w[`n_${e.note}` as keyof Words] ?? ""}</div>}<div className="small mute">{date(e.at, true)}</div></li>)}</ol>
  </>;
}
