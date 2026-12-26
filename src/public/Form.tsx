import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { codeOf, rpc, signedIn, staffRpc, type Category, type Nearby } from "../api.ts";
import { Icon, Tile } from "../icons.tsx";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { councilName, covers, guess, placeName, usePlaces, type Point } from "../places.ts";
import { Title, toast } from "../ui.tsx";
import { draft, newToken, remember, saveDraft } from "./saved.ts";
import type { Page } from "./Site.tsx";

const MapPicker = lazy(() => import("./MapPicker.tsx"));

/** Used by citizens, and by staff taking a complaint by phone or in person. "only" is the one council that staff member works for. */
export function Form({ w, lang, start, category: first, staff, only }: Page & { start?: Point; category?: Category; staff?: boolean; only?: string | null }) {
  const { places, failed, retry } = usePlaces();
  // One token for the whole form: sending twice still makes one complaint.
  const [token] = useState(newToken);
  // Drafts are only for citizens: staff computers are shared.
  const [kept, setKept] = useState(() => (staff || first || start ? null : draft())), heading = useRef<HTMLHeadingElement>(null), extras = useRef(1);
  const [step, setStep] = useState(kept?.step ?? (first ? 2 : 1)), [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | null>(first ?? kept?.category ?? null);
  const [district, setDistrict] = useState(kept?.district ?? ""), [councilId, setCouncil] = useState(kept?.council ?? "");
  const [point, setPoint] = useState<(Point & { exact?: boolean }) | null>(kept?.point ?? null);
  const [place, setPlace] = useState(kept?.place ?? ""), [description, setDescription] = useState(kept?.description ?? "");
  const [photos, setPhotos] = useState<string[]>([]), [near, setNear] = useState<Nearby[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [guessed, setGuessed] = useState(false), [noLocation, setNoLocation] = useState(false), [handOver, setHandOver] = useState("");
  const alert = useRef<HTMLParagraphElement>(null);
  const council = places?.councils.find((c) => c.id === councilId), info = places?.categories.find((c) => c.code === category);
  const far = Boolean(council && point && !covers(council, point));
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "center" }); }, [error]);
  useEffect(() => { if (!staff && (category || place || description) && !first) saveDraft({ step, category, district, council: councilId, point: point && { lat: point.lat, lng: point.lng }, place, description }); }, [step, category, district, councilId, point, place, description]);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { scrollTo(0, 0); heading.current?.focus({ preventScroll: true }); } moved.current = true; }, [step]);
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
    remember({ token, ref, category: saved }); saveDraft(null); toast(w.sent.replace("{0}", ref));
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
    try { const p = await shrinkPhoto(file); setPhotos((list) => [...list, p].slice(0, 3)); } catch { setError(w.bad_photo); }
    setBusy("");
  }
  /** What is still missing in a step, or nothing. */
  const missing = (n: number) => n === 1 ? (category ? "" : w.needType) : n === 2 ? (!council || !point || !place.trim() ? w.needSpot : far ? w.outside_area : "") : n === 3 && category === "other" && !description.trim() ? w.needWords : "";
  function next() { const m = missing(step); setError(m); if (!m) setStep(step + 1); }
  const go = (n: number) => { setError(""); setStep(n); };
  async function send() {
    for (const n of [1, 2, 3]) { const m = missing(n); if (m) { setStep(n); return setError(m); } }
    setError(""); setBusy("sending");
    try {
      const { ref } = await (staff ? staffRpc : rpc)<{ ref: string }>(staff ? "staff_report" : "create_report",
        { p_token: token, p_council: council!.id, p_category: category, p_lat: point!.lat, p_lng: point!.lng, p_place: place, p_description: description, p_photo: photos[0] ?? null });
      // The complaint is safe now. If a further photo fails, it can be added on the next page.
      try { for (; extras.current < photos.length; extras.current++) await rpc("add_evidence", { p_token: token, p_photo: photos[extras.current] }); } catch { toast(w.photoLater); }
      finish(ref, category!);
    } catch (e) { setBusy(""); setError(w[codeOf(e)]); }
  }

  if (handOver) {
    const link = `${location.origin}${location.pathname}#/t/${token}`;
    return <><Title>Complaint saved</Title><div className="card after"><p>Reference</p><p><strong className="nums">{handOver}</strong></p>
      <p>Give the citizen this reference and private link. They need the link to confirm the fix. It cannot be shown again.</p>
      <label htmlFor="link">Private link</label><input id="link" readOnly value={link} onFocus={(e) => e.target.select()} />
      <div className="row after"><a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Your complaint ${handOver}. Follow it here: ${link}`)}`}>Send on WhatsApp</a><a className="btn alt" href="#/staff/list">Back to complaints</a></div></div></>;
  }
  const options = places?.councils.filter((c) => c.district === district) ?? [], desk = options.find((c) => c.kind === "desk");
  const word = search.trim().toLowerCase(), shown = (places?.categories ?? []).filter(({ code }) => !word || w[code].toLowerCase().includes(word));
  const heads = [w.type, w.where, w.details, w.check];
  return <>
    <Title>{staff ? "New complaint by phone or in person" : w.nav_report}</Title>
    <ol className="progress" aria-hidden="true">{heads.map((h, i) => <li key={h} className={i < step ? "on" : ""} />)}</ol>
    {failed && <p className="err" role="alert">{w.offline} <button className="link" onClick={retry}>{w.retry}</button></p>}
    {kept && <div className="note blue row"><span>{w.draft}</span><button className="alt push" onClick={() => { saveDraft(null); setKept(null); setCategory(null); setDistrict(""); setCouncil(""); setPoint(null); setPlace(""); setDescription(""); go(1); }}>{w.startOver}</button></div>}
    <section className="card"><p className="small mute">{w.stepOf.replace("{0}", String(step))}</p><h2 ref={heading} tabIndex={-1}>{heads[step - 1]}</h2>

    {step === 1 && <><div className="search"><Icon name="search" /><input type="search" aria-label={w.find} placeholder={w.find} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <fieldset><legend className="hidden">{w.type}</legend><div className="pick">{shown.map(({ code }) => <label key={code}><input type="radio" name="category" checked={category === code} onChange={() => { setCategory(code); setError(""); }} /><Tile c={code} /><span>{w[code]}</span></label>)}</div></fieldset>
      {places && shown.length === 0 && <p className="mute">{w.noMatch} <button className="link" onClick={() => setSearch("")}>{w.all}</button></p>}</>}

    {step === 2 && <><button className="alt" disabled={busy === "locating" || !places} onClick={locate}><Icon name="locate" />{busy === "locating" ? w.wait : w.locate}</button>
      {noLocation && <p className="small warn after" role="status">{w.noLocation}</p>}
      <p className="lab">{w.tap}</p>
      <div className="mapbox"><Suspense fallback={w.wait}><MapPicker council={council} value={point} onPick={pick} label={w.tap} /></Suspense></div>
      {!only && <div className="two-fields"><div><label htmlFor="district">{w.district}</label><select id="district" value={district} onChange={(e) => { setDistrict(e.target.value); setCouncil(""); setGuessed(false); }}><option value="">{w.choose}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select></div>
        <div><label htmlFor="council">{w.council}</label><select id="council" value={councilId} disabled={!district} onChange={(e) => { setCouncil(e.target.value); setGuessed(false); }}><option value="">{w.choose}</option>{options.map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select></div></div>}
      <p className="small warn" role="status">{far ? w.outside_area : guessed ? w.guessed : ""}</p>
      {!only && desk && <p className="small mute">{w.councilHelp.replace("{0}", councilName(desk, w, lang))}</p>}
      {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
        {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
        <p className="small">{w.nearNo}</p></div>}
      <label htmlFor="place">{w.place}</label><input id="place" maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" /></>}

    {step === 3 && <><p className="lab">{w.photo}</p>
      {photos.length > 0 && <div className="thumbs">{photos.map((p, i) => <figure key={i}><span className="shot"><img src={photoUrl(p)} alt={i ? `${w.yourPhoto} ${i + 1}` : w.yourPhoto} /></span><button type="button" className="off" aria-label={w.dropPhoto} onClick={() => setPhotos(photos.filter((_, n) => n !== i))}><Icon name="x" /></button></figure>)}</div>}
      {photos.length < 3 && <div className="after"><input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="drop" htmlFor="photo"><Icon name="camera" />{busy === "photo" ? w.wait : photos.length ? w.addPhoto : w.take}<span className="small mute">{w.photoMax}</span></label></div>}
      <p className="small mute">{w.warn}</p>
      <label htmlFor="more">{w.desc}</label><textarea id="more" rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></>}

    {step === 4 && council && category && info && <><dl className="check"><Line n={1} name={w.problem}><span className="row"><Tile c={category} small />{w[category]}</span></Line>
      <Line n={2} name={w.where}>{place}<div className="small mute">{w.goesTo}: {councilName(council, w, lang)}, {w[`d_${info.department}`]}</div></Line>
      <Line n={3} name={w.details}>{description || (!photos.length && "–")}{photos.length > 0 && <span className="thumbs after">{photos.map((p, i) => <span className="shot" key={i}><img src={photoUrl(p)} alt={`${w.yourPhoto} ${i + 1}`} /></span>)}</span>}</Line></dl>
      {!staff && <p className="small mute">{w.privacy} {!signedIn() && w.guestNote} <a href="#/privacy">{w.privacyLink}</a></p>}</>}
    </section>
    <p ref={alert} className="err" role="alert">{error}</p>
    <div className="nav-row">{step > 1 ? <button className="alt bigger" disabled={busy === "sending"} onClick={() => go(step - 1)}>{w.back}</button> : <span />}
      {step < 4 ? <button className="bigger" disabled={!places || busy !== ""} onClick={next}>{w.next}</button> : <button className="go bigger" disabled={busy !== "" || !places} onClick={send}>{busy === "sending" ? w.sending : w.send}</button>}</div>
  </>;
  function Line({ n, name, children }: { n: number; name: string; children: React.ReactNode }) { return <div><div><dt>{name}</dt><dd>{children}</dd></div><button type="button" className="link push" onClick={() => go(n)} aria-label={`${w.edit}: ${name}`}>{w.edit}</button></div>; }
}
