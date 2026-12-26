export type Category = "not_collected" | "overflowing" | "dumped";
export type Status = "submitted" | "assigned" | "in_progress" | "fix_submitted" | "closed" | "unconfirmed" | "reopened" | "rejected";
export type EventKind = "submitted" | "assigned" | "started" | "blocked" | "fix_submitted" | "confirmed" | "reopened" | "rejected" | "overdue" | "joined" | "others_confirmed" | "auto_closed" | "auto_confirmed";
export type Photo = { id: string; kind: "before" | "after" };
export type LogEntry = { kind: EventKind; note: string | null; at: string; actor?: string | null };
export type Council = { id: string; name: string; south: number; west: number; north: number; east: number; categories: Category[] };
export type Report = { ref: string; category: Category; place: string; description: string; status: Status; due_at: string; created_at: string; events: LogEntry[]; photos: Photo[]; people: number; first: boolean; answered: boolean };
export type Nearby = { id: string; category: Category; created_at: string; people: number; metres: number };
export type Job = { id: string; ref: string; category: Category; place: string; status: Status; lat: number; lng: number; due_at: string; created_at: string; team: string | null; overdue: boolean; people: number };
export type JobDetail = Job & Pick<Report, "description" | "events" | "photos"> & { team_id: number | null; reopened_count: number };
export type Dashboard = {
  days: number; decided: number; on_time: number; open: number; overdue: number; waiting: number; confirmed: number; unconfirmed: number; reopened: number;
  teams: { name: string; open: number; overdue: number; confirmed: number; unconfirmed: number }[];
  attention: { id: string; ref: string; category: Category; place: string; due_at: string; late_step: number; reopened_count: number; people: number; team: string | null; reason: string | null }[];
  recent: { id: string; ref: string; category: Category; place: string; created_at: string; fixed_at: string; photos: Photo[] }[];
};
export type Profile = { name: string; role: "field" | "officer" | "manager"; council: string; teams: { id: number; name: string }[] };

export const COUNCIL = "colombo";
const BASE: string = import.meta.env.VITE_SUPABASE_URL ?? "";
const KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? "";
const KNOWN = ["bad_input", "bad_photo", "outside_area", "too_many", "not_found", "not_allowed", "changed"] as const;
export type ErrorCode = (typeof KNOWN)[number] | "offline" | "signed_out" | "bad_login" | "unknown";
export class ApiError extends Error { constructor(public code: ErrorCode) { super(code); } }
export const codeOf = (e: unknown): ErrorCode => (e instanceof ApiError ? e.code : "unknown");

type Session = { access: string; refresh: string; until: number };
const STORE = "civicconnect.session";
const session = (): Session | null => { try { return JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { return null; } };
export const signedIn = () => session() !== null;

async function post(path: string, body: unknown, token?: string) {
  try {
    return await fetch(BASE + path, {
      method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(60_000),
      headers: { "content-type": "application/json", apikey: KEY, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
  } catch { throw new ApiError("offline"); }
}

async function newSession(grant: string, body: unknown, failure: ErrorCode): Promise<Session> {
  const res = await post(`/auth/v1/token?grant_type=${grant}`, body);
  if (res.status >= 500 || res.status === 429) throw new ApiError("unknown");
  if (!res.ok) { localStorage.removeItem(STORE); throw new ApiError(failure); }
  const d = await res.json();
  const s = { access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000 };
  localStorage.setItem(STORE, JSON.stringify(s));
  return s;
}
export const signIn = (email: string, password: string) => newSession("password", { email, password }, "bad_login");
export async function signOut() {
  const s = session();
  localStorage.removeItem(STORE);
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

async function call<T>(name: string, args: object, token?: string): Promise<T> {
  const res = await post(`/rest/v1/rpc/${name}`, args, token);
  if (res.ok) { const text = await res.text(); return (text ? JSON.parse(text) : null) as T; }
  if (res.status === 401 && token) { localStorage.removeItem(STORE); throw new ApiError("signed_out"); }
  const message = await res.json().then((b) => b.message, () => "");
  throw new ApiError(KNOWN.find((k) => k === message) ?? "unknown");
}
/** Resident calls carry no identity, even on a phone where staff are signed in. */
export const rpc = <T>(name: string, args: object = {}) => call<T>(name, args);
export const staffRpc = async <T>(name: string, args: object = {}) => call<T>(name, args, await staffToken());
