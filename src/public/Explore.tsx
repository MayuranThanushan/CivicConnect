import { lazy, Suspense, useMemo, useState } from "react";
import { CATEGORIES, codeOf, rpc, type Category, type Spot } from "../api.ts";
import { Tile } from "../icons.tsx";
import { nameOf, placeName, usePlaces } from "../places.ts";
import { agoIn, Blank, Skeleton, Title, toast, useLoad } from "../ui.tsx";
import { newToken, remember } from "./saved.ts";
import type { Page } from "./Site.tsx";

const LiveMap = lazy(() => import("./LiveMap.tsx"));
const OPEN = "#f07010", FIXED = "#128a60";
export const isLive = (s: Spot["status"]) => ["submitted", "assigned", "in_progress", "reopened"].includes(s);

export function Explore({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), ago = agoIn(lang);
  const [district, setDistrict] = useState(start), [category, setCategory] = useState(""), [state, setState] = useState(""), [picked, setPicked] = useState<string | null>(null), [show, setShow] = useState("map"), [busy, setBusy] = useState(false);
  const args = { p_district: district || null, p_category: category || null, p_state: state || null }, key = JSON.stringify(args);
  const { data, error, reload } = useLoad(() => rpc<Spot[]>("public_issues", args), key);
  const marks = useMemo(() => (data ?? []).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, colour: isLive(s.status) ? OPEN : FIXED, size: Math.min(13, 6 + s.people), title: `${w[s.category]}, ${s.ref}` })), [data, w]);
  async function join(s: Spot) {
    setBusy(true);
    const token = newToken();
    try { const r = await rpc<{ ref: string; category: Category }>("join_report", { p_token: token, p_issue: s.id }); remember({ token, ...r }); toast(w.sent.replace("{0}", r.ref)); location.hash = `#/t/${token}`; }
    catch (e) { toast(w[codeOf(e)]); setBusy(false); void reload(); }
  }
  // The chosen one comes first, so it is in view after pressing a dot.
  const list = data && [...data].sort((a, b) => Number(b.id === picked) - Number(a.id === picked)).slice(0, 60);
  return <div className="explore" data-show={show}><div className="side"><div><Title>{w.map_t}</Title><p className="small mute after">{w.map_p}</p></div>
    <div className="seg" role="group" aria-label={w.state}>{[["", w.all], ["open", w.f_open], ["fixed", w.f_fixed]].map(([k, n]) => <button key={k} aria-pressed={state === k} onClick={() => setState(k!)}>{n}</button>)}</div>
    <div className="two-fields"><div><label htmlFor="x-district">{w.district}</label><select id="x-district" value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">{w.all}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select></div>
      <div><label htmlFor="x-category">{w.problem}</label><select id="x-category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">{w.all}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{w[c]}</option>)}</select></div></div>
    <div className="row"><b className="nums" role="status">{data && w.found.replace("{0}", String(data.length))}</b><button className="alt only-small push" onClick={() => setShow(show === "map" ? "list" : "map")}>{show === "map" ? w.asList : w.asMap}</button></div>
    {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
    {!data && !error && <Skeleton label={w.wait} />}{data?.length === 0 && <Blank icon="map">{w.noneHere}</Blank>}
    <ul>{list?.map((s) => <li key={s.id}><button className="issue" aria-pressed={s.id === picked} onClick={() => { setPicked(s.id === picked ? null : s.id); setShow("map"); }}><Tile c={s.category} /><span><b>{w[s.category]}</b><span className="small mute">{nameOf(places, s.council, w, lang)} · {ago(s.created_at)}</span><span className="row"><span className={`tag ${isLive(s.status) ? "fix_submitted" : "closed"}`}>{isLive(s.status) ? w.f_open : w.f_fixed}</span>{s.people > 1 && <span className="small mute">{w.people}: {s.people}</span>}</span></span></button>
      {s.id === picked && <Actions s={s} />}</li>)}</ul></div>
    <div className="canvas"><Suspense fallback={<span className="blank">{w.wait}</span>}><LiveMap marks={marks} selected={picked} onPick={setPicked} label={w.map_t} fit={key} /></Suspense>
      <div className="key small"><span style={{ "--c": OPEN } as React.CSSProperties}>{w.f_open}</span><span style={{ "--c": FIXED } as React.CSSProperties}>{w.f_fixed}</span></div>
      </div></div>;
  function Actions({ s }: { s: Spot }) { return <div className="row after"><a className="btn alt" href={`#/track/${s.ref}`}>{w.follow}</a>{isLive(s.status) && <button disabled={busy} onClick={() => join(s)}>{w.meToo}</button>}</div>; }
}
