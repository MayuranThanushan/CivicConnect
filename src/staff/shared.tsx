import { DEPARTMENTS, type Department, type EventKind, type Job, type Places } from "../api.ts";
import { words } from "../i18n.ts";
import { nameOf } from "../places.ts";
import { dateIn } from "../ui.tsx";

export const w = words.en;
export const date = dateIn("en");
export const BLOCKED = [["materials", "Waiting for materials"], ["vehicle", "No vehicle"], ["access", "Cannot reach the place"], ["weather", "Bad weather"], ["other_agency", "Waiting for another agency"]];
export const LOG: Record<EventKind, string> = { submitted: "Complaint received", assigned: "Assigned", started: "Work started", blocked: "Delayed", fix_submitted: "Submitted as fixed", confirmed: "Fix confirmed", reopened: "Reopened: not fixed", rejected: "Not accepted",
  photo_removed: "Photo removed", overdue: "Late", joined: "Another citizen reported this", others_confirmed: "Another citizen says it is fixed", auto_closed: "Closed after 7 days without an answer", auto_confirmed: "Closed after 7 days, with a citizen's yes",
  priority: "Priority changed", transferred: "Moved to another council", photo_added: "Photo added by the citizen", merged: "Joined to another job", grouped: "Another report joined", voice_added: "Voice message added by the citizen", voice_removed: "Voice message removed" };
// Drafts: have native speakers check the Sinhala and Tamil.
export const REPLIES: [string, string[]][] = [
  ["English", ["Thank you for telling us. We are checking it now.", "Could you describe the exact place a little more?", "Our team will visit this week.", "Sorry for the delay. We will finish this as soon as we can."]],
  ["සිංහල", ["අප දැනුවත් කළාට ස්තුතියි. අපි දැන් එය පරීක්ෂා කරමින් සිටිමු.", "නිවැරදි ස්ථානය තව ටිකක් විස්තර කළ හැකිද?", "අපේ කණ්ඩායම මේ සතියේ පැමිණෙනු ඇත.", "ප්‍රමාදයට සමාවන්න. හැකි ඉක්මනින් අවසන් කරන්නෙමු."]],
  ["தமிழ்", ["தெரிவித்ததற்கு நன்றி. இப்போது இதைச் சரிபார்க்கிறோம்.", "சரியான இடத்தை இன்னும் சற்று விளக்க முடியுமா?", "எங்கள் குழு இந்த வாரம் வரும்.", "தாமதத்திற்கு மன்னிக்கவும். விரைவில் முடிப்போம்."]]];
export const ROLES = { field: "Field worker", officer: "Officer", manager: "Council manager", admin: "Administrator" };
export const status = (j: Pick<Job, "status" | "overdue">) => <><span className={`tag ${j.status}`}>{j.status === "fix_submitted" ? "Waiting for the citizen" : w[`s_${j.status}`]}</span>{j.overdue && <span className="tag late">Overdue</span>}</>;
export const council = (places: Places | null, id: string) => nameOf(places, id, w, "en");
export const departmentName = (d: Department) => w[`d_${d}`];
export const departmentOptions = DEPARTMENTS.map((d) => [d, departmentName(d)]);

export function Choice({ id, label, options, value, set, all = "Choose", none }: { id: string; label: string; options: string[][]; value: string; set: (v: string) => void; all?: string; none?: boolean }) {
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(e) => set(e.target.value)}>{!none && <option value="">{all}</option>}{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>;
}
/** Every council, grouped by district. */
export function CouncilChoice({ id, label, places, value, set, all, bare }: { id: string; label: string; places: Places | null; value: string; set: (v: string) => void; all?: string; bare?: boolean }) {
  return <div className="field"><label htmlFor={id} className={bare ? "hidden" : ""}>{label}</label><select id={id} value={value} onChange={(e) => set(e.target.value)}><option value="">{all ?? "Choose"}</option>
    {places?.districts.map((d) => <optgroup key={d.id} label={d.name}>{places.councils.filter((c) => c.district === d.id).map((c) => <option key={c.id} value={c.id}>{council(places, c.id)}</option>)}</optgroup>)}</select></div>;
}
export const Face = ({ name }: { name: string }) => <span className="face" aria-hidden="true">{name.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase()}</span>;
