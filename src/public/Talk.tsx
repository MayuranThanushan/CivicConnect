import { useEffect, useRef, useState, type FormEvent } from "react";
import { codeOf, NOTE_KINDS, rpc, type Note, type Notice } from "../api.ts";
import { badText, enoughWords } from "../check.ts";
import { Icon } from "../icons.tsx";
import { councilName, nameOf, placeName, usePlaces } from "../places.ts";
import { agoIn, dateIn, Skeleton, Title, toast, useFresh, useLoad } from "../ui.tsx";
import { myNotes, newToken, rememberNote } from "./saved.ts";
import type { Page } from "./Site.tsx";

/** Questions, ideas and thanks. "start" may name a kind and a council: thanks,cmb */
export function Ask({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), ago = agoIn(lang), [first, to = ""] = start.split(",");
  const [kind, setKind] = useState(NOTE_KINDS.find((k) => k === first) ?? "question"), [district, setDistrict] = useState(""), [council, setCouncil] = useState(""), [body, setBody] = useState("");
  const [busy, setBusy] = useState(false), [tried, setTried] = useState(false), [error, setError] = useState(""), token = useRef(newToken());
  const { data: list, reload } = useLoad(() => rpc<Note[]>("my_notes", { p_tokens: myNotes() }), "notes");
  useFresh(reload);
  useEffect(() => { const c = places?.councils.find((x) => x.id === to); if (c) { setDistrict(c.district); setCouncil(c.id); } }, [places, to]);
  const bad = badText(body), wrong = tried ? { council: !council && w.needCouncil, "ask-body": bad ? w[bad] : !enoughWords(body) && w.askNeed } : { council: "", "ask-body": "" };
  const mark = (id: keyof typeof wrong) => ({ "aria-required": true, "aria-invalid": Boolean(wrong[id]), "aria-describedby": wrong[id] ? `${id}-wrong` : undefined });
  const why = (id: keyof typeof wrong) => wrong[id] && <p id={`${id}-wrong`} className="wrong">{wrong[id]}</p>;
  async function send(e: FormEvent) {
    e.preventDefault(); setTried(true); setError("");
    if (!council) return document.getElementById(district ? "council" : "district")?.focus();
    if (bad || !enoughWords(body)) return document.getElementById("ask-body")?.focus();
    setBusy(true);
    try { await rpc("send_note", { p_token: token.current, p_council: council, p_kind: kind, p_body: body }); rememberNote(token.current); token.current = newToken(); setBody(""); setTried(false); toast(w.askSent); await reload(); }
    catch (x) { setError(w[codeOf(x)]); }
    setBusy(false);
  }
  return <><div className="head"><div><Title>{w.ask_t}</Title><p className="lead">{w.ask_p}</p></div></div>
    <div className="split"><form className="card" noValidate onSubmit={send}><fieldset><legend className="lab">{w.askKind}</legend><div className="pick three">{NOTE_KINDS.map((k) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><Icon name={k} /><span>{w[`ask_${k}`]}</span></label>)}</div></fieldset>
      <div className="two-fields"><div><label htmlFor="district">{w.district}</label><select id="district" aria-required="true" value={district} onChange={(e) => { setDistrict(e.target.value); setCouncil(""); }}><option value="">{w.choose}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select></div>
        <div><label htmlFor="council">{w.council}</label><select id="council" {...mark("council")} disabled={!district} value={council} onChange={(e) => setCouncil(e.target.value)}><option value="">{w.choose}</option>{places?.councils.filter((c) => c.district === district).map((c) => <option key={c.id} value={c.id}>{councilName(c, w, lang)}</option>)}</select></div></div>{why("council")}
      <label htmlFor="ask-body">{w.askBody}</label><textarea id="ask-body" rows={5} maxLength={1000} {...mark("ask-body")} value={body} onChange={(e) => setBody(e.target.value)} />{why("ask-body")}
      <p className="small mute after">{w.mustNote}</p><p className="err" role="alert">{error}</p>
      <div className="row"><button className="bigger" disabled={busy}>{busy ? w.sending : w.msgSend}</button><a className="small" href="#/report">{w.askBroken}</a></div></form>
      <section className="card"><h2>{w.askMine}</h2>{!list ? <Skeleton label={w.wait} rows={2} /> : !list.length ? <p className="mute">{w.askNone}</p> : <ul className="talks">{list.map((n) => <li key={n.id}>
        <div className="row"><span className="tag rejected"><Icon name={n.kind} />{w[`ask_${n.kind}`]}</span><span className="small mute">{nameOf(places, n.council, w, lang)} · {ago(n.created_at)}</span></div><p>{n.body}</p>
        {n.reply ? <div className="answer"><b>{nameOf(places, n.council, w, lang)}</b><p>{n.reply}</p></div> : <p className="small mute">{n.done_at ? w.askRead : w.askWait}</p>}</li>)}</ul>}</section></div></>;
}

/** Everything the councils have announced, for the country or one district. */
export function News({ w, lang, start }: Page & { start: string }) {
  const { places } = usePlaces(), [district, setDistrict] = useState(start), date = dateIn(lang), { data, error, reload } = useLoad(() => rpc<Notice[]>("get_notices", { p_district: district || null }), district);
  return <><div className="head"><Title>{w.news_t}</Title><select className="push short" aria-label={w.district} value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">{w.country}</option>{places?.districts.map((d) => <option key={d.id} value={d.id}>{placeName(d, lang)}</option>)}</select></div>
    {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}{!data && !error && <Skeleton label={w.wait} />}
    {data?.length === 0 && <div className="none"><p>{w.news_none}</p></div>}
    <ul className="news grid">{data?.map((n) => <li key={n.id}><span className={`tag ${n.kind}`}>{w[`nk_${n.kind}`]}</span><h2>{n.title}</h2><p>{n.body}</p><span className="small mute">{n.council ? nameOf(places, n.council, w, lang) : w.country} · {w.until} {date(n.ends_on)}</span></li>)}</ul></>;
}
