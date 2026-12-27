// What counts as a good answer. The database checks the same things again, because a browser can be bypassed.
import type { Point } from "./places.ts";
import { project, SHAPES } from "./island.ts";

const letters = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;
const hasLink = (s: string) => /https?:|www\.|[a-z0-9]\.(com|net|org|lk|info|xyz|ru|cn)\b|<\s*[/!a-z]|javascript:/i.test(s);
const hasContact = (s: string) => /(\+94|\b0)([ -]?[0-9]){9}(?![0-9])|\S@\S+\.\S/.test(s);
/** The same letter over and over. */
const mashed = (s: string) => letters(s) >= 3 && new Set(s.toLowerCase().match(/\p{L}/gu)).size < 2;

// Bad language in the three languages. The database holds the same lists (0007_wider.sql), and a test compares them.
export const RUDE_STARTS = "fuck|motherfuck|fck|fuk|bullshit|shit|asshole|arsehole|bitch|bastard|whore|cunt|faggot|nigger|dickhead|huththa|huththi|huththo|ponnaya|pakaya|hukana|pundai|thevidiya|thevadiya";
export const RUDE_WORDS = ["slut", "sluts", "pussy", "wanker", "nigga", "porn", "porno", "penis", "blowjob", "hutta", "hutti", "hutto", "pakayo", "ponnayo", "wesi", "vesi", "wesige", "vesige", "hukapan", "keriya", "punda", "oththa", "ommala", "koothi", "lavada",
  "හුත්ත", "හුත්තා", "හුත්තෝ", "හුත්තො", "හුත්ති", "හුත්තිගේ", "හුකන", "හුකන්න", "හුකපන්", "පකයා", "පකයෝ", "පොන්නයා", "පොන්නයෝ", "වේසි", "වේසිගේ", "වේසාවි", "කැරියා", "කැරියෝ", "புண்டை", "புண்ட", "தேவடியா", "தேவிடியா", "ஓத்தா", "ஒத்தா", "கூதி", "ஓம்மால", "லவடா"];
const starts = new RegExp(`^(${RUDE_STARTS})`), SWAP: Record<string, string> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };
/** Also when it is spelled out, stretched or written with signs. */
export function rude(s: string) {
  const parts = s.toLowerCase().replace(/[\u200b-\u200d\ufeff*]/g, "").replace(/[013457@$]/g, (c) => SWAP[c]!).replace(/(.)\1{2,}/gu, "$1").split(/[\s\d!-/:-@[-`{-~–—…“”‘’]+/);
  return parts.some((x) => RUDE_WORDS.includes(x) || starts.test(x)) || /fuck|shit|cunt|bitch|porn/.test(parts.filter((x) => x.length === 1).join(""));
}
/** What is wrong with something a person wrote, as the name of the message to show. Nothing if it is fine. */
export const badText = (s: string) => (rude(s) ? "rude" : hasLink(s) ? "noLinks" : mashed(s) ? "mashed" : null);
export const badPlace = (s: string) => badText(s) ?? (hasContact(s) ? "noContact" : letters(s) < 3 ? "needPlace" : null);

/** A Sri Lankan mobile or landline as 0771234567, or nothing if it is not one. */
export function phoneLK(text: string) {
  const n = text.replace(/[\s().-]/g, "").replace(/^(?:\+|00)94/, "0");
  return /^0(?:7\d|[1-689]\d)\d{7}$/.test(n) ? n : null;
}
export const goodName = (s: string) => letters(s) >= 2 && s.trim().length <= 80 && !/\d/.test(s) && !badText(s);
export const goodEmail = (s: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s.trim()) && s.trim().length <= 254;
export function goodPassword(p: string, email = "") {
  const who = email.trim().toLowerCase().split("@")[0]!;
  return p.length >= 10 && new Set(p).size >= 4 && !(who.length > 3 && p.toLowerCase().includes(who));
}
export const enoughWords = (s: string) => letters(s) >= 10;
/** "cmb 1024" becomes CMB-1024. Nothing if it cannot be a reference. */
export function reference(text: string) {
  const m = text.trim().toUpperCase().match(/^([A-Z]{3,4})[\s-]*(\d{1,9})$/);
  return m && `${m[1]}-${m[2]}`;
}

const rings = Object.entries(SHAPES).map(([id, d]) => ({ id, rings: d.split("M").filter(Boolean).map((r) => r.replace(/z/gi, "").split("L").map((p) => p.trim().split(/[ ,]+/).map(Number) as [number, number])) }));
const inside = (x: number, y: number, r: [number, number][]) => { let yes = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i]!, [c, d] = r[j]!; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes; } return yes; };
const gap = (x: number, y: number, [a, b]: [number, number], [c, d]: [number, number]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };

/** The district a point is in. The drawing is rough, so a point just off the coast counts as the nearest district. Nothing at sea or abroad. */
export function districtAt(p: Point): string | null {
  const { x, y } = project(p);
  const hit = rings.find((s) => s.rings.some((r) => inside(x, y, r)));
  if (hit) return hit.id;
  // Nainativu, Analaitivu and Eluvaitivu are too small for the drawing.
  if (p.lat > 9.45 && p.lat < 9.75 && p.lng > 79.62 && p.lng < 80) return "jaffna";
  let best = 2.5, id: string | null = null; // about 2.8 km
  for (const s of rings) for (const r of s.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const g = gap(x, y, r[i]!, r[j]!); if (g < best) { best = g; id = s.id; } }
  return id;
}
/** District outlines as map positions, for hiding everything that is not Sri Lanka. */
export const outlines = () => rings.flatMap((s) => s.rings.map((r) => r.map(([x, y]) => [9.9 - y / 100, 79.5 + x / 99.058] as [number, number])));
