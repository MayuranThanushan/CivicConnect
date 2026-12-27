import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { codeOf, rpc, staffRpc, type Follow, type Places, type StreetView } from "../api.ts";
import { districtAt } from "../check.ts";
import { Icon, Tile } from "../icons.tsx";
import type { Language } from "../i18n.ts";
import { more, type MoreWords } from "../more-words.ts";
import { findMe, guess, nameOf, refusedLocation, usePlaces, type Point } from "../places.ts";
import { agoIn, dateIn, dayIn, Safe, Skeleton, Title, toast, useFresh, useLoad } from "../ui.tsx";
import { LocationHelp, useAllowed, type Trouble } from "./Locate.tsx";
import { PlaceSearch } from "./PlaceSearch.tsx";
import { isLive } from "./rank.ts";
import { areasOf, comingTo } from "./rounds.ts";
import { keepStreet, myStreet } from "./saved.ts";
import { useSignedIn, type Page } from "./Site.tsx";

const LiveMap = lazy(() => import("./LiveMap.tsx"));
const same = (a: Follow, b: Follow) => a.council === b.council && a.lat === b.lat && a.lng === b.lng;
const look = (s: Follow) => rpc<StreetView>("street_view", { p_council: s.council, p_lat: s.lat, p_lng: s.lng, p_radius: s.radius });
/** "Today", "Tomorrow" or the name of the day. */
const when = (n: number, m: MoreWords, lang: Language) => (n === 0 ? m.today : n === 1 ? m.tomorrow : weekday(new Date(Date.now() + n * 86_400_000), lang));
const weekday = (d: Date, lang: Language) => new Intl.DateTimeFormat({ en: "en-GB", si: "si-LK", ta: "ta-LK" }[lang], { weekday: "long", timeZone: "Asia/Colombo" }).format(d);
// 4 January 1970 was a Sunday.
const dayName = (n: number, lang: Language) => weekday(new Date(Date.UTC(1970, 0, 4 + n, 6)), lang);

export default function Street({ w, lang }: Page) {
  const m = more[lang], { places, failed, retry } = usePlaces(), inside = useSignedIn(), [spot, setSpot] = useState(myStreet), [asking, setAsking] = useState(false);
  const follows = useLoad(() => (inside ? staffRpc<Follow[]>("my_follows") : Promise.resolve([])), `follows ${inside}`), list = follows.data ?? [];
  const go = (s: Follow | null) => { keepStreet(s); setSpot(s); setAsking(false); scrollTo(0, 0); };
  // On a new phone the account already knows the street.
  useEffect(() => { if (!spot && list[0]) go(list[0]); }, [follows.data]);
  const choose = (p: Point, name: string) => { const c = places && guess(places, p); if (!c) return toast(w.atSea); go({ name: name.slice(0, 80), council: c.id, lat: Number(p.lat.toFixed(3)), lng: Number(p.lng.toFixed(3)), radius: 1000, area: null }); };
  if (failed && !places) return <><Title>{w.street_t}</Title><p className="err after" role="alert">{w.offline} <button className="link" onClick={retry}>{w.retry}</button></p></>;
  const chips = list.length > 0 && <nav className="chips-row" aria-label={m.mine}>{list.map((f) => <button key={f.id} className="alt" aria-pressed={!asking && Boolean(spot && same(spot, f))} onClick={() => go(f)}><Icon name="pin" />{f.name}</button>)}</nav>;
  if (!spot || asking) return <>{chips}<div className="ask-ref street-pick"><section><Title>{w.street_t}</Title><p className="lead">{w.street_p}</p><h2>{m.pick_t}</h2><Pick w={w} lang={lang} places={places} onPick={choose} near={m.nearYou} /><p className="mute">{m.pick_p}</p></section>
    <Truck /></div></>;
  return <>{chips}<View key={`${spot.council} ${spot.lat} ${spot.lng}`} w={w} lang={lang} m={m} places={places} spot={spot} change={(s) => { keepStreet(s); setSpot(s); }} leave={() => setAsking(true)} inside={inside} mine={list.find((f) => same(f, spot))} reload={follows.reload} /></>;
}

