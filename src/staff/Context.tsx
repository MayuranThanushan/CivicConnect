import { useState } from "react";
import { codeOf, staffRpc, type Context, type JobDetail, type Sound } from "../api.ts";
import { Icon } from "../icons.tsx";
import { Player } from "../public/Voice.tsx";
import { agoIn, toast, useLoad } from "../ui.tsx";
import { w } from "./shared.tsx";

const ago = agoIn("en");
/** The citizen's voice message, fetched only when someone wants to hear it. */
function Heard({ id, leads, remove }: { id: string; leads: boolean; remove: () => Promise<unknown> }) {
  const [sound, setSound] = useState<Sound | null>(null), [busy, setBusy] = useState(false);
  async function run(job: () => Promise<void>) { setBusy(true); try { await job(); } catch (e) { toast(w[codeOf(e)]); } setBusy(false); }
  return <section className="card"><div className="voice"><Icon name="mic" /><div><b>The citizen left a voice message</b>
    {sound ? <Player sound={sound} label="Voice message from the citizen" /> : <button disabled={busy} onClick={() => run(async () => setSound(await staffRpc<Sound>("staff_voice", { p_id: id })))}><Icon name="play" />Listen</button>}
    {leads && <button className="link small" disabled={busy} onClick={() => { if (confirm("Delete this voice message for good?")) void run(async () => { await remove(); }); }}>Delete it, if it is unsuitable</button>}</div></div></section>;
}

/** What to know before a team goes: the same thing reported beside it, how often it came back, and a voice message. */
export function Around({ j, leads, act }: { j: JobDetail; leads: boolean; act: (name: string, args: object, whole?: boolean) => Promise<boolean> }) {
  const { data: c } = useLoad(() => staffRpc<Context>("issue_context", { p_id: j.id }), `${j.id} ${j.status} ${j.people} ${j.events.length}`), [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false);
  if (!c) return null;
  const links = (list: Context["joined"]) => list.map((x, i) => <span key={x.id}>{i > 0 && ", "}<a href={`#/staff/c/${x.id}`}>{x.ref}</a></span>);
  async function join() { setBusy(true); if (await act("group_issues", { p_into: j.id, p_ids: picked }, true)) { setPicked([]); toast("Now one job. Everyone who reported it is told when it is fixed."); } setBusy(false); }
  return <>{c.into && <p className="note">This is part of <a href={`#/staff/c/${c.into.id}`}>{c.into.ref}</a>. Work on it there.</p>}
    {c.joined.length > 0 && <p className="note">Joined to this job: {links(c.joined)}</p>}
    {c.times >= 3 && !c.into && <p className="note">Reported {c.times} times at this spot in 12 months. Think about a lasting repair.</p>}
    {c.voice && <Heard id={j.id} leads={leads} remove={() => act("remove_voice", {})} />}
    {leads && c.similar.length > 0 && <section className="card similar"><h2>Is it the same problem?</h2><p className="mute">Reported close by. Choose the ones that are the same, and one team fixes them as one job.</p>
      <ul>{c.similar.map((s) => <li key={s.id}><label><input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} /><span><b>{s.place}</b><span className="small mute">{s.ref} · {s.metres} m away · {w[`s_${s.status}`]} · {ago(s.created_at)}{s.people > 1 && ` · ${s.people} people`}</span></span></label><a href={`#/staff/c/${s.id}`} aria-label={`Open ${s.ref}`}><Icon name="right" /></a></li>)}</ul>
      <button className="wide" disabled={busy || !picked.length} onClick={join}>{picked.length ? `Make it one job with ${j.ref}` : "Choose at least one"}</button></section>}</>;
}
