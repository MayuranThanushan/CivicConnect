import { useEffect, useState, type FormEvent } from "react";
import { codeOf, staffRpc, type Department, type Places, type Profile, type Role, type StaffRow } from "../api.ts";
import { Title, useLoad } from "../ui.tsx";
import { Choice, council, CouncilChoice, departmentName, departmentOptions, Face, ROLES, w } from "./shared.tsx";

const BLANK = { email: "", name: "", role: "" as Role | "", council: "", department: "" };

export function People({ me, places, leave }: { me: Profile; places: Places | null; leave: () => void }) {
  const { data, error, reload } = useLoad(() => staffRpc<StaffRow[]>("list_staff"), "staff");
  const [form, setForm] = useState(BLANK), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [done, setDone] = useState("");
  const set = (k: keyof typeof BLANK) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  async function run(name: string, args: object, message: string) {
    setBusy(true); setProblem(""); setDone("");
    try { await staffRpc(name, args); setDone(message); setForm(BLANK); }
    catch (e) { const c = codeOf(e); setProblem(c === "no_account" ? "Nobody has a confirmed account with this email yet. Ask them to create one on the public site first." : c === "not_allowed" ? "You cannot change this person. They may belong to another council." : w[c]); }
    await reload(); setBusy(false);
  }
  const save = (e: FormEvent) => { e.preventDefault(); void run("save_staff", { p_email: form.email, p_name: form.name, p_role: form.role, p_council: me.council ?? (form.council || null), p_department: form.department || null }, `${form.name} is saved.`); };
  const roles = Object.entries(ROLES).filter(([k]) => k !== "admin" || me.role === "admin"), needsCouncil = !me.council && form.role !== "admin", hasDepartment = form.role === "field" || form.role === "officer";
  return <><div className="head"><div><Title>Staff</Title><p className="lead">Who can sign in to the workspace, and what they can do.</p></div></div>
    {error && <p className="err" role="alert">{w[error]}</p>}
    <div className="split"><div className="sheet"><table className="queue"><thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Access</th></tr></thead>
      <tbody>{data?.map((s) => <tr key={s.id} className={s.active ? "" : "off"}><th scope="row"><span className="row"><Face name={s.name} /><span><b>{s.name}</b><br /><span className="small mute">{s.email}</span></span></span></th><td>{ROLES[s.role]}<div className="small mute">{[s.department && departmentName(s.department as Department), !me.council && s.council && council(places, s.council)].filter(Boolean).join(", ")}</div></td>
        <td>{s.me ? "You" : <span className="row"><button className="alt" disabled={busy} onClick={() => { setDone(""); setProblem(""); setForm({ email: s.email ?? "", name: s.name, role: s.role, council: s.council ?? "", department: s.department ?? "" }); document.getElementById("s-name")?.focus(); }}>Edit</button> <button className={s.active ? "danger" : "alt"} disabled={busy} onClick={() => run("set_staff_active", { p_user: s.id, p_active: !s.active }, s.active ? `${s.name} can no longer sign in to the workspace.` : `${s.name} has access again.`)}>{s.active ? "Turn off" : "Turn on"}</button></span>}</td></tr>)}</tbody></table></div>
      <form className="card" onSubmit={save}><h2>Add or change a person</h2><p className="small mute">They first create a normal account on the public site. Then enter the same email here to give them a role.</p>
        <label htmlFor="s-email">Email</label><input id="s-email" type="email" required value={form.email} onChange={(e) => set("email")(e.target.value)} />
        <label htmlFor="s-name">Name</label><input id="s-name" required maxLength={80} value={form.name} onChange={(e) => set("name")(e.target.value)} />
        <Choice id="s-role" label="Role" options={roles} value={form.role} set={set("role")} />
        {needsCouncil && <CouncilChoice id="s-council" label="Council" places={places} value={form.council} set={set("council")} />}
        {hasDepartment && <Choice id="s-department" label="Department" options={departmentOptions} value={form.department} set={set("department")} all={form.role === "officer" ? "All departments" : "Choose"} />}
        <p className="err" role="alert">{problem}</p><p role="status">{done}</p>
        <button className="wide" disabled={busy || !form.role || (needsCouncil && !form.council) || (form.role === "field" && !form.department)}>Save person</button></form></div></>;
}
