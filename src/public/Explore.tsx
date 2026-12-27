import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, codeOf, rpc, type Category, type Places, type Progress, type Spot } from "../api.ts";
import { districtAt } from "../check.ts";
import { Icon, Tile } from "../icons.tsx";
import { findMe, metres, nameOf, placeName, refusedLocation, usePlaces, type Point } from "../places.ts";
import { agoIn, dayIn, Safe, Skeleton, Title, toast, useLoad } from "../ui.tsx";
import { mine, newToken, remember } from "./saved.ts";
import type { Page } from "./Site.tsx";
import { isLive } from "./rank.ts";
import { Road, Steps } from "./Track.tsx";

const LiveMap = lazy(() => import("./LiveMap.tsx"));
const OPEN = "#f86308", FIXED = "#128a60", SOME = 40;

export function Explore({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), ago = agoIn(lang), body = useRef<HTMLDivElement>(null);
  const [district, setDistrict] = useState(start), [category, setCategory] = useState(""), [state, setState] = useState("");
  const [picked, setPicked] = useState<string | null>(null), [show, setShow] = useState("map"), [busy, setBusy] = useState(false), [here, setHere] = useState<Point | null>(null), [finding, setFinding] = useState(false);
  // Which reports the map shows now (null until it says), how many are listed, and how often "show everything" was pressed.
  const [view, setView] = useState<string[] | null>(null), [most, setMost] = useState(SOME), [again, setAgain] = useState(0);
  const args = { p_district: district || null, p_category: category || null, p_state: state || null }, key = JSON.stringify(args);
  const { data, error, reload } = useLoad(() => rpc<Spot[]>("public_issues", args), key);
  const marks = useMemo(() => (data ?? []).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, colour: isLive(s.status) ? OPEN : FIXED, size: Math.min(13, 7 + s.people), title: `${w[s.category]}, ${s.ref}` })), [data, w]);
  const one = data?.find((s) => s.id === picked);
  const list = useMemo(() => {
    const seen = view && new Set(view), rows = (data ?? []).filter((s) => !seen || seen.has(s.id));
    return here ? rows.sort((a, b) => metres(here, a) - metres(here, b)) : rows;
  }, [data, view, here]);

  const filter = (set: (v: string) => void) => (v: string) => { set(v); setPicked(null); setView(null); setMost(SOME); };
  function close() { const id = picked; setPicked(null); requestAnimationFrame(() => body.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus()); }
  async function nearMe() {
    setFinding(true);
    try { const p = await findMe(150); if (!districtAt(p)) toast(w.farAway); else { setPicked(null); setHere(p); } } catch (e) { toast(refusedLocation(e) ? w.locOff : w.noPlace); }
    setFinding(false);
  }
  async function join(s: Spot) {
    setBusy(true);
    const token = newToken();
    try { const r = await rpc<{ ref: string; category: Category }>("join_report", { p_token: token, p_issue: s.id }); remember({ token, ...r }); toast(w.sent.replace("{0}", r.ref)); location.hash = `#/t/${token}`; }
    catch (e) { toast(w[codeOf(e)]); setBusy(false); void reload(); }
  }
  const away = (s: Spot) => { if (!here) return ago(s.created_at); const m = metres(here, s); return m < 950 ? `${Math.max(100, Math.round(m / 100) * 100)} ${w.metres}` : w.kmAway.replace("{0}", (m / 1000).toFixed(m < 9500 ? 1 : 0)); };

  return <div className="explore" data-show={show}>
    <div className="side">
      <div className="ask"><Title>{w.map_t}</Title><p className="small mute">{w.map_p}</p>
        <div className="seg" role="group" aria-label={w.state}>{[["", w.all], ["open", w.f_open, OPEN], ["fixed", w.f_fixed, FIXED]].map(([k, n, c]) => <button key={k} aria-pressed={state === k} onClick={() => filter(setState)(k!)}>{c && <i style={{ background: c }} />}{n}</button>)}</div>
        <div className="picks"><label className="hidden" htmlFor="x-district">{w.district}</label><select id="x-district" value={district} onChange={(e) => filter(setDistrict)(e.target.value)}><option value="">{w.country}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select>
          <label className="hidden" htmlFor="x-category">{w.problem}</label><select id="x-category" value={category} onChange={(e) => filter(setCategory)(e.target.value)}><option value="">{w.allKinds}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{w[c]}</option>)}</select></div></div>
      <div className="found" ref={body}>
        {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
        {!data && !error && <Skeleton label={w.wait} />}
        {one ? <Picked key={one.id} s={one} w={w} lang={lang} places={places} council={nameOf(places, one.council, w, lang)} busy={busy} onClose={close} onJoin={() => join(one)} /> : data && <>
          <div className="row"><b className="nums" role="status">{list.length === data.length ? w.found.replace("{0}", String(data.length)) : w.inView.replace("{0}", String(list.length)).replace("{1}", String(data.length))}</b>{data.length > 0 && <button className="alt only-small push" onClick={() => setShow(show === "map" ? "list" : "map")}><Icon name={show === "map" ? "list" : "map"} />{show === "map" ? w.asList : w.asMap}</button>}</div>
          {!data.length && <div className="none"><p>{w.noneHere}</p><a className="btn go" href="#/report">{w.nav_report}</a></div>}
          {data.length > 0 && !list.length && <div className="none"><p>{w.offView}</p><button className="alt" onClick={() => setAgain(again + 1)}>{w.showAll}</button></div>}
          <ul>{list.slice(0, most).map((s) => <li key={s.id}><button className="issue" data-id={s.id} onClick={() => { setPicked(s.id); setShow("map"); }}><Tile c={s.category} /><span><b>{w[s.category]}</b><span className="small mute">{nameOf(places, s.council, w, lang)}</span><span className="small mute at"><i style={{ background: isLive(s.status) ? OPEN : FIXED }} />{isLive(s.status) ? w.f_open : w.f_fixed} · {away(s)}</span></span></button></li>)}
            {list.length > most && <li><button className="alt wide" onClick={() => setMost(most + SOME)}>{w.more}</button></li>}</ul></>}
      </div></div>
    <div className="canvas"><Safe w={w}><Suspense fallback={<span className="blank">{w.wait}</span>}><LiveMap marks={marks} selected={picked} onPick={(id) => { setPicked(id); setShow("map"); }} label={w.map_t} fit={key + again} group={w.found} panel here={here} onView={(ids) => setView((v) => (v?.join() === ids.join() ? v : ids))} /></Suspense></Safe>
      <button className="near-me" disabled={finding} onClick={() => void nearMe()}><Icon name="locate" /><span>{finding ? w.wait : w.nearMe}</span></button></div></div>;
}

