import { useState, type FormEvent } from "react";
import { CATEGORIES, PRIORITIES, rpc } from "../api.ts";
import { Icon } from "../icons.tsx";
import { placeName, usePlaces } from "../places.ts";
import { PriorityTag, Title, useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

const EMERGENCY = [["119", "em_police"], ["1990", "em_ambulance"], ["110", "em_fire"], ["117", "em_disaster"]] as const;

export function Home({ w, lang, inside }: Page & { inside: boolean }) {
  const { places } = usePlaces(), stats = useLoad(() => rpc<{ received: number; open: number; fixed: number }>("public_stats"), "stats").data;
  return <>
    <section className="hero"><div className="wrap">
      <div><Title>{w.hero_t}</Title><p>{w.hero_p}</p>
        <a className="btn go" href="#/report">{w.nav_report}</a></div>
      <Finder w={w} />
    </div></section>
    {stats && stats.received > 0 && <dl className="wrap stats"><div><dd>{stats.received}</dd><dt>{w.st_received}</dt></div><div><dd>{stats.open}</dd><dt>{w.st_open}</dt></div><div><dd>{stats.fixed}</dd><dt>{w.st_fixed}</dt></div></dl>}

    <section className="wrap"><h2>{w.cats_t}</h2>
      <ul className="cats">{CATEGORIES.map((c) => <li key={c}><a href={`#/report/${c}`}><Icon name={c} />{w[c]}</a></li>)}</ul></section>

    <section className="wrap"><h2>{w.how_t}</h2>
      <ol className="steps">{([1, 2, 3, 4] as const).map((n) => <li key={n}><b>{w[`how${n}_t`]}</b><p>{w[`how${n}_p`]}</p></li>)}</ol></section>

    <section className="band"><div className="wrap two"><div><h2>{w.pri_t}</h2><p>{w.pri_p}</p></div>
      <dl className="pri">{PRIORITIES.map((p) => <div key={p}><dt><PriorityTag p={p} w={w} /></dt><dd>{w[`prd_${p}`]}</dd></div>)}</dl></div></section>

    <section className="wrap two"><div><h2>{w.cover_t}</h2><p>{w.cover_p}</p></div>
      <ul className="names">{places?.districts.map((d) => <li key={d.id}>{placeName(d, lang)}</li>)}</ul></section>

    {!inside && <section className="wrap"><div className="join"><div><h2>{w.acct_t}</h2><p>{w.acct_p}</p></div><a className="btn alt" href="#/register">{w.register}</a></div></section>}

    <section className="wrap danger-zone"><h2>{w.emerg_t}</h2><ul>{EMERGENCY.map(([n, key]) => <li key={n}><a href={`tel:${n}`}><b>{n}</b> {w[key]}</a></li>)}</ul></section>
  </>;
}

export function Finder({ w }: Pick<Page, "w">) {
  const [ref, setRef] = useState("");
  const go = (e: FormEvent) => { e.preventDefault(); if (ref.trim()) location.hash = `#/track/${encodeURIComponent(ref.trim().toUpperCase())}`; };
  return <form className="finder" onSubmit={go}><b>{w.haveRef}</b><label htmlFor="ref">{w.refLabel}</label><input id="ref" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={20} autoComplete="off" autoCapitalize="characters" placeholder="CMB-1024" aria-describedby="refhint" required />
    <p id="refhint" className="small mute">{w.refHint}</p><button className="wide">{w.nav_track}</button></form>;
}
