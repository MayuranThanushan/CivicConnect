import { useCallback } from "react";
import { rpc, signedIn, type Activity } from "../api.ts";
import { Icon, Tile } from "../icons.tsx";
import { nameOf, usePlaces } from "../places.ts";
import { agoIn, useFresh, useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

/** What the teams are doing now, from the reports themselves. It looks again every minute. */
export function Live({ w, lang }: Page) {
  const { data: d, reload } = useLoad(() => rpc<Activity>("public_activity"), "live"), { places } = usePlaces(), ago = agoIn(lang);
  useFresh(useCallback(() => void reload(), [reload]));
  if (!d?.rows.length) return null;
  const sums = ([[d.working, w.l_working], [d.fixed, w.l_fixed], [d.happy, w.l_happy]] as const).filter(([n]) => n > 0);
  return <section className="live"><div className="wrap"><div>
    <h2><i className="beat" aria-hidden="true" />{w.live_t}</h2><p className="lead">{w.live_p}</p>
    <dl>{sums.map(([n, text]) => <div key={text}><dt>{text}</dt><dd>{n}</dd></div>)}</dl>
    {!signedIn() && <p className="tell"><Icon name="bell" /><a href="#/login">{w.live_get}</a></p>}</div>
    <ul>{d.rows.map((r) => <li key={r.ref + r.kind}><a href={`#/track/${r.ref}`}><Tile c={r.category} /><span><b>{w[`e_${r.kind}`]}</b><span>{w[r.category]} · {nameOf(places, r.council, w, lang)}</span></span><span className="small">{ago(r.at)}</span></a></li>)}</ul></div></section>;
}
