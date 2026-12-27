import { useEffect, useState, type FormEvent } from "react";
import { codeOf, staffRpc, type Notice, type Places, type Profile } from "../api.ts";
import { Icon } from "../icons.tsx";
import { Blank, Skeleton, Title, toast, useLoad } from "../ui.tsx";
import { Rounds } from "./Rounds.tsx";
import { Choice, council, CouncilChoice, date, w } from "./shared.tsx";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
const blank = () => ({ kind: "info", title: "", body: "", council: "", ends: day(7) });

export function Notices({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const { data, error, reload } = useLoad(() => staffRpc<Notice[]>("list_notices"), "notices"), [f, setF] = useState(blank), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const set = (k: keyof ReturnType<typeof blank>) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  async function run(name: string, args: object, done: string) {
    setBusy(true); setProblem("");
    try { await staffRpc(name, args); toast(done); if (name === "post_notice") setF(blank()); } catch (e) { setProblem(w[codeOf(e)]); }
    await reload(); setBusy(false);
  }
  const post = (e: FormEvent) => { e.preventDefault(); void run("post_notice", { p_council: me.council ?? (f.council || null), p_kind: f.kind, p_title: f.title, p_body: f.body, p_ends_on: f.ends }, "The notice is on the public site."); };
  return <><div className="head"><div><Title>Notices and collection days</Title><p className="lead">Short news for citizens, shown on the front page until the end date.</p></div></div>
    {(problem || error) && <p className="err" role="alert">{problem || w[error!]}</p>}
    <div className="split"><div>{!data ? <Skeleton label={w.wait} /> : data.length === 0 ? <div className="card"><Blank icon="notice">No notices yet.</Blank></div> : <ul className="news">{data.map((n) => <li key={n.id}><div className="row"><span className={`tag ${n.kind}`}>{w[`nk_${n.kind}`]}</span>{n.ended && <span className="tag rejected">Ended</span>}<button className="round push" disabled={busy} aria-label={`Delete: ${n.title}`} onClick={() => { if (confirm("Delete this notice?")) void run("remove_notice", { p_id: n.id }, "Notice deleted."); }}><Icon name="garbage_missed" /></button></div>
      <h2>{n.title}</h2><p>{n.body}</p><span className="small mute">{n.council ? council(places, n.council) : "All of Sri Lanka"} · until {date(n.ends_on)}{n.author && ` · ${n.author}`}</span></li>)}</ul>}</div>
      <form className="card" onSubmit={post}><h2>Write a notice</h2><Choice id="n-kind" label="Kind" options={[["info", "Notice"], ["works", "Works"], ["warning", "Warning"]]} value={f.kind} set={set("kind")} none />
        <label htmlFor="n-title">Title</label><input id="n-title" required minLength={3} maxLength={100} value={f.title} onChange={(e) => set("title")(e.target.value)} />
        <label htmlFor="n-body">Message</label><textarea id="n-body" required minLength={3} maxLength={600} rows={4} value={f.body} onChange={(e) => set("body")(e.target.value)} />
        {!me.council && <CouncilChoice id="n-council" label="Where" places={places} value={f.council} set={set("council")} all="All of Sri Lanka" />}
        <label htmlFor="n-ends">Show until</label><input id="n-ends" type="date" required min={day(0)} max={day(90)} value={f.ends} onChange={(e) => set("ends")(e.target.value)} />
        <button className="wide" disabled={busy}>Publish notice</button></form></div>
    <Rounds me={me} places={places} /></>;
}
