import { useState, type FormEvent } from "react";
import { CATEGORIES, rpc, type Notice, type Overview, type Spot } from "../api.ts";
import { Island } from "../charts.tsx";
import { reference } from "../check.ts";
import { Icon } from "../icons.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { Board } from "../sign.tsx";
import { agoIn, dateIn, dayIn, Title, useLoad } from "../ui.tsx";
import { isLive } from "./Explore.tsx";
import { share } from "./Results.tsx";
import type { Page } from "./Site.tsx";

const EMERGENCY = [["119", "em_police"], ["1990", "em_ambulance"], ["110", "em_fire"], ["117", "em_disaster"]] as const;

export function Home({ w, lang }: Page) {
  const { places } = usePlaces(), ago = agoIn(lang), date = dateIn(lang), day = dayIn(lang);
  const all = useLoad(() => rpc<Overview>("public_overview"), "overview").data, spots = useLoad(() => rpc<Spot[]>("public_issues"), "spots").data, notices = useLoad(() => rpc<Notice[]>("get_notices"), "notices").data;
  const names = Object.fromEntries(places?.districts.map((d) => [d.id, placeName(d, lang)]) ?? []);
  const newest = spots?.filter((s) => isLive(s.status) && s.category !== "other").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const fixed = spots?.filter((s) => s.fixed_at && ["closed", "unconfirmed"].includes(s.status)).sort((a, b) => b.fixed_at!.localeCompare(a.fixed_at!)).slice(0, 6);
  return <>
    <section className="hero"><div className="wrap">
      <div className="say"><Title>{w.hero_t}</Title><p className="lead">{w.hero_p}</p>
        <div className="row"><a className="btn bigger" href="#/report">{w.nav_report}</a><a className="btn line bigger" href="#/map">{w.asMap}</a></div>
        <Finder w={w} /></div>
      <a className="stand" href={newest ? `#/track/${newest.ref}` : "#/report"}><Board c={newest?.category ?? "road_damage"} top={<><b className="nums">{newest?.ref ?? "CMB-1024"}</b><span>{newest ? w.newest : w.example}</span></>}
        foot={newest && <><span>{nameOf(places, newest.council, w, lang)}</span><span>{w.fixBy.replace("{0}", day(newest.due_at))}</span></>} /></a>
    </div></section>

    <section className="wrap"><h2>{w.cats_t}</h2>
      <ul className="cats">{CATEGORIES.map((c) => <li key={c}><a href={`#/report/${c}`}><Icon name={c} />{w[c]}</a></li>)}</ul></section>

    {all && all.received > 0 && <section className="tally"><div className="wrap"><div>
      <p className="huge nums">{all.fixed}</p><p className="lead">{w.ofFixed.replace("{0}", String(all.received))}</p>
      <dl><div><dt>{w.k_ontime}</dt><dd>{share(all.on_time, all.fixed)}</dd></div><div><dt>{w.k_days}</dt><dd>{all.days ?? "–"}</dd></div></dl>
      <a className="btn go" href="#/results">{w.seeRes}</a></div>
      <Island values={Object.fromEntries(all.districts.map((d) => [d.id, d.received]))} names={names} label={w.byDistrict} onPick={(id) => { location.hash = `#/map/${id}`; }} />
    </div></section>}

    <section className="wrap"><h2>{w.how_t}</h2>
      <ol className="road">{([1, 2, 3, 4] as const).map((n) => <li key={n}><b>{w[`how${n}_t`]}</b><p>{w[`how${n}_p`]}</p></li>)}</ol></section>

    <section className="wrap pair">
      {fixed && fixed.length > 0 && <div><h2>{w.recent_t}</h2><ul className="lines">{fixed.map((s) => <li key={s.id}><a href={`#/track/${s.ref}`}><b>{w[s.category]}</b><span>{nameOf(places, s.council, w, lang)}</span><span className="push">{ago(s.fixed_at!)}</span></a></li>)}</ul></div>}
      {notices && notices.length > 0 && <div><h2>{w.news_t}</h2><ul className="lines news">{notices.slice(0, 4).map((n) => <li key={n.id}><h3>{n.title}</h3><p>{n.body}</p><span className="small mute"><b className={n.kind === "warning" ? "bad" : ""}>{w[`nk_${n.kind}`]}</b> · {n.council ? nameOf(places, n.council, w, lang) : w.country} · {w.until} {date(n.ends_on)}</span></li>)}</ul></div>}
    </section>

    <section className="wrap pair"><div className="faq"><h2>{w.faq_t}</h2>{([1, 2, 3, 4, 5] as const).map((n) => <details key={n}><summary>{w[`q${n}`]}</summary><p>{w[`a${n}`]}</p></details>)}</div>
      <div className="sos"><h2>{w.emerg_t}</h2>{EMERGENCY.map(([n, key]) => <a key={n} href={`tel:${n}`}><b>{n}</b>{w[key]}</a>)}</div></section>
  </>;
}

export function Finder({ w, plain }: Pick<Page, "w"> & { plain?: boolean }) {
  const [ref, setRef] = useState(""), [wrong, setWrong] = useState(false);
  const go = (e: FormEvent) => { e.preventDefault(); const r = reference(ref); setWrong(!r); if (r) location.hash = `#/track/${r}`; };
  return <form className={plain ? "card" : "quick"} noValidate onSubmit={go}><label htmlFor="ref">{plain ? w.refLabel : <>{w.haveRef} <span className="hidden">{w.refLabel}</span></>}</label><div className="row"><input id="ref" value={ref} onChange={(e) => { setRef(e.target.value); setWrong(false); }} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="CMB-1024" aria-invalid={wrong} aria-describedby="ref-help" /><button>{w.trackGo}</button></div>
    <p id="ref-help" className={wrong ? "wrong" : "hidden"} role="status">{wrong ? w.badRef : w.refHint}</p></form>;
}
