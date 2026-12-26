import { useState } from "react";
import { rpc, type Overview } from "../api.ts";
import { Bars, Island, Trend } from "../charts.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { Blank, dayIn, Skeleton, Title, useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

export function Results({ w, lang }: Page) {
  const { places } = usePlaces(), [district, setDistrict] = useState("");
  // The map always shows the whole country; everything else follows the chosen district.
  const all = useLoad(() => rpc<Overview>("public_overview"), "all").data, { data: d, error, reload } = useLoad(() => rpc<Overview>("public_overview", { p_district: district || null }), district);
  const names = Object.fromEntries(places?.districts.map((x) => [x.id, placeName(x, lang)]) ?? []);
  return <><div className="head"><div><Title>{w.res_t}</Title><p className="lead">{w.res_p}</p></div><div className="push"><select aria-label={w.district} value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">{w.country}</option>{places?.districts.map((x) => <option key={x.id} value={x.id}>{placeName(x, lang)}</option>)}</select></div></div>
    {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
    {!d && !error && <Skeleton label={w.wait} rows={5} />}
    {d && <><dl className="kpis"><div><dt>{w.k_received}</dt><dd>{d.received}</dd></div><div><dt>{w.f_fixed}</dt><dd>{d.fixed}</dd></div><div><dt>{w.k_ontime}</dt><dd>{share(d.on_time, d.fixed)}</dd></div><div><dt>{w.k_days}</dt><dd>{d.days ?? "–"}</dd></div><div><dt>{w.k_rating}</dt><dd>{d.rating ?? "–"}</dd></div></dl>
      <div className="split"><div>
        <section className="card"><h2>{w.weekly}</h2>{d.received ? <Trend weeks={d.weeks} day={dayIn(lang)} names={{ received: w.k_received, fixed: w.f_fixed, week: w.week, chart: w.weekly, table: w.asTable }} /> : <Blank icon="results">{w.nothingYet}</Blank>}</section>
        <section className="card"><h2>{w.byCouncil}</h2>{d.councils.length ? <div className="scroll"><table><thead><tr><th scope="col">{w.council}</th><th scope="col">{w.k_received}</th><th scope="col">{w.f_open}</th><th scope="col">{w.f_fixed}</th><th scope="col">{w.k_days}</th></tr></thead><tbody>{d.councils.slice(0, 15).map((c) => <tr key={c.id}><th scope="row">{nameOf(places, c.id, w, lang)}</th><td>{c.received}</td><td>{c.open}</td><td>{c.fixed}</td><td>{c.days ?? "–"}</td></tr>)}</tbody></table></div> : <Blank icon="results">{w.nothingYet}</Blank>}</section>
      </div><div>
        <section className="card"><h2>{w.byDistrict}</h2><Island values={Object.fromEntries(all?.districts.map((x) => [x.id, x.received]) ?? [])} names={names} label={w.byDistrict} selected={district} onPick={(id) => setDistrict(id === district ? "" : id)} ramp /></section>
        {d.categories.length > 0 && <section className="card"><h2>{w.byProblem}</h2><Bars rows={d.categories.slice(0, 8).map((c) => ({ key: c.id, name: w[c.id], n: c.received }))} /></section>}
      </div></div></>}
  </>;
}