/** The chosen report: how far it has come, where it is, and the two things a passer-by can do. Its history opens here, so the map stays. */
function Picked({ s, w, lang, places, council, busy, onClose, onJoin }: Page & { s: Spot; places: Places | null; council: string; busy: boolean; onClose: () => void; onJoin: () => void }) {
  const ago = agoIn(lang), live = isLive(s.status), late = live && new Date(s.due_at) < new Date(), back = useRef<HTMLButtonElement>(null), [open, setOpen] = useState(false), steps = useRef<HTMLDivElement>(null);
  const { data, error, reload } = useLoad(() => (open ? rpc<Progress>("check_ref", { p_ref: s.ref }) : Promise.resolve(null)), s.ref + open);
  useEffect(() => { if (data) steps.current?.scrollIntoView({ block: "nearest" }); }, [data]);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  // Already reported or joined from this phone: open that one instead of counting the same person twice.
  const own = mine().find((r) => r.ref === s.ref);
  const next = live ? !late && w.fixBy.replace("{0}", dayIn(lang)(s.due_at)) : s.fixed_at && `${w.f_fixed} ${ago(s.fixed_at)}`;
  return <section className={`spot${live ? "" : " done"}`} aria-label={`${w[s.category]}, ${s.ref}`} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
    <div className="spot-top"><button ref={back} className="round" aria-label={w.back} onClick={onClose}><Icon name="left" /></button><b>{w[s.category]}</b><span className="nums small">{s.ref}</span></div>
    <p className="big">{s.status === "fix_submitted" ? w.e_fix_submitted : w[`b_${s.status}`]}</p><Road status={s.status} />
    <p><b>{council}</b><br />{w.filed} {ago(s.created_at)}{next && ` · ${next}`}{s.people > 1 && <><br />{w.people}: {s.people}</>}</p>
    {late && <p className="late-line"><b>{w.late}</b></p>}
    <div className="row">{live && !own && <button disabled={busy} onClick={onJoin}>{w.meToo}</button>}<button className="line" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? w.hideSteps : w.follow}</button>{own && <a href={`#/t/${own.token}`}>{w.openMine}</a>}</div>
    {open && <div className="history" ref={steps}>{data ? <Steps events={data.events} w={w} lang={lang} places={places} /> : error ? <p role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p> : <Skeleton label={w.wait} />}</div>}</section>;
}
