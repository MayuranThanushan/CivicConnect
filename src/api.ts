export const CATEGORIES = ["garbage_missed", "garbage_dumped", "road_damage", "street_light", "drain_blocked", "road_flooded", "footpath", "tree_danger", "mosquito", "public_toilet", "animals", "park_damage", "building",
  "road_sign", "manhole", "water_leak", "vehicle", "bus_stop", "bins", "burning", "sewage", "food", "market", "land", "noise", "posters", "cemetery", "other"] as const;
export const DEPARTMENTS = ["waste", "roads", "lights", "health", "parks", "planning", "general"] as const;
export const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Department = (typeof DEPARTMENTS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = "submitted" | "assigned" | "in_progress" | "fix_submitted" | "closed" | "unconfirmed" | "reopened" | "rejected";
export type EventKind = "submitted" | "assigned" | "started" | "blocked" | "fix_submitted" | "confirmed" | "reopened" | "rejected" | "overdue" | "joined" | "others_confirmed" | "auto_closed" | "auto_confirmed" | "photo_removed" | "priority" | "transferred" | "photo_added" | "merged" | "grouped" | "voice_added" | "voice_removed";
export type Role = "field" | "officer" | "manager" | "admin";
export type Photo = { id: string; kind: "before" | "after" };
export type LogEntry = { kind: EventKind; note: string | null; at: string; actor?: string | null };
type Named = { id: string; name: string; name_si: string | null; name_ta: string | null; lat: number; lng: number };
export type District = Named;
export type Council = Named & { district: string; kind: "municipal" | "urban" | "pradeshiya" | "desk"; radius_km: number };
export type CategoryInfo = { code: Category; department: Department; fix_days: number; priority: Priority };
export type Places = { districts: District[]; councils: Council[]; categories: CategoryInfo[] };
export type Account = { name: string; phone: string | null; email: string; staff: Role | null };
type Basics = { ref: string; category: Category; council: string; status: Status; priority: Priority; created_at: string; due_at: string };
export type Progress = Basics & { updated_at: string; department: Department; people: number; events: LogEntry[] };
export type MyReport = Basics & { overdue: boolean; place: string; reply: boolean; answered: boolean };
export type Message = { body: string; at: string; staff: boolean; internal?: boolean; name?: string | null };
export type Report = Basics & { department: Department; place: string; description: string; events: LogEntry[]; photos: Photo[]; messages: Message[]; people: number; first: boolean; answered: boolean; rating: number | null; in_account: boolean };
export type Nearby = { id: string; category: Category; created_at: string; people: number; metres: number };
export type Spot = Basics & { id: string; fixed_at: string | null; people: number; lat: number; lng: number };
export type Weeks = { week: string; received: number; fixed: number }[];
export type Overview = { received: number; open: number; fixed: number; late: number; working: number; on_time: number; days: number | null; rating: number | null; rated: number; weeks: Weeks;
  districts: { id: string; received: number; open: number; fixed: number }[]; councils: { id: string; received: number; open: number; fixed: number; days: number | null }[]; categories: { id: Category; received: number; fixed: number }[];
  departments: { id: Department; received: number; fixed: number; working: number; days: number | null }[]; done: { ref: string; category: Category; council: string; fixed_at: string; days: number; on_time: boolean; rating: number | null }[] };
export type Activity = { working: number; fixed: number; happy: number; rows: { ref: string; category: Category; council: string; kind: EventKind; at: string }[] };
export const NOTE_KINDS = ["question", "idea", "thanks"] as const;
export type Note = { id: string; kind: (typeof NOTE_KINDS)[number]; council: string; body: string; created_at: string; reply: string | null; done_at: string | null; name?: string | null; author?: string | null };
export type NoticeKind = "info" | "works" | "warning";
export type Notice = { id: string; council: string | null; kind: NoticeKind; title: string; body: string; ends_on: string; created_at: string; author?: string | null; ended?: boolean };
export const ROUND_KINDS = ["mixed", "food", "recycling", "garden"] as const;
/** When a truck comes to an area. "days" are weekdays, 0 is Sunday. */
export type Round = { id: string; area: string; kind: (typeof ROUND_KINDS)[number]; days: number[]; starts: string | null };
export type Storm = { council: string | null; until: string };
/** A place someone wants news about, rounded to about 100 metres. */
export type Follow = { id?: string; name: string; council: string; lat: number; lng: number; radius: number; area: string | null };
export type StreetView = { open: number; fixed: number; rows: { ref: string; category: Category; status: Status; due_at: string; at: string; metres: number; lat: number; lng: number }[]; rounds: Round[]; storm: string | null; notices: Notice[] };
export type Month = { month: string; received: number; fixed: number; on_time: number; days: number | null; before: number; thanks: number; top: { id: Category; n: number }[] };
export type Sound = { type: string; data: string };
export type Context = { similar: { id: string; ref: string; place: string; status: Status; created_at: string; people: number; metres: number }[]; times: number; joined: { id: string; ref: string }[]; into: { id: string; ref: string } | null; voice: boolean };
export type Trouble = { id: string; ref: string; category: Category; council: string; place: string; lat: number; lng: number; times: number; back: number; last_at: string };
export type Alerts = { unread: number; rows: { id: string; ref: string | null; category: Category | null; kind: EventKind | "message" | "note_new" | "note_reply" | "notice" | "area_new" | "area_fixed"; note: string | null; at: string; unread: boolean }[] };
export type Insights = { weeks: Weeks; received: [number, number]; fixed: [number, number]; days: [number | null, number | null]; unassigned: number; districts: { id: string; open: number }[] | null;
  crew: { id: string; name: string; department: Department; council: string; open: number; overdue: number; fixed: number }[]; recent: { id: string; ref: string; category: Category; kind: EventKind; note: string | null; at: string; actor: string | null }[] };
export type View = "new" | "open" | "waiting" | "closed" | "active" | "all";
export type Flag = "late" | "unassigned" | "unanswered" | "mine";
export type Job = Basics & { id: string; department: Department; place: string; people: number; overdue: boolean; assignee: string | null; unanswered: boolean; lat: number; lng: number };
export type JobList = { counts: Record<View, number>; rows: Job[] };
export type JobDetail = Omit<Job, "unanswered"> & Pick<Report, "description" | "events" | "photos" | "messages"> & { lat: number; lng: number; assignee_id: string | null; reopened_count: number;
  contact: { name: string | null; phone: string | null } | null; crew: { id: string; name: string; department: Department }[] };
type Tally<T = string> = { id: T; received: number; open: number; overdue: number; fixed: number };
export type Dashboard = {
  days: number; decided: number; on_time: number; received: number; open: number; overdue: number; waiting: number; confirmed: number; unconfirmed: number; reopened: number; rated: number; happy: number;
  priorities: Record<Priority, number>; departments: Tally<Department>[]; councils: Tally[]; categories: { id: Category; received: number }[];
  attention: (Pick<Job, "id" | "ref" | "category" | "council" | "department" | "priority" | "place" | "due_at"> & { late_step: number; reopened_count: number; reason: string | null })[];
};
export const EXPORT_COLUMNS = ["ref", "council", "department", "category", "priority", "status", "taken_by", "created_at", "due_at", "assigned_at", "fixed_at", "closed_at", "reopened_count", "people", "rating"] as const;
export type ExportRow = Record<(typeof EXPORT_COLUMNS)[number], string | number | null>;
export type Profile = { id: string; name: string; role: Role; council: string | null; department: Department | null };
export type StaffRow = { id: string; name: string; email: string | null; role: Role; council: string | null; department: Department | null; active: boolean; me: boolean };

const BASE: string = import.meta.env.VITE_SUPABASE_URL ?? "";
const KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? "";
const KNOWN = ["bad_input", "bad_photo", "outside_area", "too_many", "guest_limit", "already", "not_found", "not_allowed", "changed", "two_step", "taken", "no_account", "rude", "paused", "too_many_notes", "three_places", "bad_voice"] as const;
export type ErrorCode = (typeof KNOWN)[number] | "offline" | "signed_out" | "bad_login" | "bad_code" | "slow_down" | "weak" | "bigPhoto" | "smallPhoto" | "blankPhoto" | "unknown";
export class ApiError extends Error { constructor(public code: ErrorCode) { super(code); } }
export const codeOf = (e: unknown): ErrorCode => (e instanceof ApiError ? e.code : "unknown");

type Session = { access: string; refresh: string; until: number };
const STORE = "civicconnect.session";
const session = (): Session | null => { try { return JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { return null; } };
export const signedIn = () => session() !== null;
const forget = () => { localStorage.removeItem(STORE); dispatchEvent(new Event("civicconnect.session")); };
/** Runs the callback whenever someone signs in or out, also in another tab. */
export function onSession(f: () => void) {
  addEventListener("civicconnect.session", f); addEventListener("storage", f);
  return () => { removeEventListener("civicconnect.session", f); removeEventListener("storage", f); };
}

async function post(path: string, body: unknown, token?: string, method = "POST") {
  const text = JSON.stringify(body);
  try {
    return await fetch(BASE + path, {
      method, body: method === "POST" || method === "PUT" ? text : undefined,
      // A photo needs minutes on a weak signal. Anything else that takes this long is not coming.
      signal: AbortSignal.timeout(text.length > 50_000 ? 240_000 : 45_000),
      headers: { "content-type": "application/json", apikey: KEY, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
  } catch { throw new ApiError("offline"); }
}

async function newSession(grant: string, body: unknown, failure: ErrorCode): Promise<Session> {
  const res = await post(`/auth/v1/token?grant_type=${grant}`, body);
  if (res.status >= 500 || res.status === 429) throw new ApiError(res.status === 429 ? "slow_down" : "unknown");
  if (!res.ok) { forget(); throw new ApiError(failure); }
  return keep(await res.json());
}
type Tokens = { access_token: string; refresh_token: string; expires_in: number };
function keep(d: Tokens): Session {
  const s = { access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000 };
  localStorage.setItem(STORE, JSON.stringify(s));
  dispatchEvent(new Event("civicconnect.session"));
  return s;
}
export const signIn = (email: string, password: string) => newSession("password", { email, password }, "bad_login");
const refused = async (res: Response) => {
  const why = await res.json().then((b) => b.error_code, () => "");
  return new ApiError(why === "user_already_exists" ? "taken" : why === "weak_password" || why === "same_password" ? "weak" : why === "insufficient_aal" ? "two_step" : res.status === 429 ? "slow_down" : "unknown");
};
const here = () => encodeURIComponent(location.origin + location.pathname);
/** Returns true when the person is signed in at once, false when they must first open the link in their email. */
export async function signUp(email: string, password: string, name: string) {
  const res = await post(`/auth/v1/signup?redirect_to=${here()}`, { email, password, data: { name } });
  if (!res.ok) throw await refused(res);
  const d = await res.json();
  if (d.access_token) keep(d);
  return Boolean(d.access_token);
}
export async function sendResetLink(email: string) {
  const res = await post(`/auth/v1/recover?redirect_to=${here()}`, { email });
  if (!res.ok) throw await refused(res);
}
export async function setPassword(password: string) {
  const res = await post("/auth/v1/user", { password }, await staffToken(), "PUT");
  if (!res.ok) throw await refused(res);
}
/** Links in emails come back with the sign-in after the "#". Returns the page to open, if this is one. */
export function arriveFromEmail(hash: string): string | null {
  const q = new URLSearchParams(hash.slice(1)), access_token = q.get("access_token"), refresh_token = q.get("refresh_token");
  if (q.has("error_code") || q.has("error")) return "#/login";
  if (!access_token || !refresh_token) return null;
  keep({ access_token, refresh_token, expires_in: Number(q.get("expires_in")) || 60 });
  return q.get("type") === "recovery" ? "#/new-password" : "#/account";
}
export async function signOut() {
  const s = session();
  forget();
  // Nor see which street this one lives in. The account still knows it.
  localStorage.removeItem("civicconnect.street");
  // The next person on this phone must not get these alerts.
  void navigator.serviceWorker?.getRegistration().then((r) => r?.pushManager?.getSubscription()).then((p) => p?.unsubscribe()).catch(() => {});
  if (s) await post("/auth/v1/logout", {}, s.access).catch(() => {});
}

let renewing: Promise<Session> | null = null;
async function staffToken() {
  const s = session();
  if (!s) throw new ApiError("signed_out");
  if (s.until - Date.now() > 60_000) return s.access;
  // A refresh token works once, so calls made together share one renewal.
  renewing ??= newSession("refresh_token", { refresh_token: s.refresh }, "signed_out").finally(() => { renewing = null; });
  return (await renewing).access;
}

/** Two-step sign-in with a free authenticator app. */
async function auth<T>(method: string, path: string, body: object = {}): Promise<T> {
  const res = await post(`/auth/v1${path}`, body, await staffToken(), method);
  if (res.status === 401) { forget(); throw new ApiError("signed_out"); }
  if (!res.ok) throw new ApiError(path.endsWith("/verify") && res.status < 500 && res.status !== 429 ? "bad_code" : "unknown");
  return res.json();
}
export type Authenticator = { id: string; setup?: { secret: string; picture: string } };
/** The person's authenticator, or a new one to set up. */
export async function authenticator(): Promise<Authenticator> {
  const { factors = [] } = await auth<{ factors?: { id: string; factor_type: string; status: string }[] }>("GET", "/user");
  const mine = factors.filter((f) => f.factor_type === "totp"), ready = mine.find((f) => f.status === "verified");
  if (ready) return { id: ready.id };
  for (const f of mine) await auth("DELETE", `/factors/${f.id}`);
  const { id, totp } = await auth<{ id: string; totp: { secret: string; qr_code: string } }>("POST", "/factors", { factor_type: "totp", friendly_name: "CivicConnect" });
  return { id, setup: { secret: totp.secret, picture: `data:image/svg+xml,${encodeURIComponent(totp.qr_code.slice(totp.qr_code.indexOf("<")))}` } };
}
export async function enterCode(id: string, code: string) {
  const challenge = await auth<{ id: string }>("POST", `/factors/${id}/challenge`);
  keep(await auth("POST", `/factors/${id}/verify`, { challenge_id: challenge.id, code }));
}

async function call<T>(name: string, args: object, token?: string): Promise<T> {
  const res = await post(`/rest/v1/rpc/${name}`, args, token);
  if (res.ok) { const text = await res.text(); return (text ? JSON.parse(text) : null) as T; }
  if (res.status === 401 && token) { forget(); throw new ApiError("signed_out"); }
  const message = await res.json().then((b) => b.message, () => "");
  throw new ApiError(KNOWN.find((k) => k === message) ?? "unknown");
}
/** For everyone. Carries the account when someone is signed in, and still works when the sign-in has run out. */
export async function rpc<T>(name: string, args: object = {}) {
  let token: string | undefined;
  if (signedIn()) try { token = await staffToken(); } catch (e) { if (codeOf(e) !== "signed_out") throw e; }
  return call<T>(name, args, token);
}
/** For pages that need someone to be signed in. */
export const staffRpc = async <T>(name: string, args: object = {}) => call<T>(name, args, await staffToken());
