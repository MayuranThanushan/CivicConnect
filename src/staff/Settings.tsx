import { useEffect, useState, type FormEvent } from "react";
import { codeOf, PRIORITIES, staffRpc, type CategoryInfo, type Places, type Priority } from "../api.ts";
import { forgetPlaces } from "../places.ts";
import { say, type Said, type Tongue } from "../../supabase/functions/send-alerts/words.ts";
import { Title, useLoad } from "../ui.tsx";
import { Choice, council, date, departmentName, w } from "./shared.tsx";

const BLANK = { name: "", name_si: "", name_ta: "", kind: "", district: "", prefix: "", spot: "", radius: "10" };

export function Settings({ places, leave }: { places: Places | null; leave: () => void }) {
  const [f, setF] = useState(BLANK), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [done, setDone] = useState("");
  const set = (k: keyof typeof BLANK) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const text = (k: keyof typeof BLANK, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <><label htmlFor={`c-${k}`}>{label}</label><input id={`c-${k}`} value={f[k]} onChange={(e) => set(k)(e.target.value)} {...more} /></>;
  async function add(e: FormEvent) {
    e.preventDefault(); setBusy(true); setProblem(""); setDone("");
    const [lat, lng] = f.spot.split(",").map(Number);
    try {
      await staffRpc("add_council", { p_name: f.name, p_name_si: f.name_si, p_name_ta: f.name_ta, p_kind: f.kind, p_district: f.district, p_prefix: f.prefix.toUpperCase(), p_lat: lat, p_lng: lng, p_radius: Number(f.radius) });
      forgetPlaces(); setDone(`${f.name} is added. Reload the page to see it in every list.`); setF(BLANK);
    } catch (x) { const c = codeOf(x); if (c === "signed_out") return leave(); setProblem(c === "taken" ? "A council with this name or reference letters already exists." : w[c]); }
    setBusy(false);
  }
  return <><div className="head"><Title>Councils and rules</Title></div>
    <section className="card"><h2>Deadlines and priorities</h2><p className="small mute">For new complaints. Days are working days at normal priority. Urgent is always the next working day, high is half and low is double.</p>
      <div className="scroll"><table className="rules"><thead><tr><th scope="col">Problem</th><th scope="col">Days to fix</th><th scope="col">Starting priority</th><th scope="col"><span className="hidden">Save</span></th></tr></thead><tbody>{places?.categories.map((c) => <Rule key={c.code} c={c} leave={leave} />)}</tbody></table></div></section>
    <div className="split"><section className="card"><h2>Councils ({places?.councils.filter((c) => c.kind !== "desk").length ?? "…"})</h2><p className="small mute">Every district also has a desk for places without their own council here.</p>
      <ul className="names">{places?.councils.filter((c) => c.kind !== "desk").map((c) => <li key={c.id}>{council(places, c.id)}</li>)}</ul></section>
      <form className="card" onSubmit={add}><h2>Add a council</h2>
        {text("name", "Name", { required: true, maxLength: 80 })}{text("name_si", "Name in Sinhala", { lang: "si" })}{text("name_ta", "Name in Tamil", { lang: "ta" })}
        <Choice id="c-kind" label="Type" options={[["municipal", "Municipal council"], ["urban", "Urban council"], ["pradeshiya", "Pradeshiya sabha"]]} value={f.kind} set={set("kind")} />
        <Choice id="c-district" label="District" options={places?.districts.map((d) => [d.id, d.name]) ?? []} value={f.district} set={set("district")} />
        {text("prefix", "Reference letters, 3 or 4", { required: true, pattern: "[A-Za-z]{3,4}", placeholder: "KSB" })}{text("spot", "Centre: latitude, longitude", { required: true, pattern: "\\d+(\\.\\d+)?\\s*,\\s*\\d+(\\.\\d+)?", placeholder: "6.795, 79.940" })}{text("radius", "How far it reaches, in km", { type: "number", min: 1, max: 60, required: true })}
        <p className="err" role="alert">{problem}</p><p role="status">{done}</p><button className="wide" disabled={busy || !f.kind || !f.district}>Add council</button></form></div><Outbox /></>;
}

type Out = { email_on: boolean; sms_on: boolean; push_on: boolean; waiting: number; sent: number; failed: number; rows: { id: string; channel: "email" | "sms" | "push"; kind: Said; ref: string; state: string; problem: string | null; created_at: string; lang: Tongue }[] };
const CHANNEL = { email: "Email", sms: "Text message", push: "Phone alert" }, STATE: Record<string, [string, string]> = { waiting: ["Waiting", "assigned"], sending: ["Sending", "assigned"], sent: ["Sent", "closed"], failed: ["Not sent", "late"] };
/** What is lined up for citizens. It never shows to whom. */
function Outbox() {
  const { data, error } = useLoad(() => staffRpc<Out>("outbox_state"), "outbox");
  if (!data) return error ? <p className="err" role="alert">{w[error]}</p> : null;
  return <section className="card outbox"><h2>Alerts to citizens</h2><p className="small mute">Sent to people who asked for them. A channel starts once its service is connected and it is switched on; the deploy guide has the steps.</p>
    <ul className="channels">{([["email", data.email_on], ["sms", data.sms_on], ["push", data.push_on]] as const).map(([k, on]) => <li key={k}><b>{CHANNEL[k]}</b><span className={`tag ${on ? "closed" : "rejected"}`}>{on ? "On" : "Not connected"}</span></li>)}</ul>
    <p className="nums">{data.waiting} waiting · {data.sent} sent · {data.failed} not sent</p>
    {data.rows.length > 0 && <ul className="lined">{data.rows.map((o) => <li key={o.id}><span><b lang={o.lang}>{say(o.kind, o.ref, o.lang)}</b><span className="small mute">{CHANNEL[o.channel]} · {date(o.created_at)}{o.problem && ` · ${o.problem}`}</span></span><span className={`tag ${STATE[o.state]![1]}`}>{STATE[o.state]![0]}</span></li>)}</ul>}</section>;
}

function Rule({ c, leave }: { c: CategoryInfo; leave: () => void }) {
  const [days, setDays] = useState(String(c.fix_days)), [priority, setPriority] = useState<Priority>(c.priority), [state, setState] = useState("");
  useEffect(() => { setState(""); }, [days, priority]);
  async function save() {
    try { await staffRpc("save_category", { p_code: c.code, p_fix_days: Number(days), p_priority: priority }); forgetPlaces(); setState("Saved"); }
    catch (e) { if (codeOf(e) === "signed_out") return leave(); setState(codeOf(e) === "bad_input" ? "Use 1 to 60 days" : w[codeOf(e)]); }
  }
  return <tr><th scope="row">{w[c.code]}<div className="small mute">{departmentName(c.department)}</div></th><td><input type="number" min={1} max={60} aria-label={`Days to fix: ${w[c.code]}`} value={days} onChange={(e) => setDays(e.target.value)} /></td>
    <td><select aria-label={`Priority: ${w[c.code]}`} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{PRIORITIES.map((p) => <option key={p} value={p}>{w[`pr_${p}`]}</option>)}</select></td>
    <td><button className="alt" onClick={save}>Save</button> <span role="status" className="small">{state}</span></td></tr>;
}
