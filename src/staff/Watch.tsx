// What a council looks out for: a storm, and places that keep breaking.
import { useState } from "react";
import { codeOf, rpc, staffRpc, type Places, type Storm, type Trouble } from "../api.ts";
import { Icon, Tile } from "../icons.tsx";
import { agoIn, toast, useFresh, useLoad } from "../ui.tsx";
import { council, date, w } from "./shared.tsx";

const ago = agoIn("en");
/** Puts water, fallen trees and open manholes first, for one council or for the country. */
export function StormSwitch({ where, places }: { where: string | null; places: Places | null }) {
  const { data, reload } = useLoad(() => rpc<Storm[]>("storm_now"), "storms"), [hours, setHours] = useState("24"), [busy, setBusy] = useState(false);
  useFresh(reload);
  const on = data?.find((s) => s.council === where), wide = where ? data?.find((s) => !s.council) : undefined, name = where ? council(places, where) : "all of Sri Lanka";
  async function set(n: number, done: string) {
    setBusy(true);
    try { await staffRpc("set_storm", { p_council: where, p_hours: n }); toast(done); } catch (e) { toast(w[codeOf(e)]); }
    await reload(); setBusy(false);
  }
  if (!data) return null;
  return <section className={`card storm-switch${on ? " on" : ""}`}><Icon name="road_flooded" /><div><h2>{on ? "Storm mode is on" : "Heavy rain coming?"}</h2>
    <p>{on ? `For ${name}, until ${date(on.until, true)}.` : `Storm mode puts floods, blocked drains, fallen trees and open manholes first, and shows emergency numbers to citizens in ${name}.`}{wide && !on && ` It is already on for the whole country, until ${date(wide.until, true)}.`}</p></div>
    {on ? <button disabled={busy} onClick={() => set(0, "Storm mode is off.")}>Turn it off</button> : <div className="row"><select aria-label="For how long" value={hours} onChange={(e) => setHours(e.target.value)}>{[["12", "12 hours"], ["24", "1 day"], ["48", "2 days"], ["72", "3 days"]].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <button disabled={busy} onClick={() => { if (where || confirm("Turn storm mode on for every council in Sri Lanka?")) void set(Number(hours), "Storm mode is on. Citizens see it now."); }}>Turn on</button></div>}</section>;
}

export function TroubleSpots({ where, places, all }: { where: string; places: Places | null; all: boolean }) {
  const { data } = useLoad(() => staffRpc<Trouble[]>("trouble_spots", { p_council: where || null }), where);
  if (!data?.length) return null;
  return <section className="card"><h2>These keep breaking</h2><p className="mute">Three times or more at one spot in a year. A lasting repair may cost less than the next patch.</p>
    <ul className="attention trouble">{data.map((t) => <li key={t.id}><Tile c={t.category} /><span><a href={`#/staff/c/${t.id}`}>{w[t.category]}, {t.place}</a><span className="small mute">{all && `${council(places, t.council)} · `}Last {ago(t.last_at)}{t.back > 0 && ` · reopened ${t.back}×`}</span></span><span className="ends"><b className="times nums">{t.times}×</b></span></li>)}</ul></section>;
}
