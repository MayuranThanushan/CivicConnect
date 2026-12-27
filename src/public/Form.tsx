import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { codeOf, DEPARTMENTS, rpc, signedIn, staffRpc, type Category, type Nearby, type Sound } from "../api.ts";
import { Icon } from "../icons.tsx";
import { badPlace, badText, districtAt, enoughWords } from "../check.ts";
import { photoUrl, shrinkPhoto } from "../photo.ts";
import { councilName, covers, follow, guess, placeName, refusedLocation, usePlaces, type Point } from "../places.ts";
import { Board } from "../sign.tsx";
import { Safe, Title, toast } from "../ui.tsx";
import { LocationHelp, useAllowed, type Trouble } from "./Locate.tsx";
import { PlaceSearch } from "./PlaceSearch.tsx";
import { draft, newToken, remember, saveDraft, savePhotos } from "./saved.ts";
import type { Page } from "./Site.tsx";
import { Preview } from "./Preview.tsx";
import { StormWatch } from "./StormWatch.tsx";

const MapPicker = lazy(() => import("./MapPicker.tsx")), Voice = lazy(() => import("./Voice.tsx"));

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
  const [photos, setPhotos] = useState<string[]>(kept?.photos ?? []), [near, setNear] = useState<Nearby[]>([]), [voice, setVoice] = useState<Sound | null>(null);
  const [busy, setBusy] = useState<"" | "photo" | "sending" | "locating">("");
  const [error, setError] = useState(""), [tried, setTried] = useState(0), [guessed, setGuessed] = useState(false), [noLocation, setNoLocation] = useState(""), [trouble, setTrouble] = useState<Trouble>(""), [following, setFollowing] = useState(false), [rough, setRough] = useState(0), [sure, setSure] = useState(0), [look, setLook] = useState<(Point & { zoom: number }) | null>(null), [handOver, setHandOver] = useState(""), [waiting, setWaiting] = useState(false);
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
  /** The person chose the spot, so the phone no longer moves the pin. */
  function pick(p: Point & { exact?: boolean }) { unfollow(); put(p); }
  function put(p: Point & { exact?: boolean }) {
    setPoint(p); setNoLocation(""); setTrouble(""); setRough(0); setSure(0);
    if (only || (councilId && !guessed)) return;
    const c = places && guess(places, p);
    if (c) { setDistrict(c.district); setCouncil(c.id); setGuessed(true); }
  }
  // Follows the phone until the reading is good. A rough one moves only the map, and the pin comes by itself when the phone knows better.
  const quit = useRef(() => {}), allowed = useAllowed();
  function unfollow() { quit.current(); quit.current = () => {}; setFollowing(false); setBusy((b) => (b === "locating" ? "" : b)); }
  useEffect(() => { if (step !== 2) unfollow(); }, [step]);
  useEffect(() => () => quit.current(), []);
  function locate() {
    unfollow(); setBusy("locating"); setFollowing(true); setNoLocation(""); setTrouble("");
    const end = setTimeout(() => setFollowing(false), 72_000), stop = follow((me, ready) => {
      if (!ready) return setNoLocation(w.finding.replace("{0}", String(Math.max(5, Math.round(me.accuracy)))));
      setBusy("");
      if (!districtAt(me)) { unfollow(); return setNoLocation(w.abroad); }
      if (me.accuracy <= 25) setFollowing(false);
      // A computer often knows only the town. A pin there would be wrong, so only the map moves.
      if (me.accuracy > 1000) { setLook({ ...me, zoom: me.accuracy > 8000 ? 11 : 14 }); setNoLocation(w.onlyArea.replace("{0}", String(Math.max(1, Math.round(me.accuracy / 1000))))); }
      else { put({ lat: me.lat, lng: me.lng, exact: true }); setSure(me.accuracy); setRough(me.accuracy > 60 ? Math.round(me.accuracy / 10) * 10 : 0); }
    }, (e) => { unfollow(); setNoLocation(""); setTrouble(refusedLocation(e) ? "blocked" : "off"); });
    quit.current = () => { clearTimeout(end); stop(); };
  }
  // Blocked before, and now allowed in the browser's settings: carry on without another tap.
  const before = useRef(allowed);
  useEffect(() => { if (before.current === "no" && allowed === "yes" && trouble === "blocked") locate(); before.current = allowed; }, [allowed, trouble]);
  async function choose(file: File | undefined) {
    if (!file) return;
    setError(""); setBusy("photo");
    try { const p = await shrinkPhoto(file); if (photos.includes(p)) setError(w.samePhoto); else setPhotos((list) => [...list, p].slice(0, 3)); } catch (e) { setError(w[codeOf(e)]); }
    setBusy("");
  }
  const said = (k: ReturnType<typeof badPlace>) => k && w[k as "rude"];
  /** What is wrong in a step, by the id of the field it belongs to. */
  const wrongs = (n: number): Record<string, string> => Object.fromEntries((n === 1 ? [["find", !category && w.needType]]
    : n === 2 ? [["spot", !point ? w.needPin : !districtAt(point) ? w.atSea : ""], [district ? "council" : "district", !council && w.needCouncil], ["council", far && w.outside_area], ["place", said(badPlace(place))]]
    : n === 3 ? [["more", said(badText(description)) || (category === "other" && !voice && !enoughWords(description) && w.needWords)]] : []).filter(([, m]) => m) as [string, string][]);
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
      // "Something else" needs a few words. When it was only spoken, a line says so.
      const m = voice && (await import("../more-words.ts")).more[lang], said = description.trim() || !m || category !== "other" ? description : m.voice_only;
      const { ref } = await (staff ? staffRpc : rpc)<{ ref: string }>(staff ? "staff_report" : "create_report",
        { p_token: token, p_council: council!.id, p_category: category, p_lat: point!.lat, p_lng: point!.lng, p_place: place, p_description: said, p_photo: photos[0] ?? null });
      // The complaint is safe now. If a further photo fails, it can be added on the next page.
      try { for (; extras.current < photos.length; extras.current++) await rpc("add_evidence", { p_token: token, p_photo: photos[extras.current] }); } catch { toast(w.photoLater); }
      if (m) try { await rpc("add_voice", { p_token: token, p_audio: voice.data }); } catch { toast(m.voice_later); }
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
  const groups = DEPARTMENTS.map((d) => ({ d, list: shown.filter((c) => c.department === d) })).filter((g) => g.list.length);
  const heads = [w.type, w.where, w.details, w.check];
  return <>
    <div className="filing"><div data-early={step < 4 || undefined}><Title>{staff ? "Take a call" : w.nav_report}</Title>{/* Not above the map: there it would push the pin under the buttons. */}{!staff && step !== 2 && <Preview w={w} />}{staff && <p className="lead">Write down a problem someone reports by phone or in person.</p>}
    <ol className="progress" aria-hidden="true">{heads.map((h, i) => <li key={h} className={i < step ? "on" : ""} />)}</ol>
    {failed && <p className="err" role="alert">{w.offline} <button className="link" onClick={retry}>{w.retry}</button></p>}
    {kept && <div className="note blue row"><span>{w.draft}</span><button className="alt push" onClick={() => { saveDraft(null); setKept(null); setToken(newToken()); setPhotos([]); setVoice(null); setCategory(first ?? null); setDistrict(""); setCouncil(""); setPoint(null); setPlace(""); setDescription(""); go(first ? 2 : 1); }}>{w.startOver}</button></div>}
    <section className="card"><p className="small mute">{w.stepOf.replace("{0}", String(step))}{step < 4 && ` · ${w.mustNote}`}</p><h2 className={step === 1 ? "must" : undefined} ref={heading} tabIndex={-1}>{heads[step - 1]}</h2>

    {step === 1 && <>{!staff && <StormWatch w={w} lang={lang} card />}<div className="search"><Icon name="search" /><input id="find" type="search" {...mark("find")} aria-label={w.find} placeholder={w.find} value={search} onChange={(e) => setSearch(e.target.value)} /></div>{Wrong("find")}
      <fieldset aria-required="true" role="radiogroup"><legend className="hidden">{w.type}</legend>{groups.map(({ d, list }) => <div key={d} className="kind"><h3>{w[`d_${d}`]}</h3><div className="pick">{list.map(({ code }) => <label key={code}><input type="radio" name="category" checked={category === code} onChange={() => { setCategory(code); setError(""); }} /><Icon name={code} /><span>{w[code]}</span></label>)}</div></div>)}</fieldset>
      {places && shown.length === 0 && <p className="mute">{w.noMatch} <button className="link" onClick={() => setSearch("")}>{w.all}</button></p>}</>}

    {step === 2 && <><div className="seek"><PlaceSearch w={w} lang={lang} places={places} onLook={(p) => { unfollow(); setNoLocation(""); setTrouble(""); setLook(p); }} onPin={(p, name) => { pick({ ...p, exact: true }); if (!place) setPlace(name.slice(0, 120)); }} />
        {/* The panel below has its own button while it shows. */}
        {(busy === "locating" || (!trouble && (allowed !== "ask" || point))) && <button type="button" className="alt" disabled={busy === "locating" || !places} onClick={locate}><Icon name="locate" />{busy === "locating" ? w.wait : w.locate}</button>}</div>
      <LocationHelp w={w} allowed={allowed} busy={busy === "locating"} trouble={trouble} pinned={Boolean(point)} onGo={locate} />
      <p className="small warn" role="status">{noLocation || (rough ? w.rough.replace("{0}", String(rough)) : "")}{following && busy !== "locating" && ` ${w.locKeep}`}</p>
      <p className="lab must">{w.tap}</p>
      <div className="mapbox" id="spot" tabIndex={-1} {...mark("spot")}><Safe w={w}><Suspense fallback={w.wait}><MapPicker council={council} value={point} sure={sure} look={look} onPick={pick} label={w.tap} /></Suspense></Safe></div>{Wrong("spot")}
      {!only && <div className="two-fields"><div><label htmlFor="district">{w.district}</label><select id="district" aria-required="true" {...mark("district")} value={district} onChange={(e) => { setDistrict(e.target.value); setCouncil(""); setGuessed(false); }}><option value="">{w.choose}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select>{Wrong("district")}</div>
        <div><label htmlFor="council">{w.council}</label><select id="council" aria-required="true" {...mark("council")} value={councilId} disabled={!district} onChange={(e) => { setCouncil(e.target.value); setGuessed(false); }}><option value="">{w.choose}</option>{options.map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select>{Wrong("council")}</div></div>}
      <p className="small warn" role="status">{wrong.council ? "" : far ? w.outside_area : guessed ? w.guessed : elsewhere ? w.otherDistrict.replace("{0}", placeName(elsewhere, lang)) : ""}</p>
      {!only && desk && <p className="small mute">{w.councilHelp.replace("{0}", councilName(desk, w, lang))}</p>}
      {near.length > 0 && <div className="note" role="status"><b>{w.near}</b>
        {near.map((n) => <div className="near" key={n.id}><span>{w[n.category]}<br /><span className="small">{n.metres} {w.metres} · {w.people}: {n.people}</span></span><button disabled={busy !== ""} onClick={() => join(n)}>{w.nearYes}</button></div>)}
        <p className="small">{w.nearNo}</p></div>}
      <label htmlFor="place">{w.place}</label><input id="place" aria-required="true" {...mark("place")} maxLength={120} placeholder={w.placeHelp} value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" />{Wrong("place")}</>}

    {step === 3 && <><p className="lab">{w.photo}</p>
      <div className="trio">{photos.map((p, i) => <figure key={i}><span className="shot"><img src={photoUrl(p)} alt={i ? `${w.yourPhoto} ${i + 1}` : w.yourPhoto} /></span><button type="button" className="off" aria-label={w.dropPhoto} onClick={() => setPhotos(photos.filter((_, n) => n !== i))}><Icon name="x" /></button></figure>)}
        {photos.length < 3 && <div><input className="file" type="file" id="photo" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /><label className="drop" htmlFor="photo"><Icon name="camera" /><b>{busy === "photo" ? w.wait : photos.length ? w.addPhoto : w.take}</b><span className="small mute">{w.photoMax}</span></label></div>}</div>
      <p className="small mute">{w.warn}</p>
      <label htmlFor="more">{w.desc}</label><textarea id="more" aria-required={category === "other"} {...mark("more")} rows={4} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />{Wrong("more")}{description.length > 800 && <p className="small mute nums">{description.length} / 1000</p>}{!staff && <Safe w={w}><Suspense><Voice lang={lang} value={voice} set={setVoice} /></Suspense></Safe>}</>}

    {step === 4 && council && category && info && <><dl className="check"><Line n={1} name={w.problem}><span className="row">{w[category]}</span></Line>
      <Line n={2} name={w.where}>{place}<div className="small mute">{w.goesTo}: {councilName(council, w, lang)}, {w[`d_${info.department}`]}</div></Line>
      <Line n={3} name={w.details}>{description || (!photos.length && !voice && "–")}{voice && <div className="small"><Icon name="mic" /> {w.e_voice_added}</div>}{photos.length > 0 && <span className="thumbs after">{photos.map((p, i) => <span className="shot" key={i}><img src={photoUrl(p)} alt={`${w.yourPhoto} ${i + 1}`} /></span>)}</span>}</Line></dl>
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
