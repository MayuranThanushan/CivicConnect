import { useEffect, useState, type FormEvent } from "react";
import { CATEGORIES, rpc, type Notice, type Overview, type Spot } from "../api.ts";
import { Island } from "../charts.tsx";
import { reference } from "../check.ts";
import { Icon } from "../icons.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { Board } from "../sign.tsx";
import { agoIn, dateIn, dayIn, Title, useLoad } from "../ui.tsx";
import { isLive } from "./Explore.tsx";
import type { Page } from "./Site.tsx";

const EMERGENCY = [["119", "em_police"], ["1990", "em_ambulance"], ["110", "em_fire"], ["117", "em_disaster"]] as const;
const SEEN = [["h_1", "road_damage"], ["h_2", "street_light"], ["h_3", "drain_blocked"], ["h_4", "footpath"]] as const;

/** Goes through the four problems once, in under five seconds, and comes back to the first. */
function useTurn() {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = [1, 2, 3, 4].map((n) => setTimeout(() => setAt(n % SEEN.length), n * 1200));
    return () => timers.forEach(clearTimeout);
  }, []);
  return at;
}

export function Home({ w, lang }: Page) {
  const { places } = usePlaces(), ago = agoIn(lang), date = dateIn(lang), day = dayIn(lang), at = useTurn(), problem = SEEN[at]![1];
  const all = useLoad(() => rpc<Overview>("public_overview"), "overview").data, spots = useLoad(() => rpc<Spot[]>("public_issues"), "spots").data, notices = useLoad(() => rpc<Notice[]>("get_notices"), "notices").data;
  const names = Object.fromEntries(places?.districts.map((d) => [d.id, placeName(d, lang)]) ?? []);
  const real = spots?.find((s) => s.category === problem && isLive(s.status));
  const fixed = spots?.filter((s) => s.fixed_at && ["closed", "unconfirmed"].includes(s.status)).sort((a, b) => b.fixed_at!.localeCompare(a.fixed_at!)).slice(0, 5);
  return <>
    <section className="hero"><div className="wrap">
      <Title><span className="hidden">{w.h_1} {w.h_rest}</span><span aria-hidden="true"><span className="turn">{SEEN.map(([k], i) => <span key={k} className={i === at ? "on" : ""}>{w[k]}</span>)}</span>{w.h_rest}</span></Title>
      <div className="low"><div className="say"><p className="lead">{w.hero_p}</p>
        <a className="btn huge-btn" href="#/report">{w.nav_report}<Icon name="right" /></a>
        <Finder w={w} /></div>
        <a className="stand" href={real ? `#/track/${real.ref}` : "#/report"}><Board key={problem} c={problem} top={<><b className="nums">{real?.ref ?? "CMB-1024"}</b><span>{real ? nameOf(places, real.council, w, lang) : w.example}</span></>}
          foot={real && <><span>{w[`s_${real.status}`]}</span><span>{w.fixBy.replace("{0}", day(real.due_at))}</span></>} /></a></div>
    </div><div className="lane"><Hole /></div></section>

    <section className="wrap"><h2>{w.cats_t}</h2>
      <ul className="cats">{CATEGORIES.map((c) => <li key={c}><a href={`#/report/${c}`}><Icon name={c} />{w[c]}</a></li>)}</ul></section>

    <section className="wrap"><h2>{w.how_t}</h2>
      <ol className="ways">
        <li className="w1"><MiniMap /><b>{w.how1_t}</b><p>{w.how1_p}</p></li>
        <li className="w2"><div className="snap"><Hole /></div><b>{w.how2_t}</b><p>{w.how2_p}</p></li>
        <li className="w3"><div className="plate nums" aria-hidden="true">CMB-1024</div><b>{w.how3_t}</b><p>{w.how3_p}</p></li>
        <li className="w4"><div><b>{w.how4_t}</b><p>{w.how4_p}</p></div><div className="asked" aria-hidden="true"><span>{w.no}</span><span><Icon name="check" />{w.yes}</span></div></li></ol></section>

    {all && all.received > 0 && <section className="tally"><div className="wrap"><div>
      <h2><span className="nums">{all.fixed}</span> {w.t_fixed}.<br /><span className="left"><span className="nums">{all.open}</span> {w.t_left}.</span></h2>
      <a className="btn go bigger" href="#/results">{w.seeRes}<Icon name="right" /></a></div>
      <Island values={Object.fromEntries(all.districts.map((d) => [d.id, d.received]))} names={names} label={w.byDistrict} onPick={(id) => { location.hash = `#/map/${id}`; }} />
    </div></section>}

    <section className="wrap pair">
      {notices && notices.length > 0 && <div><h2>{w.news_t}</h2><ul className="news">{notices.slice(0, 3).map((n) => <li key={n.id}><span className={`tag ${n.kind}`}>{w[`nk_${n.kind}`]}</span><h3>{n.title}</h3><p>{n.body}</p><span className="small mute">{n.council ? nameOf(places, n.council, w, lang) : w.country} · {w.until} {date(n.ends_on)}</span></li>)}</ul></div>}
      {fixed && fixed.length > 0 && <div><h2>{w.recent_t}</h2><ul className="lines">{fixed.map((s) => <li key={s.id}><a href={`#/track/${s.ref}`}><span className="okay"><Icon name="check" /></span><span><b>{w[s.category]}</b><span className="small mute">{nameOf(places, s.council, w, lang)} · {ago(s.fixed_at!)}</span></span></a></li>)}</ul></div>}
    </section>

    <section className="wrap pair"><div className="faq"><h2>{w.faq_t}</h2>{([1, 2, 3, 4, 5] as const).map((n) => <details key={n}><summary>{w[`q${n}`]}</summary><p>{w[`a${n}`]}</p></details>)}</div>
      <div className="sos"><h2>{w.emerg_t}</h2><div>{EMERGENCY.map(([n, key]) => <a key={n} href={`tel:${n}`}><b>{n}</b>{w[key]}</a>)}</div></div></section>

    <section className="last"><div className="wrap"><h2>{w.end_t}</h2><p className="lead">{w.end_p}</p><a className="btn huge-btn" href="#/report" aria-label={`${w.nav_report}. ${w.end_t}`}>{w.nav_report}<Icon name="right" /></a></div></section>
  </>;
}