function Pick({ w, lang, places, onPick, near }: Page & { places: Places | null; onPick: (p: Point, name: string) => void; near: string }) {
  const allowed = useAllowed(), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState<Trouble>("");
  async function locate() {
    setBusy(true); setTrouble("");
    try { const p = await findMe(150); setBusy(false); if (districtAt(p)) onPick(p, near); else toast(w.farAway); } catch (e) { setBusy(false); setTrouble(refusedLocation(e) ? "blocked" : "off"); }
  }
  return <><div className="seek"><PlaceSearch w={w} lang={lang} places={places} onLook={onPick} onPin={onPick} />{(busy || !trouble) && <button type="button" className="alt" disabled={busy || !places} onClick={locate}><Icon name="locate" />{busy ? w.wait : w.locate}</button>}</div>
    {(busy || trouble) && <LocationHelp w={w} allowed={allowed} busy={busy} trouble={trouble} pinned onGo={locate} />}</>;
}

type Shown = Page & { m: MoreWords; places: Places | null; spot: Follow };
function View({ w, lang, m, places, spot, change, leave, inside, mine, reload }: Shown & { change: (s: Follow) => void; leave: () => void; inside: boolean; mine?: Follow; reload: () => Promise<void> }) {
  const { data: d, error, reload: again } = useLoad(() => look(spot), `${spot.radius}`), [busy, setBusy] = useState(false), ago = agoIn(lang), day = dayIn(lang);
  useFresh(again);
  const marks = useMemo(() => (d?.rows ?? []).map((r) => ({ id: r.ref, lat: r.lat, lng: r.lng, colour: isLive(r.status) ? "#f86308" : "#128a60", size: 9, title: `${w[r.category]}, ${r.ref}` })), [d, w]), here = useMemo(() => ({ lat: spot.lat, lng: spot.lng }), [spot.lat, spot.lng]);
  const save = (s: Follow, id?: string) => staffRpc("save_follow", { p_name: s.name, p_council: s.council, p_lat: s.lat, p_lng: s.lng, p_radius: s.radius, p_area: s.area, p_id: id ?? null });
  async function run(job: () => Promise<unknown>) { setBusy(true); try { await job(); } catch (e) { toast(w[codeOf(e)]); } await reload(); setBusy(false); }
  // Someone who follows this place wants the alerts to change with it.
  const set = (over: Partial<Follow>) => { const next = { ...spot, ...over }; change(next); if (mine) void run(() => save(next, mine.id)); };
  return <><div className="head"><div><Title>{spot.name}</Title><p className="lead">{nameOf(places, spot.council, w, lang)}</p></div>
      <div className="push"><div className="seg" role="group" aria-label={m.within}>{([[500, m.km05], [1000, m.km1], [2000, m.km2]] as const).map(([r, n]) => <button key={r} aria-pressed={spot.radius === r} onClick={() => set({ radius: r })}>{n}</button>)}</div><button className="alt" onClick={leave}><Icon name="search" />{m.another}</button></div></div>
    {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={again}>{w.retry}</button></p>}
    {!d && !error && <Skeleton label={w.wait} rows={4} />}
    {d && <><div className="street-top">
      <Bins {...{ w, lang, m, places, spot, d }} set={(area) => set({ area })} />
      <div className="two-sums"><p><b className="nums">{d.open}</b>{m.openHere}</p><p className="ok"><b className="nums">{d.fixed}</b>{m.fixedHere}</p></div>
      <div className="follow-it"><p className="big">{mine ? m.following : m.follow_t}</p><p>{mine ? m.followSee : m.follow_p}</p>
        {!inside ? <a className="btn" href="#/login"><Icon name="bell" />{m.signFirst}</a> : mine ? <button className="line" disabled={busy} onClick={() => run(() => staffRpc("drop_follow", { p_id: mine.id }))}>{m.stop}</button> : <button disabled={busy} onClick={() => run(() => save(spot))}><Icon name="bell" />{m.followGo}</button>}</div></div>
      {d.notices.length > 0 && <ul className="news beside">{d.notices.map((n) => <li key={n.id}><span className={`tag ${n.kind}`}>{w[`nk_${n.kind}`]}</span><h2>{n.title}</h2><p>{n.body}</p><span className="small mute">{n.council ? nameOf(places, n.council, w, lang) : w.country} · {w.until} {dateIn(lang)(n.ends_on)}</span></li>)}</ul>}
      {d.rows.length === 0 ? <div className="nothing"><p>{m.quiet}</p><span className="lead">{m.quiet_p}</span><a className="btn bigger" href="#/report">{w.nav_report}<Icon name="right" /></a></div>
        : <div className="split even"><section className="card"><h2>{m.around}</h2><ul className="lines">{d.rows.slice(0, 12).map((r) => <li key={r.ref}><a href={`#/track/${r.ref}`}><Tile c={r.category} /><span><b>{w[r.category]}</b><span className="small mute at"><i style={{ background: isLive(r.status) ? "#f86308" : "#128a60" }} />{w[`s_${r.status}`]} · {Math.max(100, r.metres)} {w.metres}</span><span className="small">{!isLive(r.status) ? ago(r.at) : Date.parse(r.due_at) < Date.now() ? w.e_overdue : w.fixBy.replace("{0}", day(r.due_at))}</span></span></a></li>)}</ul></section>
          <section className="card street-map"><Safe w={w}><Suspense fallback={w.wait}><LiveMap marks={marks} here={here} onPick={(ref) => { location.hash = `#/track/${ref}`; }} label={m.around} fit={`${spot.radius}`} /></Suspense></Safe><p className="small mute">{m.rounded}</p></section></div>}</>}
  </>;
}

