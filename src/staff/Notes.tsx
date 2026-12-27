import { useEffect, useState } from "react";
import { codeOf, staffRpc, type Note, type Places } from "../api.ts";
import { badText } from "../check.ts";
import { Icon } from "../icons.tsx";
import { agoIn, Blank, Skeleton, Title, toast, useFresh, useLoad } from "../ui.tsx";
import { council, w } from "./shared.tsx";

const ago = agoIn("en");
/** Questions, ideas and thanks from citizens. */
export function Notes({ places, leave }: { places: Places | null; leave: () => void }) {
  const [done, setDone] = useState(false), { data, error, reload } = useLoad(() => staffRpc<{ waiting: number; rows: Note[] }>("list_notes", { p_done: done }), String(done));
  useFresh(reload);
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  return <><div className="head"><div><Title>Messages</Title><p className="lead">Questions, ideas and thanks from citizens. The person sees your answer on their page.</p></div>
      <div className="seg push" role="group" aria-label="Show"><button aria-pressed={!done} onClick={() => setDone(false)}>Waiting{data ? ` (${data.waiting})` : ""}</button><button aria-pressed={done} onClick={() => setDone(true)}>Done</button></div></div>
    {error && <p className="err" role="alert">{w[error]}</p>}
    {!data ? !error && <Skeleton label={w.wait} /> : !data.rows.length ? <div className="card"><Blank icon="talk">{done ? "Nothing answered yet." : "Nobody is waiting for an answer."}</Blank></div> : <ul className="notes">{data.rows.map((n) => <One key={n.id} n={n} places={places} reload={reload} />)}</ul>}</>;
}
function One({ n, places, reload }: { n: Note; places: Places | null; reload: () => Promise<void> }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), thanks = n.kind === "thanks";
  async function finish(reply: string | null) {
    const bad = reply && badText(reply);
    if (bad === "rude") return setProblem(w.rude);
    setBusy(true); setProblem("");
    try { await staffRpc("answer_note", { p_id: n.id, p_reply: reply }); toast(reply ? "Answer sent." : "Marked as read."); await reload(); } catch (e) { setProblem(codeOf(e) === "changed" ? "Someone else has already dealt with this." : w[codeOf(e)]); setBusy(false); }
  }
  return <li className="card"><div className="row"><span className={`tag ${thanks ? "closed" : n.kind === "idea" ? "works" : ""}`}><Icon name={n.kind} />{w[`ask_${n.kind}`]}</span><span className="small mute">{n.name || "Guest"} · {council(places, n.council)} · {ago(n.created_at)}</span></div>
    <p className="quote">{n.body}</p>
    {n.done_at ? n.reply ? <div className="answer"><b>{n.author ?? "Staff"}</b><p>{n.reply}</p></div> : <p className="small mute">Read by {n.author ?? "staff"}, without an answer.</p>
      : <><label htmlFor={`r-${n.id}`}>Your answer</label><textarea id={`r-${n.id}`} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /><p className="err after" role="alert">{problem}</p>
        <div className="row after"><button disabled={busy || !text.trim()} onClick={() => finish(text)}>Send answer</button><button className="alt" disabled={busy} onClick={() => finish(null)}>Mark as read</button></div></>}</li>;
}
