// Reports made on this phone.
import type { Category, Follow } from "../api.ts";

export type Saved = { token: string; ref: string; category: Category };
const MINE = "civicconnect.reports";
export const mine = (): Saved[] => { try { return JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch { return []; } };
export const remember = (r: Saved) => { try { localStorage.setItem(MINE, JSON.stringify([r, ...mine().filter((x) => x.token !== r.token)].slice(0, 50))); } catch { /* the page still shows the link */ } };
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
/** Private keys of questions, ideas and thanks sent from this phone. */
const NOTES = "civicconnect.notes";
export const myNotes = (): string[] => { try { return JSON.parse(localStorage.getItem(NOTES) ?? "[]"); } catch { return []; } };
export const rememberNote = (token: string) => { try { localStorage.setItem(NOTES, JSON.stringify([token, ...myNotes()].slice(0, 25))); } catch { /* private mode */ } };
export const forgetAll = () => { try { localStorage.removeItem(MINE); localStorage.removeItem(NOTES); } catch { /* private mode */ } };

/** The street this phone looks at. It never leaves the phone unless someone with an account follows it. */
const STREET = "civicconnect.street";
export const myStreet = (): Follow | null => { try { const s: Follow | null = JSON.parse(localStorage.getItem(STREET) ?? "null"); return s && s.council && Number.isFinite(s.lat) && Number.isFinite(s.lng) && [500, 1000, 2000].includes(s.radius) ? { name: s.name, council: s.council, lat: s.lat, lng: s.lng, radius: s.radius, area: s.area ?? null } : null; } catch { return null; } };
export const keepStreet = (s: Follow | null) => { try { if (s) localStorage.setItem(STREET, JSON.stringify(s)); else localStorage.removeItem(STREET); } catch { /* private mode */ } };

/** An unfinished complaint, kept on this phone for a day so a closed tab loses nothing. Its key is kept too, so sending again after a lost answer still makes one report. */
export type Draft = { at: number; token?: string; step: number; category: Category | null; district: string; council: string; point: { lat: number; lng: number } | null; place: string; description: string };
const DRAFT = "civicconnect.draft", PHOTOS = "civicconnect.draft-photos";
const clear = () => { try { localStorage.removeItem(DRAFT); localStorage.removeItem(PHOTOS); } catch { /* private mode */ } };
export function draft(): (Draft & { photos: string[] }) | null {
  try {
    const d: Draft | null = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
    if (d && Date.now() - d.at < 86_400_000) return { ...d, photos: JSON.parse(localStorage.getItem(PHOTOS) ?? "[]") };
  } catch { /* spoiled or private */ }
  clear();
  return null;
}
export const saveDraft = (d: Omit<Draft, "at"> | null) => { if (!d) return clear(); try { localStorage.setItem(DRAFT, JSON.stringify({ ...d, at: Date.now() })); } catch { /* full or private */ } };
/** Kept apart because they are large. Some phones close the page while the camera is open. */
export const savePhotos = (list: string[]) => { try { localStorage.setItem(PHOTOS, JSON.stringify(list)); } catch { try { localStorage.removeItem(PHOTOS); } catch { /* private mode */ } } };
