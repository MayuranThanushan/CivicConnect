import { useState } from "react";
import { rpc, type Overview } from "../api.ts";
import { Bars, Island, Trend } from "../charts.tsx";
import { Icon } from "../icons.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { dayIn, Skeleton, Title, useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

type Row = Overview["councils"][number];
type Order = "most" | "fast" | "best";
export const FEW = 5;
/** Most reports first, or quickest, or largest part fixed. A council with only a few reports is no fair winner, so those come last. */
export function ranked(rows: Row[], by: Order): Row[] {
  if (by === "most") return rows;
  const few = (c: Row) => Number(c.received < FEW), score = (c: Row) => (by === "fast" ? c.days ?? Infinity : -c.fixed / c.received);
  return [...rows].sort((a, b) => few(a) - few(b) || (score(a) === score(b) ? b.received - a.received : score(a) - score(b)));
}

export function Results({ w, lang }: Page) {
  const { places } = usePlaces(), [district, setDistrict] = useState(""), [by, setBy] = useState<Order>("most"), [all, setAll] = useState(false);
  // The island always shows the whole country; everything else follows the chosen district.
  const country = useLoad(() => rpc<Overview>("public_overview"), "all").data, { data: d, error, reload } = useLoad(() => rpc<Overview>("public_overview", { p_district: district || null }), district);
  const names = Object.fromEntries(places?.districts.map((x) => [x.id, placeName(x, lang)]) ?? []);
  const rows = d ? ranked(d.councils, by) : [], of = (a: number, b: number, text: string) => text.replace("{0}", String(a)).replace("{1}", String(b));
  return <><div className="head"><div><Title>{w.res_t}</Title><p className="lead">{w.res_p}</p></div></div>
    <section className="score"><div>
      <select aria-label={w.district} value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">{w.country}</option>{places?.districts.map((x) => <option key={x.id} value={x.id}>{placeName(x, lang)}</option>)}</select>
      {error && <p className="err after" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
      {!d && !error && <Skeleton label={w.wait} rows={3} />}
      {d && (d.received ? <><p className="huge">{of(d.fixed, d.received, w.ofFixed)}</p>
        <div className="paved" aria-hidden="true"><span style={{ width: `${(d.fixed / d.received) * 100}%` }} /></div>
        <dl><div><dt>{w.k_days}</dt><dd>{d.days ?? "–"}</dd></div><div><dt>{w.k_ontime}</dt><dd>{share(d.on_time, d.fixed)}</dd></div><div><dt>{w.k_rating}</dt><dd>{d.rating ?? "–"}</dd></div></dl>
        <a className="btn go" href={`#/map${district && `/${district}`}`}><Icon name="map" />{w.onMap}</a></> : <><p className="huge">{w.nothingYet}</p><a className="btn go" href="#/report">{w.nav_report}</a></>)}
    </div><Island values={Object.fromEntries(country?.districts.map((x) => [x.id, x.received]) ?? [])} names={names} label={w.byDistrict} selected={district} onPick={(id) => setDistrict(id === district ? "" : id)} ramp={w.k_received} /></section>
    {d && d.received > 0 && <>
      <section className="card league"><div className="head"><h2>{w.byCouncil}</h2><div className="seg push" role="group" aria-label={w.byCouncil}>{([["most", w.o_most], ["fast", w.o_fast], ["best", w.o_best]] as const).map(([k, n]) => <button key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{n}</button>)}</div></div>
        <table><thead><tr><th scope="col">{w.council}</th><th scope="col">{w.f_fixed}</th><th scope="col">{w.k_days}</th></tr></thead>
          <tbody>{rows.slice(0, all ? undefined : 10).map((c) => <tr key={c.id}><th scope="row">{nameOf(places, c.id, w, lang)}</th><td><span className="part"><span className="track"><span style={{ width: `${(c.fixed / c.received) * 100}%` }} /></span>{of(c.fixed, c.received, w.ofAll)}</span></td><td>{c.days ?? "–"}</td></tr>)}</tbody></table>
        <div className="row after">{rows.length > 10 && <button className="alt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? w.fewer : w.allCouncils.replace("{0}", String(rows.length))}</button>}{by !== "most" && rows.some((c) => c.received < FEW) && <span className="small mute">{w.fewLast.replace("{0}", String(FEW))}</span>}</div></section>
      <div className="split">
        <section className="card"><h2>{w.weekly}</h2><Trend weeks={d.weeks} day={dayIn(lang)} names={{ received: w.k_received, fixed: w.f_fixed, week: w.week, chart: w.weekly, table: w.asTable }} /></section>
        <section className="card"><h2>{w.byProblem}</h2><Bars rows={d.categories.slice(0, 7).map((c) => ({ key: c.id, name: w[c.id], n: c.received }))} /></section></div></>}
  </>;
}
