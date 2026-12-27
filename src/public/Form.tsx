import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { codeOf, rpc, signedIn, staffRpc, type Category, type Nearby } from "../api.ts";
import { Icon } from "../icons.tsx";
import { districtAt, enoughWords, goodPlace, goodWords } from "../check.ts";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { councilName, covers, guess, placeName, usePlaces, type Point } from "../places.ts";
import { Board } from "../sign.tsx";
import { Safe, Title, toast } from "../ui.tsx";
import { draft, newToken, remember, saveDraft, savePhotos } from "./saved.ts";
import type { Page } from "./Site.tsx";

const MapPicker = lazy(() => import("./MapPicker.tsx"));

/** Used by citizens, and by staff taking a complaint by phone or in person. "only" is the one council that staff member works for. */
export function Form({ w, lang, start, category: first, staff, only }: Page & { start?: Point; category?: Category; staff?: boolean; only?: string | null }) {
  const { places, failed, retry } = usePlaces();
  // Drafts are only for citizens: staff computers are shared.
  const [kept, setKept] = useState(() => { const d = staff || start ? null : draft(); return d && (!first || d.category === first) ? d : null; }), heading = useRef<HTMLHeadingElement>(null), extras = useRef(1);
  // One token for the whole form: sending twice still makes one complaint, even after the page was closed.
  const [token, setToken] = useState(() => kept?.token ?? newToken());
  const [step, setStep] = useState(kept?.step ?? (first ? 2 : 1)), [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | null>(first ?? kept?.category ?? null);
  const [district, setDistrict] = useState(kept?.district ?? ""), [councilId, setCouncil] = useState(kept?.council ?? "");
  const [point, setPoint] = useState<(Point & { exact?: boolean }) | null>(kept?.point ?? null);
  const [place, setPlace] = useState(kept?.place ?? ""), [description, setDescription] = useState(kept?.description ?? "");
  const [photos, setPhotos] = useState<string[]>(kept?.photos ?? []), [near, setNear] = useState<Nearby[]>([]);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [tried, setTried] = useState(0), [guessed, setGuessed] = useState(false), [noLocation, setNoLocation] = useState(""), [rough, setRough] = useState(0), [handOver, setHandOver] = useState(""), [waiting, setWaiting] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null), [turn, setTurn] = useState(0);
  const council = places?.councils.find((c) => c.id === councilId), info = places?.categories.find((c) => c.code === category);
  const far = Boolean(council && point && !covers(council, point));
  useEffect(() => { if (error) alert.current?.scrollIntoView({ block: "center" }); }, [error]);
  // Arriving from a link fills some of this in. That alone does not replace an unfinished report.
  const begun = !staff && Boolean(place || description || photos.length || (category && !first && !start));
  useEffect(() => { if (begun) saveDraft({ token, step, category, district, council: councilId, point: point && { lat: point.lat, lng: point.lng }, place, description }); }, [begun, token, step, category, district, councilId, point, place, description]);
  useEffect(() => { if (begun) savePhotos(photos); }, [begun, photos]);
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
    setPoint(p); setNoLocation(""); setRough(0);
    if (only || (councilId && !guessed)) return;
    const c = places && guess(places, p);
    if (c) { setDistrict(c.district); setCouncil(c.id); setGuessed(true); }
  }
  function locate() {
    const bad = () => { setBusy(""); setNoLocation(w.noLocation); };
    if (!navigator.geolocation) return bad();
    setBusy("locating");
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      setBusy("");
      const p = { lat: c.latitude, lng: c.longitude, exact: true };
      if (!districtAt(p)) return setNoLocation(w.abroad);
      pick(p); setRough(c.accuracy > 150 ? Math.round(c.accuracy / 50) * 50 : 0);
    }, bad, { enableHighAccuracy: true, timeout: 15_000 });
  }
  async function choose(file: File | undefined) {
    if (!file) return;
    setError(""); setBusy("photo");
    try { const p = await shrinkPhoto(file); if (photos.includes(p)) setError(w.samePhoto); else setPhotos((list) => [...list, p].slice(0, 3)); } catch (e) { setError(w[codeOf(e)]); }
    setBusy("");
  }
  /** What is wrong in a step, by the id of the field it belongs to. */
  const wrongs = (n: number): Record<string, string> => Object.fromEntries((n === 1 ? [["find", !category && w.needType]]
    : n === 2 ? [["spot", !point ? w.needPin : !districtAt(point) ? w.atSea : ""], [district ? "council" : "district", !council && w.needCouncil], ["council", far && w.outside_area], ["place", !goodWords(place) ? w.noLinks : !goodPlace(place) && w.needPlace]]
    : n === 3 ? [["more", !goodWords(description) ? w.noLinks : category === "other" && !enoughWords(description) && w.needWords]] : []).filter(([, m]) => m) as [string, string][]);
  // Nothing is marked wrong until the person tries to go on. After that, each mark goes away as soon as it is put right.
  const wrong = tried === step ? wrongs(step) : {};
  const mark = (id: string) => ({ "aria-invalid": Boolean(wrong[id]), "aria-describedby": wrong[id] && `${id}-wrong` });
  const Wrong = (id: string) => wrong[id] && <p id={`${id}-wrong`} className="wrong">{wrong[id]}</p>;
  useEffect(() => { if (tried === step) { const at = document.querySelector<HTMLElement>("[aria-invalid=true]"); at?.focus(); at?.scrollIntoView({ block: "center" }); } }, [turn]);
  const stop = (n: number) => { setStep(n); setTried(n); setTurn((x) => x + 1); };
  function next() { setError(""); if (Object.keys(wrongs(step)).length) stop(step); else setStep(step + 1); }
  const go = (n: number) => { setError(""); setWaiting(false); setStep(n); };
  async function send() {
    for (const n of [1, 2, 3]) if (Object.keys(wrongs(n)).length) return stop(n);
    setError(""); setBusy("sending");
    try {
      const { ref } = await (staff ? staffRpc : rpc)<{ ref: string }>(staff ? "staff_report" : "create_report",
        { p_token: token, p_council: council!.id, p_category: category, p_lat: point!.lat, p_lng: point!.lng, p_place: place, p_description: description, p_photo: photos[0] ?? null });
      // The complaint is safe now. If a further photo fails, it can be added on the next page.
      try { for (; extras.current < photos.length; extras.current++) await rpc("add_evidence", { p_token: token, p_photo: photos[extras.current] }); } catch { toast(w.photoLater); }
      finish(ref, category!);
    } catch (e) { setBusy(""); const lost = codeOf(e) === "offline"; setWaiting(lost); setError(lost ? w.willSend : w[codeOf(e)]); }
  }
  // No connection: the report waits here and goes by itself. Not every phone says when the signal is back, so it also tries now and then.
  const again = useRef(send); again.current = send;
  useEffect(() => {
    if (!waiting || busy) return;
    const go = () => { void again.current(); }, timer = setTimeout(go, 30_000);
    addEventListener("online", go);
    return () => { clearTimeout(timer); removeEventListener("online", go); };
  }, [waiting, busy]);

  if (handOver) {
    const link = `${location.origin}${location.pathname}#/t/${token}`;
    return <><Title>Complaint saved</Title><div className="card after"><p>Reference</p><p><strong className="nums">{handOver}</strong></p>
      <p>Give the citizen this reference and private link. They need the link to confirm the fix. It cannot be shown again.</p>
      <label htmlFor="link">Private link</label><input id="link" readOnly value={link} onFocus={(e) => e.target.select()} />
      <div className="row after"><a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Your complaint ${handOver}. Follow it here: ${link}`)}`}>Send on WhatsApp</a><a className="btn alt" href="#/staff/list">Back to complaints</a></div></div></>;
  }
  const options = places?.councils.filter((c) => c.district === district) ?? [], desk = options.find((c) => c.kind === "desk");
  const pinned = point && districtAt(point), elsewhere = council && pinned && pinned !== council.district ? places?.districts.find((d) => d.id === pinned) : undefined;
  const word = search.trim().toLowerCase(), shown = (places?.categories ?? []).filter(({ code }) => !word || w[code].toLowerCase().includes(word));
  const heads = [w.type, w.where, w.details, w.check];
  return <>
    <div className="filing"><div data-early={step < 4 || undefined}><Title>{staff ? "New complaint by phone or in person" : w.nav_report}</Title>
    <ol className="progress" aria-hidden="true">{heads.map((h, i) => <li key={h} className={i < step ? "on" : ""} />)}</ol>
    {failed && <p className="err" role="alert">{w.offline} <button className="link" onClick={retry}>{w.retry}</button></p>}
    {kept && <div className="note blue row"><span>{w.draft}</span><button className="alt push" onClick={() => { saveDraft(null); setKept(null); setToken(newToken()); setPhotos([]); setCategory(first ?? null); setDistrict(""); setCouncil(""); setPoint(null); setPlace(""); setDescription(""); go(first ? 2 : 1); }}>{w.startOver}</button></div>}
    <section className="card"><p className="small mute">{w.stepOf.replace("{0}", String(step))}</p><h2 ref={heading} tabIndex={-1}>{heads[step - 1]}</h2>

    {step === 1 && <><div className="search"><Icon name="search" /><input id="find" type="search" {...mark("find")} aria-label={w.find} placeholder={w.find} value={search} onChange={(e) => setSearch(e.target.value)} /></div>{Wrong("find")}
      <fieldset><legend className="hidden">{w.type}</legend><div className="pick">{shown.map(({ code }) => <label key={code}><input type="radio" name="category" checked={category === code} onChange={() => { setCategory(code); setError(""); }} /><Icon name={code} /><span>{w[code]}</span></label>)}</div></fieldset>
      {places && shown.length === 0 && <p className="mute">{w.noMatch} <button className="link" onClick={() => setSearch("")}>{w.all}</button></p>}</>}

    {step === 2 && <><button className="alt" disabled={busy === "locating" || !places} onClick={locate}><Icon name="locate" />{busy === "locating" ? w.wait : w.locate}</button>
      <p className="small warn after" role="status">{noLocation || (rough ? w.rough.replace("{0}", String(rough)) : "")}</p>
      <p className="lab">{w.tap}</p>
      <div className="mapbox" id="spot" tabIndex={-1} {...mark("spot")}><Safe w={w}><Suspense fallback={w.wait}><MapPicker council={council} value={point} onPick={pick} label={w.tap} /></Suspense></Safe></div>{Wrong("spot")}
      {!only && <div className="two-fields"><div><label htmlFor="district">{w.district}</label><select id="district" {...mark("district")} value={district} onChange={(e) => { setDistrict(e.target.value); setCouncil(""); setGuessed(false); }}><option value="">{w.choose}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select>{Wrong("district")}</div>
        <div><label htmlFor="council">{w.council}</label><select id="council" {...mark("council")} value={councilId} disabled={!district} onChange={(e) => { setCouncil(e.target.value); setGuessed(false); }}><option value="">{w.choose}</option>{options.map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select>{Wrong("council")}</div></div>}
      <p className="small warn" role="status">{wrong.council ? "" : far ? w.outside_area : guessed ? w.guessed : elsewhere ? w.otherDistrict.replace("{0}", placeName(elsewhere, lang)) : ""}</p>
      {!only && desk && <p className="small mute">{w.councilHelp.replace("{0}", councilName(desk, w, lang))}</p>}
      {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
        {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
        <p className="small">{w.nearNo}</p></div>}
      <label htmlFor="place">{w.place}</label><input id="place" {...mark("place")} maxLength={120} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" />{Wrong("place")}</>}

    {step === 3 && <><p className="lab">{w.photo}</p>
      {photos.length > 0 && <div className="thumbs">{photos.map((p, i) => <figure key={i}><span className="shot"><img src={photoUrl(p)} alt={i ? `${w.yourPhoto} ${i + 1}` : w.yourPhoto} /></span><button type="button" className="off" aria-label={w.dropPhoto} onClick={() => setPhotos(photos.filter((_, n) => n !== i))}><Icon name="x" /></button></figure>)}</div>}
      {photos.length < 3 && <div className="after"><input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="drop" htmlFor="photo"><Icon name="camera" />{busy === "photo" ? w.wait : photos.length ? w.addPhoto : w.take}<span className="small mute">{w.photoMax}</span></label></div>}
      <p className="small mute">{w.warn}</p>
      <label htmlFor="more">{w.desc}</label><textarea id="more" {...mark("more")} rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />{Wrong("more")}{description.length > 800 && <p className="small mute nums">{description.length} / 1000</p>}</>}

    {step === 4 && council && category && info && <><dl className="check"><Line n={1} name={w.problem}><span className="row">{w[category]}</span></Line>
      <Line n={2} name={w.where}>{place}<div className="small mute">{w.goesTo}: {councilName(council, w, lang)}, {w[`d_${info.department}`]}</div></Line>
      <Line n={3} name={w.details}>{description || (!photos.length && "–")}{photos.length > 0 && <span className="thumbs after">{photos.map((p, i) => <span className="shot" key={i}><img src={photoUrl(p)} alt={`${w.yourPhoto} ${i + 1}`} /></span>)}</span>}</Line></dl>
      {!staff && <p className="small mute">{w.privacy} {!signedIn() && w.guestNote} <a href="#/privacy">{w.privacyLink}</a></p>}</>}
    </section>
    <p ref={alert} className="err" role="alert">{error}</p>
    <div className="nav-row">{step > 1 ? <button className="alt bigger" disabled={busy === "sending"} onClick={() => go(step - 1)}>{w.back}</button> : <span />}
      {step < 4 ? <button className="bigger" disabled={!places || busy !== ""} onClick={next}>{w.next}</button> : <button className="go bigger" disabled={busy !== "" || !places} onClick={send}>{busy === "sending" ? w.sending : w.send}</button>}</div></div>
    <aside><Board c={category} top={<><span>{w.yourNo}</span><b className="nums">{council ? `${council.id.toUpperCase()}-····` : "···-····"}</b></>}
      foot={category && <><span>{place || (council ? councilName(council, w, lang) : w.onBoard)}</span>{info && <span>{w.aim.replace("{0}", String(info.fix_days))}</span>}</>} /></aside></div>
  </>;
  function Line({ n, name, children }: { n: number; name: string; children: React.ReactNode }) { return <div><div><dt>{name}</dt><dd>{children}</dd></div><button type="button" className="link push" onClick={() => go(n)} aria-label={`${w.edit}: ${name}`}>{w.edit}</button></div>; }
}
