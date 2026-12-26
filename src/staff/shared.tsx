import { DEPARTMENTS, type Department, type Job, type Places } from "../api.ts";
import { words } from "../i18n.ts";
import { nameOf } from "../places.ts";
import { dateIn } from "../public/Track.tsx";

export const w = words.en;
export const date = dateIn("en");
export const BLOCKED = [["materials", "Waiting for materials"], ["vehicle", "No vehicle"], ["access", "Cannot reach the place"], ["weather", "Bad weather"], ["other_agency", "Waiting for another agency"]];
export const ROLES = { field: "Field worker", officer: "Officer", manager: "Council manager", admin: "Administrator" };
export const status = (j: Pick<Job, "status" | "overdue">) => <><span className={`tag ${j.status}`}>{j.status === "fix_submitted" ? "Waiting for the citizen" : w[`s_${j.status}`]}</span>{j.overdue && <> <span className="tag late">Overdue</span></>}</>;
export const council = (places: Places | null, id: string) => nameOf(places, id, w, "en");
export const departmentName = (d: Department) => w[`d_${d}`];
export const departmentOptions = DEPARTMENTS.map((d) => [d, departmentName(d)]);

export function Choice({ id, label, options, value, set, all = "Choose" }: { id: string; label: string; options: string[][]; value: string; set: (v: string) => void; all?: string }) {
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => set(e.target.value)}><option value="">{all}</option>{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>;
}
/** Every council, grouped by district. */
export function CouncilChoice({ id, label, places, value, set, all }: { id: string; label: string; places: Places | null; value: string; set: (v: string) => void; all?: string }) {
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => set(e.target.value)}><option value="">{all ?? "Choose"}</option>
    {places?.districts.map((d) => <optgroup key={d.id} label={d.name}>{places.councils.filter((c) => c.district === d.id).map((c) => <option key={c.id} value={c.id}>{council(places, c.id)}</option>)}</optgroup>)}</select></div>;
}
