import { useState, type FormEvent } from "react";
import { codeOf, ROUND_KINDS, staffRpc, type Places, type Profile, type Round } from "../api.ts";
import { Icon } from "../icons.tsx";
import { more } from "../more-words.ts";
import { Blank, Skeleton, toast, useLoad } from "../ui.tsx";
import { Choice, council, CouncilChoice, w } from "./shared.tsx";

const m = more.en, WEEK = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]] as const;
const daysOf = (r: Round) => (r.days.length === 7 ? "Every day" : WEEK.filter(([d]) => r.days.includes(Number(d))).map(([, n]) => n).join(", "));
const blank = { area: "", kind: "mixed", days: [] as number[], starts: "" };

/** Which day the truck comes to which area. Citizens look this up and are reminded the evening before. */
export function Rounds({ me, places }: { me: Profile; places: Places | null }) {
  const [where, setWhere] = useState(me.council ?? ""), { data, error, reload } = useLoad(() => (where ? staffRpc<Round[]>("get_rounds", { p_council: where }) : Promise.resolve([])), where), [f, setF] = useState(blank), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  async function run(name: string, args: object, done: string) {
    setBusy(true); setProblem("");
    try { await staffRpc(name, args); toast(done); if (name === "save_round") setF(blank); } catch (e) { setProblem(w[codeOf(e)]); }
    await reload(); setBusy(false);
  }
  const flip = (d: number) => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] });
  function save(e: FormEvent) {
    e.preventDefault();
    if (!where) return setProblem("Choose the council first.");
    if (!f.days.length) return setProblem("Choose at least one day.");
    void run("save_round", { p_council: where, p_area: f.area, p_kind: f.kind, p_days: f.days, p_starts: f.starts || null }, "Saved. Citizens see it now.");
  }
  return <section className="rounds"><div className="head"><div><h2>Garbage collection days</h2><p className="lead">Citizens look up their area here and are reminded the evening before.</p></div>{!me.council && <div className="push"><CouncilChoice id="r-council" label="Council" places={places} value={where} set={(v) => { setWhere(v); setF(blank); }} all="Choose a council" bare /></div>}</div>
    {(problem || error) && <p className="err" role="alert">{problem || w[error!]}</p>}
    <div className="split"><section className="card">{!data ? !error && <Skeleton label={w.wait} /> : !data.length ? <Blank icon="truck">{where ? `No collection days for ${council(places, where)} yet.` : "Choose a council to see its days."}</Blank> : <ul className="lined">{data.map((r) => <li key={r.id}><span><b>{r.area}</b><span className="small mute">{m[`r_${r.kind}`]} · {daysOf(r)}{r.starts && `, from ${r.starts}`}</span></span>
        <span className="row"><button className="link" disabled={busy} aria-label={`Change: ${r.area}, ${m[`r_${r.kind}`]}`} onClick={() => { setF({ area: r.area, kind: r.kind, days: r.days, starts: r.starts ?? "" }); document.getElementById("r-area")?.focus(); }}>Change</button><button className="round" disabled={busy} aria-label={`Delete: ${r.area}, ${m[`r_${r.kind}`]}`} onClick={() => { if (confirm(`Delete ${m[`r_${r.kind}`].toLowerCase()} in ${r.area}?`)) void run("drop_round", { p_id: r.id }, "Deleted."); }}><Icon name="garbage_missed" /></button></span></li>)}</ul>}</section>
      <form className="card" onSubmit={save}><h2>Add or change</h2>
        <label htmlFor="r-area">Area or road</label><input id="r-area" required minLength={2} maxLength={60} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} />
        <Choice id="r-kind" label="What is collected" options={ROUND_KINDS.map((k) => [k, m[`r_${k}`]])} value={f.kind} set={(kind) => setF({ ...f, kind })} none />
        <p className="lab" id="r-days">Days</p><div className="switch week" role="group" aria-labelledby="r-days">{WEEK.map(([d, n]) => <button key={d} type="button" aria-pressed={f.days.includes(Number(d))} onClick={() => flip(Number(d))}>{n}</button>)}</div>
        <label htmlFor="r-starts">Usual start time (optional)</label><input id="r-starts" type="time" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} />
        <button className="wide" disabled={busy}>Save collection days</button><p className="small mute">The same area and kind again replaces the old days.</p></form></div></section>;
}
