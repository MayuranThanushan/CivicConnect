// Reports made on this phone.
import type { Category } from "../api.ts";

export type Saved = { token: string; ref: string; category: Category };
const MINE = "civicconnect.reports";
export const mine = (): Saved[] => { try { return JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch { return []; } };
export const remember = (r: Saved) => { try { localStorage.setItem(MINE, JSON.stringify([r, ...mine().filter((x) => x.token !== r.token)].slice(0, 50))); } catch { /* the page still shows the link */ } };
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const forgetAll = () => { try { localStorage.removeItem(MINE); } catch { /* private mode */ } };

/** An unfinished complaint, kept on this phone for a day so a closed tab loses nothing. Photos are not kept. */
export type Draft = { at: number; step: number; category: Category | null; district: string; council: string; point: { lat: number; lng: number } | null; place: string; description: string };
const DRAFT = "civicconnect.draft";
export const draft = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null"); return d && Date.now() - d.at < 86_400_000 ? d : null; } catch { return null; } };
export const saveDraft = (d: Omit<Draft, "at"> | null) => { try { if (d) localStorage.setItem(DRAFT, JSON.stringify({ ...d, at: Date.now() })); else localStorage.removeItem(DRAFT); } catch { /* private mode */ } };
