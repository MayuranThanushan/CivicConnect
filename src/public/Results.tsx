import { lazy, Suspense, useState } from "react";
import { rpc, type Overview } from "../api.ts";
import { Bars, Island, Trend } from "../charts.tsx";
import { Icon, Tile } from "../icons.tsx";
import { councilName, nameOf, placeName, usePlaces } from "../places.ts";
import { agoIn, dayIn, Skeleton, Title, useLoad } from "../ui.tsx";
import { ranked, FEW, share, type Order } from "./rank.ts";
import type { Page } from "./Site.tsx";

const MonthCard = lazy(() => import("./MonthCard.tsx"));
/** The country, a district or one council, named in the address so that it can be shared: #/results/kandy or #/results/cmb */
export default function Results({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), [by, setBy] = useState<Order>("most"), [all, setAll] = useState(false), ago = agoIn(lang);
  const council = places?.councils.find((c) => c.id === start), district = council?.district ?? (places?.districts.some((d) => d.id === start) ? start : "");
  const ready = !start || Boolean(places), args = { p_district: council ? null : district || null, p_council: council?.id ?? null };
  // The island always shows the whole country; everything else follows the chosen place.
  const country = useLoad(() => rpc<Overview>("public_overview"), "all").data, { data: d, error, reload } = useLoad(() => (ready ? rpc<Overview>("public_overview", args) : Promise.resolve(undefined)), JSON.stringify(args) + ready);
  const names = Object.fromEntries(places?.districts.map((x) => [x.id, placeName(x, lang)]) ?? []), go = (id: string) => { location.hash = `#/results${id && `/${id}`}`; };
  const of = (a: number, b: number, text: string) => text.replace("{0}", String(a)).replace("{1}", String(b)), rows = d ? ranked(d.councils, by) : [];
  const four = (from: number) => d?.weeks.slice(from, from + 4).reduce((n, x) => n + x.fixed, 0) ?? 0, now = four(8), before = four(4);
  const place = council ? councilName(council, w, lang) : names[district] ?? w.country, link = `${location.origin}${location.pathname}#/results${start && `/${start}`}`;
  const boast = now > before ? of(now, now - before, w.moreThan) : w.sameAs.replace("{0}", String(now));
  return <><div className="head"><div><Title>{w.res_t}</Title><p className="lead">{w.res_p}</p></div></div>
    <section className="score"><div>
      <div className="row"><select aria-label={w.district} value={district} onChange={(e) => go(e.target.value)}><option value="">{w.country}</option>{places?.districts.map((x) => <option key={x.id} value={x.id}>{placeName(x, lang)}</option>)}</select>
        {district && <select aria-label={w.council} value={council?.id ?? ""} onChange={(e) => go(e.target.value || district)}><option value="">{w.byCouncil}</option>{places?.councils.filter((c) => c.district === district).map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select>}</div>
      {error && <p className="err after" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
      {!d && !error && <Skeleton label={w.wait} rows={3} />}
      {d && (d.received ? <><p className="huge">{of(d.fixed, d.received, w.ofFixed)}</p>
        <div className="paved" aria-hidden="true"><span style={{ width: `${(d.fixed / d.received) * 100}%` }} /></div>
        <dl>{([[w.k_days, d.days ?? "–"], [w.k_ontime, share(d.on_time, d.fixed)], [w.k_rating, d.rating ?? "–"], [w.r_working, d.working], [w.r_late, d.late]] as const).map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{n}</dd></div>)}</dl>
        <a className="btn go" href={`#/map${district && `/${district}`}`}><Icon name="map" />{w.onMap}</a></> : <><p className="huge">{w.nothingYet}</p><a className="btn go" href="#/report">{w.nav_report}</a></>)}
    </div><Island values={Object.fromEntries(country?.districts.map((x) => [x.id, x.received]) ?? [])} names={names} label={w.byDistrict} selected={district} onPick={(id) => go(id === district && !council ? "" : id)} ramp={w.k_received} /></section>
    {d && d.received > 0 && <>
      {now > 0 && <section className="boast"><p>{boast}</p><div className="row"><a className="btn bigger" href={`#/ask/thanks${council ? `,${council.id}` : ""}`}><Icon name="thanks" />{w.sayThanks}</a><a className="btn line bigger" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${place}: ${of(d.fixed, d.received, w.ofFixed)} ${boast} ${link}`)}`}><Icon name="share" />{w.share}</a></div></section>}
      {council && <Suspense><MonthCard key={council.id} w={w} lang={lang} council={council.id} name={place} /></Suspense>}
      <div className="split even">
        <section className="card"><h2>{w.byTeam}</h2><p className="mute">{w.byTeam_p}</p><ul className="teams">{d.departments.map((t) => <li key={t.id}><span className="name"><b>{w[`d_${t.id}`]}</b><span>{of(t.fixed, t.received, w.ofAll)}</span></span><span className="track"><span style={{ width: `${(t.fixed / t.received) * 100}%` }} /></span>
          <span className="small mute">{[t.days !== null && `${w.k_days}: ${t.days}`, t.working > 0 && `${w.r_working}: ${t.working}`].filter(Boolean).join(" · ")}</span></li>)}</ul></section>
        <section className="card"><h2>{w.doneWork}</h2><ul className="lines">{d.done.map((x) => <li key={x.ref}><a href={`#/track/${x.ref}`}><Tile c={x.category} /><span><b>{w[x.category]}</b><span className="small mute">{!council && `${nameOf(places, x.council, w, lang)} · `}{ago(x.fixed_at)}</span><span className="small">{w.tookDays.replace("{0}", String(x.days))}{x.on_time && <> · <span className="good">{w.k_ontime}</span></>}{x.rating && <> · {x.rating}/5</>}</span></span></a></li>)}</ul></section></div>
      {!council && <section className="card league"><div className="head"><h2>{w.byCouncil}</h2><div className="seg push" role="group" aria-label={w.byCouncil}>{([["most", w.o_most], ["fast", w.o_fast], ["best", w.o_best]] as const).map(([k, n]) => <button key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{n}</button>)}</div></div>
        <table><thead><tr><th scope="col">{w.council}</th><th scope="col">{w.f_fixed}</th><th scope="col">{w.k_days}</th></tr></thead>
          <tbody>{rows.slice(0, all ? undefined : 10).map((c) => <tr key={c.id}><th scope="row"><a href={`#/results/${c.id}`}>{nameOf(places, c.id, w, lang)}</a></th><td><span className="part"><span className="track"><span style={{ width: `${(c.fixed / c.received) * 100}%` }} /></span>{of(c.fixed, c.received, w.ofAll)}</span></td><td>{c.days ?? "–"}</td></tr>)}</tbody></table>
        <div className="row after">{rows.length > 10 && <button className="alt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? w.fewer : w.allCouncils.replace("{0}", String(rows.length))}</button>}{by !== "most" && rows.some((c) => c.received < FEW) && <span className="small mute">{w.fewLast.replace("{0}", String(FEW))}</span>}</div></section>}
      <div className="split">
        <section className="card"><h2>{w.weekly}</h2><Trend weeks={d.weeks} day={dayIn(lang)} names={{ received: w.k_received, fixed: w.f_fixed, week: w.week, chart: w.weekly, table: w.asTable }} /></section>
        <section className="card"><h2>{w.byProblem}</h2><Bars rows={d.categories.slice(0, 7).map((c) => ({ key: c.id, name: w[c.id], n: c.received }))} /></section></div></>}
  </>;
}
