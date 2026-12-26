import { useState, type FormEvent } from "react";
import { CATEGORIES, rpc, type Notice, type Overview, type Spot } from "../api.ts";
import { Island } from "../charts.tsx";
import { Icon, Tile } from "../icons.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { agoIn, dateIn, Title, useLoad } from "../ui.tsx";
import { share } from "./Results.tsx";
import type { Page } from "./Site.tsx";
import { Stages } from "./Track.tsx";

const EMERGENCY = [["119", "em_police"], ["1990", "em_ambulance"], ["110", "em_fire"], ["117", "em_disaster"]] as const;

export function Home({ w, lang, inside }: Page & { inside: boolean }) {
  const { places } = usePlaces(), ago = agoIn(lang), date = dateIn(lang);
  const all = useLoad(() => rpc<Overview>("public_overview"), "overview").data, spots = useLoad(() => rpc<Spot[]>("public_issues"), "spots").data, notices = useLoad(() => rpc<Notice[]>("get_notices"), "notices").data;
  const names = Object.fromEntries(places?.districts.map((d) => [d.id, placeName(d, lang)]) ?? []);
  const fixed = spots?.filter((s) => s.fixed_at && ["closed", "unconfirmed"].includes(s.status)).sort((a, b) => b.fixed_at!.localeCompare(a.fixed_at!)).slice(0, 6);
  return <>
    <section className="hero"><div className="wrap">
      <div><Title>{w.hero_t}</Title><p className="lead">{w.hero_p}</p>
        <div className="row"><a className="btn go bigger" href="#/report">{w.nav_report}</a><a className="btn alt bigger" href="#/map"><Icon name="map" />{w.asMap}</a></div>
        <Finder w={w} /></div>
      <Island values={Object.fromEntries(all?.districts.map((d) => [d.id, d.received]) ?? [])} names={names} label={w.byDistrict} points={spots?.filter((s) => !s.fixed_at).slice(0, 60)} onPick={(id) => { location.hash = `#/map/${id}`; }} />
    </div>
    {all && all.received > 0 && <dl className="figures"><div><dd>{all.received}</dd><dt>{w.k_received}</dt></div><div><dd>{all.fixed}</dd><dt>{w.f_fixed}</dt></div><div><dd>{share(all.on_time, all.fixed)}</dd><dt>{w.k_ontime}</dt></div><div><dd>{all.days ?? "–"}</dd><dt>{w.k_days}</dt></div></dl>}</section>

    <section className="wrap"><h2>{w.cats_t}</h2>
      <ul className="cats">{CATEGORIES.map((c) => <li key={c}><a href={`#/report/${c}`}><Tile c={c} />{w[c]}</a></li>)}</ul></section>

    {notices && notices.length > 0 && <section className="wrap"><h2>{w.news_t}</h2><ul className="news">{notices.slice(0, 6).map((n) => <li key={n.id}><span className={`tag ${n.kind}`}>{w[`nk_${n.kind}`]}</span><h3>{n.title}</h3><p>{n.body}</p><span className="small mute">{n.council ? nameOf(places, n.council, w, lang) : w.country} · {w.until} {date(n.ends_on)}</span></li>)}</ul></section>}

    <section className="wrap"><h2>{w.how_t}</h2><div className="duo">
      <ol className="steps">{([1, 2, 3, 4] as const).map((n) => <li key={n}><b>{w[`how${n}_t`]}</b><p>{w[`how${n}_p`]}</p></li>)}</ol>
      <div className="demo"><div className="row"><Tile c="street_light" /><b>{w.street_light}</b><span className="small mute push">{w.example}</span></div><div className="after"><Stages status="in_progress" w={w} /></div>
        <ol className="chat"><li><p>{w.exMsg}</p><span className="small mute">{w.council}</span></li></ol></div></div></section>

    {fixed && fixed.length > 0 && <section className="wrap"><h2>{w.recent_t}</h2><div className="grid">{fixed.map((s) => <a key={s.id} className="issue" href={`#/track/${s.ref}`}><Tile c={s.category} /><span><b>{w[s.category]}</b><span className="small mute">{nameOf(places, s.council, w, lang)}</span><span className="row"><span className="tag closed">{w.f_fixed}</span><span className="small mute">{ago(s.fixed_at!)}</span></span></span></a>)}</div></section>}

    <section className="wrap duo top-line"><div className="faq"><h2>{w.faq_t}</h2>{([1, 2, 3, 4, 5] as const).map((n) => <details key={n}><summary>{w[`q${n}`]}</summary><p>{w[`a${n}`]}</p></details>)}</div>
      <div className="sos"><h2>{w.emerg_t}</h2>{EMERGENCY.map(([n, key]) => <a key={n} href={`tel:${n}`}><b>{n}</b>{w[key]}</a>)}</div></section>

    {!inside && <section className="wrap"><div className="join"><div><h2>{w.acct_t}</h2><p>{w.acct_p}</p></div><a className="btn go bigger" href="#/register">{w.register}</a></div></section>}
  </>;
}

export function Finder({ w, plain }: Pick<Page, "w"> & { plain?: boolean }) {
  const [ref, setRef] = useState("");
  const go = (e: FormEvent) => { e.preventDefault(); if (ref.trim()) location.hash = `#/track/${encodeURIComponent(ref.trim().toUpperCase())}`; };
  return <form className={plain ? "card" : "quick"} onSubmit={go}><label htmlFor="ref">{plain ? w.refLabel : <>{w.haveRef} <span className="hidden">{w.refLabel}</span></>}</label><div className="row"><input id="ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="CMB-1024" required /><button className={plain ? "" : "alt"}>{w.nav_track}</button></div>
    {plain && <p className="small mute after">{w.refHint}</p>}</form>;
}
