import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { codeOf, rpc, signedIn, staffRpc, type Category, type Nearby } from "../api.ts";
import { Icon } from "../icons.tsx";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { councilName, covers, guess, placeName, usePlaces, type Point } from "../places.ts";
import { Title } from "../ui.tsx";
import { newToken, remember } from "./saved.ts";
import type { Page } from "./Site.tsx";

const MapPicker = lazy(() => import("./MapPicker.tsx"));

/** Used by citizens, and by staff taking a complaint by phone or in person. "only" is the one council that staff member works for. */
export function Form({ w, lang, start, category: first, staff, only }: Page & { start?: Point; category?: Category; staff?: boolean; only?: string | null }) {
  const { places, failed, retry } = usePlaces();
  // One token for the whole form: sending twice still makes one complaint.
  const [token] = useState(newToken);
  const [category, setCategory] = useState<Category | null>(first ?? null);
  const [district, setDistrict] = useState(""), [councilId, setCouncil] = useState("");
  const [point, setPoint] = useState<(Point & { exact?: boolean }) | null>(null);
  const [place, setPlace] = useState(""), [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<string | null>(null), [near, setNear] = useState<Nearby[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [guessed, setGuessed] = useState(false), [noLocation, setNoLocation] = useState(false), [handOver, setHandOver] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  const council = places?.councils.find((c) => c.id === councilId), info = places?.categories.find((c) => c.code === category);
  const far = Boolean(council && point && !covers(council, point));
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "center" }); }, [error]);
  useEffect(() => {
    if (!places) return;
    const mine = places.councils.find((c) => c.id === only);
    if (mine) { setDistrict(mine.district); setCouncil(mine.id); }
    // A poster can name its own place. A place outside Sri Lanka just leaves the pin to the person.
    if (start && guess(places, start)) pick({ ...start, exact: true });
  }, [places]);
  // Only a helpful extra: if this check fails, the form carries on without it.
  useEffect(() => {
    setNear([]);
    if (!point || !category) return;
    let current = true;
    rpc<Nearby[]>("nearby_issues", { p_category: category, p_lat: point.lat, p_lng: point.lng }).then((found) => { if (current) setNear(found); }, () => {});
    return () => { current = false; };
  }, [point, category]);

  function finish(ref: string, saved: Category) {
    if (staff) { setHandOver(ref); scrollTo(0, 0); return; }
    remember({ token, ref, category: saved });
    location.replace(`#/t/${token}`);
  }
  async function join(n: Nearby) {
    setError(""); setBusy("sending");
    try {
      const r = await rpc<{ ref: string; category: Category }>("join_report", { p_token: token, p_issue: n.id });
      finish(r.ref, r.category);
    } catch (e) { setBusy(""); if (codeOf(e) === "changed") setNear((list) => list.filter((x) => x.id !== n.id)); setError(w[codeOf(e)]); }
  }
  function pick(p: Point & { exact?: boolean }) {
    setPoint(p); setNoLocation(false);
    if (only || (councilId && !guessed)) return;
    const c = places && guess(places, p);
    if (c) { setDistrict(c.district); setCouncil(c.id); setGuessed(true); }
  }
  function locate() {
    const bad = () => { setBusy(""); setNoLocation(true); };
    if (!navigator.geolocation) return bad();
    setBusy("locating");
    navigator.geolocation.getCurrentPosition((p) => { setBusy(""); pick({ lat: p.coords.latitude, lng: p.coords.longitude, exact: true }); }, bad, { enableHighAccuracy: true, timeout: 15_000 });
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setError(""); setBusy("photo");
    try { setPhoto(await shrinkPhoto(file)); } catch { setError(w.bad_photo); }
    setBusy("");
  }
  async function send() {
    if (!category || !council || !point || !place.trim()) return setError(w.need);
    if (far) return setError(w.outside_area);
    if (category === "other" && !description.trim()) return setError(w.needWords);
    setError(""); setBusy("sending");
    try {
      const { ref } = await (staff ? staffRpc : rpc)<{ ref: string }>(staff ? "staff_report" : "create_report",
        { p_token: token, p_council: council.id, p_category: category, p_lat: point.lat, p_lng: point.lng, p_place: place, p_description: description, p_photo: photo });
      finish(ref, category);
    } catch (e) { setBusy(""); setError(w[codeOf(e)]); }
  }

  if (handOver) {
    const link = `${location.origin}${location.pathname}#/t/${token}`;
    return <><Title>Complaint saved</Title><p className="big"><strong>{handOver}</strong></p>
      <p>Give the citizen this reference and private link. They need the link to confirm the fix. It cannot be shown again.</p>
      <label htmlFor="link">Private link</label><input id="link" readOnly value={link} onFocus={(e) => e.target.select()} />
      <div className="row tabs"><a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Your complaint ${handOver}. Follow it here: ${link}`)}`}>Send on WhatsApp</a><a className="btn alt" href="#/staff/list">Back to complaints</a></div></>;
  }
  const options = places?.councils.filter((c) => c.district === district) ?? [], desk = options.find((c) => c.kind === "desk");
  return <>
    <Title>{staff ? "New complaint by phone or in person" : w.nav_report}</Title>
    {failed && <p className="err" role="alert">{w.offline} <button className="alt" onClick={retry}>{w.retry}</button></p>}
    <section className="card"><fieldset><legend className="step">1. {w.type}</legend><div className="pick">{(places?.categories ?? []).map(({ code }) =>
      <label key={code}><input type="radio" name="category" checked={category === code} onChange={() => setCategory(code)} /><Icon name={code} /><span>{w[code]}</span></label>)}</div></fieldset></section>

    <section className="card"><h2 className="step">2. {w.where}</h2>
      <button className="alt" disabled={busy === "locating" || !places} onClick={locate}><Icon name="pin" /> {busy === "locating" ? w.wait : w.locate}</button>
      {noLocation && <p className="small warn" role="status">{w.noLocation}</p>}
      {!only && <div className="two-fields"><div><label htmlFor="district">{w.district}</label><select id="district" value={district} onChange={(e) => { setDistrict(e.target.value); setCouncil(""); setGuessed(false); }}><option value="">{w.choose}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select></div>
        <div><label htmlFor="council">{w.council}</label><select id="council" value={councilId} disabled={!district} onChange={(e) => { setCouncil(e.target.value); setGuessed(false); }}><option value="">{w.choose}</option>{options.map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select></div></div>}
      {!only && desk && <p className="small mute">{w.councilHelp.replace("{0}", councilName(desk, w, lang))}</p>}
      <p className="small warn" role="status">{far ? w.outside_area : guessed ? w.guessed : ""}</p>
      <p className="lab">{w.tap}</p>
      <div className="mapbox"><Suspense fallback={w.wait}><MapPicker council={council} value={point} onPick={pick} label={w.tap} /></Suspense></div>
      {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
        {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
        <p className="small">{w.nearNo}</p></div>}
      <label htmlFor="place">{w.place}</label><input id="place" maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" /></section>

    <section className="card"><h2 className="step">3. {w.details}</h2>
      <label htmlFor="more">{w.desc}</label><textarea id="more" rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
      <p className="lab">{w.photo}</p>
      {photo && <img className="preview" src={photoUrl(photo)} alt={w.yourPhoto} />}
      <input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      <label className="btn alt" htmlFor="photo">{busy === "photo" ? w.wait : photo ? w.change : w.take}</label>
      <p className="small mute">{w.warn}</p></section>

    {info && council && <p>{w.goesTo}: <b>{councilName(council, w, lang)}</b>, {w[`d_${info.department}`]}</p>}
    <p ref={alert} className="err" role="alert">{error}</p>
    <button className="wide" disabled={busy !== "" || !places} onClick={send}>{busy === "sending" ? w.sending : w.send}</button>
    {!staff && <p className="small mute after">{w.privacy} {!signedIn() && w.guestNote} <a href="#/privacy">{w.privacyLink}</a></p>}
  </>;
}
