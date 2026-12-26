// Reports made on this phone.
import type { Category } from "../api.ts";

export type Saved = { token: string; ref: string; category: Category };
const MINE = "civicconnect.reports";
export const mine = (): Saved[] => { try { return JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch { return []; } };
export const remember = (r: Saved) => { try { localStorage.setItem(MINE, JSON.stringify([r, ...mine().filter((x) => x.token !== r.token)].slice(0, 50))); } catch { /* the page still shows the link */ } };
export const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const forgetAll = () => { try { localStorage.removeItem(MINE); } catch { /* private mode */ } };
