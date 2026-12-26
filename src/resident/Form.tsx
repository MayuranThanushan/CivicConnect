import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { COUNCIL, codeOf, rpc, staffRpc, type Category, type Council, type Nearby } from "../api.ts";
import type { Words } from "../i18n.ts";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { Title, useLoad } from "../ui.tsx";
import { inside, type Point } from "./area.ts";
import { newToken, remember } from "./saved.ts";

const MapPicker = lazy(() => import("./MapPicker.tsx"));

/** Used by residents, and by staff taking a report by phone, who may not have a photo. */
export function Form({ w, start, staff }: { w: Words; start?: Point; staff?: boolean }) {
  const council = useLoad(() => rpc<Council>("get_council", { p_council: COUNCIL }), "council");
  // One token for the whole form: sending twice still makes one report.
  const [token] = useState(newToken);
  const [category, setCategory] = useState<Category | null>(null);
  const [point, setPoint] = useState<Point | null>(null);
  const [place, setPlace] = useState(""), [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<string | null>(null), [near, setNear] = useState<Nearby[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [mapNote, setMapNote] = useState("");
  const [handOver, setHandOver] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "center" }); }, [error]);

  // A poster can name its own place. A place outside the trial just leaves the pin to the person.
  useEffect(() => { if (council.data && start) pick(start); }, [council.data]);
  // Only a helpful extra: if this check fails, the form carries on without it.
  useEffect(() => {
    setNear([]);
    if (!point) return;
    let current = true;
    rpc<Nearby[]>("nearby_issues", { p_council: COUNCIL, p_lat: point.lat, p_lng: point.lng }).then((found) => { if (current) setNear(found); }, () => {});
    return () => { current = false; };
  }, [point]);
  function finish(ref: string, saved: Category) {
    if (staff) { setHandOver(ref); scrollTo(0, 0); return; }
    remember({ token, ref, category: saved });
    location.replace(`#/t/${token}`);
  }
  async function join(n: Nearby) {
    setError(""); setBusy("sending");
    try {
      const r = await rpc<{ ref: string; category: Category }>("join_report", { p_council: COUNCIL, p_token: token, p_issue: n.id });
      finish(r.ref, r.category);
    } catch (e) { setBusy(""); if (codeOf(e) === "changed") setNear((list) => list.filter((x) => x.id !== n.id)); setError(w[codeOf(e)]); }
  }
  function pick(p: Point) {
    if (council.data && !inside(council.data, p)) return setMapNote(w.outside_area);
    setMapNote(""); setPoint(p);
  }
  function locate() {
    const failed = () => { setBusy(""); setMapNote(w.noLocation); };
    if (!navigator.geolocation) return failed();
    setBusy("locating");
    navigator.geolocation.getCurrentPosition((p) => { setBusy(""); pick({ lat: p.coords.latitude, lng: p.coords.longitude }); }, failed, { enableHighAccuracy: true, timeout: 15_000 });
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setError(""); setBusy("photo");
    try { setPhoto(await shrinkPhoto(file)); } catch { setError(w.bad_photo); }
    setBusy("");
  }
  async function send() {
    if (!category || !point || !place.trim() || (!photo && !staff)) return setError(w.need);
    setError(""); setBusy("sending");
    try {
      const { ref } = await (staff
        ? staffRpc<{ ref: string }>("staff_report", { p_token: token, p_category: category, p_lat: point.lat, p_lng: point.lng, p_place: place, p_description: description, p_photo: photo })
        : rpc<{ ref: string }>("create_report", { p_council: COUNCIL, p_token: token, p_category: category, p_lat: point.lat, p_lng: point.lng, p_place: place, p_description: description, p_photo: photo }));
      finish(ref, category);
    } catch (e) { setBusy(""); setError(w[codeOf(e)]); }
  }

  if (handOver) {
    const link = `${location.origin}${location.pathname}#/t/${token}`;
    return <><Title>Report saved</Title><p><b>{handOver}</b></p>
      <p>Give the resident this reference and private link. They need the link to confirm the fix. It cannot be shown again.</p>
      <label htmlFor="link">Private link</label><input id="link" readOnly value={link} onFocus={(e) => e.target.select()} />
      <div className="row tabs"><a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Your garbage report ${handOver}. Follow it here: ${link}`)}`}>Send on WhatsApp</a><a className="btn alt" href="#/staff">Back to jobs</a></div></>;
  }
  return <>
    <a className="back" href={staff ? "#/staff" : "#/"}>← {staff ? "All jobs" : w.back}</a><Title>{staff ? "New report by phone or in person" : w.start}</Title>
    {council.error && !council.data && <p className="err" role="alert">{w[council.error]} <button className="alt" onClick={council.reload}>{w.retry}</button></p>}
    <fieldset><legend>{w.type}</legend>{(council.data?.categories ?? []).map((c) =>
      <label className="choice" key={c}><input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />{w[c]}</label>)}</fieldset>
    <div className="lab">{w.where}</div><p className="small mute">{w.tap}</p>
    <button className="alt" disabled={busy === "locating"} onClick={locate}>{busy === "locating" ? w.wait : w.locate}</button>
    <p className="small warn" role="status">{mapNote}</p>
    <div className="mapbox">{council.data && <Suspense fallback={w.wait}><MapPicker council={council.data} value={point} onPick={pick} label={w.tap} /></Suspense>}</div>
    {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
      {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
      <p className="small">{w.nearNo}</p></div>}
    <label htmlFor="place">{w.place}</label><input id="place" maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" />
    <div className="lab">{w.photo}{staff && " (optional)"}</div>
    {photo && <img className="preview" src={photoUrl(photo)} alt={w.yourPhoto} />}
    <input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
    <label className="btn alt" htmlFor="photo">{busy === "photo" ? w.wait : photo ? w.change : w.take}</label>
    <p className="small mute">{w.warn}</p>
    <label htmlFor="more">{w.desc}</label><textarea id="more" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
    <p ref={alert} className="err" role="alert">{error}</p>
    <button className="wide" disabled={busy !== "" || !council.data} onClick={send}>{busy === "sending" ? w.sending : w.send}</button>
    {!staff && <p className="small mute">{w.privacy} <a href="#/privacy">{w.privacyLink}</a></p>}
  </>;
}