/** The next truck, large enough to read from the door. */
function Bins({ w, lang, m, places, spot, d, set }: Shown & { d: StreetView; set: (area: string | null) => void }) {
  const areas = areasOf(d.rounds), known = areas.find((a) => a.toLowerCase() === spot.area?.toLowerCase()), coming = comingTo(d.rounds, spot.area), [first] = coming;
  return <section className="bins"><h2><Icon name="garbage_missed" />{m.bins_t}</h2>
    {!areas.length ? <p>{m.bins_none.replace("{0}", nameOf(places, spot.council, w, lang))} <a href={`#/ask/question,${spot.council}`}>{m.bins_nag}</a></p> : <>
      {first ? <><p className="big">{when(first.inDays, m, lang)}</p><ul>{coming.map((r) => <li key={r.id}><b>{m[`r_${r.kind}`]}</b> <span>{r.days.length === 7 ? m.daily : m.every.replace("{0}", r.days.map((n) => dayName(n, lang)).join(", "))}{r.starts && `, ${m.from.replace("{0}", r.starts)}`}</span></li>)}</ul></> : <p>{m.bins_ask}</p>}
      <label htmlFor="area">{m.bins_pick}</label><select id="area" value={known ?? ""} onChange={(e) => set(e.target.value || null)}><option value="">{w.choose}</option>{areas.map((a) => <option key={a}>{a}</option>)}</select></>}</section>;
}

/** The saved street on the front page. */
export function StreetNow({ w, lang, spot }: Page & { spot: Follow }) {
  const m = more[lang], { data: d } = useLoad(() => look(spot), JSON.stringify(spot)), [next] = d ? comingTo(d.rounds, spot.area) : [];
  return <><h2>{spot.name}</h2>{d && <dl><div><dt>{m.openHere}</dt><dd>{d.open}</dd></div><div><dt>{m.fixedHere}</dt><dd>{d.fixed}</dd></div>{next && <div><dt>{m[`r_${next.kind}`]}{next.starts && `, ${m.from.replace("{0}", next.starts)}`}</dt><dd className="day">{when(next.inDays, m, lang)}</dd></div>}</dl>}
    <a className="btn bigger" href="#/street">{w.nav_street}<Icon name="right" /></a></>;
}

/** A garbage truck on the road, only for the eye. */
const Truck = () => <svg className="truck" viewBox="0 0 420 240" aria-hidden="true"><path d="M0 206h420v34H0z" fill="#2b2d30" /><path d="M0 206h420v5H0z" fill="#fff" /><path d="M8 224h54v5H8zM112 224h54v5h-54zM216 224h54v5h-54zM320 224h54v5h-54z" fill="#ffc62e" />
  <path d="M52 62c0-10 8-18 18-18h176v136H52z" fill="#14703e" /><path d="M52 104h194v14H52z" fill="#ffc62e" /><path d="M36 84l16-14v110H36z" fill="#0a4425" /><path d="M254 84h62c8 0 14 3 18 10l26 44v42H254z" fill="#f86308" /><path d="M272 100h40c4 0 7 2 9 5l17 31h-66z" fill="#fff" /><path d="M352 150h12v14h-12z" fill="#ffc62e" /><path d="M30 178h340v14H30z" fill="#17181a" />
  {[100, 196, 312].map((x) => <g key={x}><circle cx={x} cy="190" r="24" fill="#17181a" /><circle cx={x} cy="190" r="9" fill="#fff" /></g>)}</svg>;