/** A hole in the road, with a cone beside it. */
const Hole = () => <svg className="hole" viewBox="0 0 220 90" aria-hidden="true"><path d="M38 60l14-9 17 1 13-8 22 3 19-4 17 9 18 2 5 10-13 8-3 7-24 1-15 5-23-4-20 3-14-7-15-3z" fill="#4b4e53" /><path d="M50 62l12-6 17 1 11-6 18 3 17-3 12 7 16 3-7 8-22 4-16 4-20-4-18 2-11-6z" fill="#0e0f10" /><path d="M8 50l9-3 5 5-8 3zM150 82l8-2 3 4-7 2zM24 76l5-1 2 3-5 1z" fill="#4b4e53" />
  <path d="M170 74h40l-4-7h-32z" fill="#c94a00" /><path d="M176 67l11-43h6l11 43z" fill="#ff6a13" /><path d="M183 40h14l2.500 10h-19z" fill="#fff" /></svg>;
const MiniMap = () => <svg className="mini" viewBox="0 0 300 150" aria-hidden="true"><g stroke="#17181a" strokeOpacity=".16" strokeWidth="16" fill="none"><path d="M-10 118C70 96 130 130 310 70" /><path d="M96-10C104 60 88 90 110 160" /><path d="M214-10c-6 50 14 90 4 170" /></g><path d="M158 112c-20-26-30-38-30-54a30 30 0 0 1 60 0c0 16-10 28-30 54z" fill="#17181a" /><circle cx="158" cy="57" r="12" fill="#ff6a13" /></svg>;

export function Finder({ w, plain }: Pick<Page, "w"> & { plain?: boolean }) {
  const [ref, setRef] = useState(""), [wrong, setWrong] = useState(false);
  const go = (e: FormEvent) => { e.preventDefault(); const r = reference(ref); setWrong(!r); if (r) location.hash = `#/track/${r}`; };
  return <form className={plain ? "quick big" : "quick"} noValidate onSubmit={go}><label htmlFor="ref">{plain ? w.refLabel : <>{w.haveRef} <span className="hidden">{w.refLabel}</span></>}</label><div className="joined"><input id="ref" value={ref} onChange={(e) => { setRef(e.target.value); setWrong(false); }} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="CMB-1024" aria-invalid={wrong} aria-describedby="ref-help" /><button>{w.trackGo}</button></div>
    <p id="ref-help" className={wrong ? "wrong" : "hidden"} role="status">{wrong ? w.badRef : w.refHint}</p></form>;
}
