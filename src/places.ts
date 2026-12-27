import { useEffect, useState } from "react";
import { districtAt } from "./check.ts";
import { codeOf, rpc, type Council, type Places } from "./api.ts";
import type { Language, Words } from "./i18n.ts";

export type Point = { lat: number; lng: number };
let once: Promise<Places> | null = null;
const STORE = "civicconnect.places";
/** The names of councils hardly change. The last copy is kept on this phone, so the form still opens without a connection. */
const load = () => rpc<Places>("get_places").then(
  (p) => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* full or private */ } return p; },
  (e) => { once = null; let kept: Places | null = null; try { kept = JSON.parse(localStorage.getItem(STORE) ?? "null"); } catch { /* spoiled */ } if (kept?.councils?.length && codeOf(e) === "offline") return kept; throw e; });
/** Districts, councils and categories. Loaded once and shared; null until they arrive. */
export function usePlaces() {
  const [places, setPlaces] = useState<Places | null>(null), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    setFailed(false);
    once ??= load();
    once.then((p) => { if (on) setPlaces(p); }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [turn]);
  return { places, failed, retry: () => setTurn((n) => n + 1) };
}
export const forgetPlaces = () => { once = null; };

type Name = { name: string; name_si: string | null; name_ta: string | null };
export const placeName = (p: Name, lang: Language) => (lang === "si" && p.name_si) || (lang === "ta" && p.name_ta) || p.name;
export const councilName = (c: Council, w: Words, lang: Language) => (c.kind === "desk" ? w.desk.replace("{0}", placeName(c, lang)) : placeName(c, lang));
export const nameOf = (places: Places | null, id: string, w: Words, lang: Language) => { const c = places?.councils.find((x) => x.id === id); return c ? councilName(c, w, lang) : "…"; };

export const metres = (a: Point, b: Point) => Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * Math.cos((b.lat * Math.PI) / 180));
export const covers = (c: Council, p: Point) => metres(p, c) <= c.radius_km * 1000;
/** A first guess from the pin: a town council if we are close to its centre, otherwise the desk of the district it is in. */
export function guess(places: Places, p: Point): Council | undefined {
  const district = districtAt(p);
  if (!district) return undefined;
  const near = places.councils.filter((c) => covers(c, p)).sort((a, b) => metres(p, a) - metres(p, b));
  return near.find((c) => c.kind !== "desk" && metres(p, c) < 6000) ?? places.councils.find((c) => c.kind === "desk" && c.district === district);
}

export type Fix = Point & { accuracy: number };
/** Where the person is. The first answer of a phone is often old or from a mast far away, so this keeps listening for a better one, up to 12 seconds. */
export function findMe(onBetter: (accuracy: number) => void = () => {}, enough = 25): Promise<Fix> {
  return new Promise((done, fail) => {
    if (!navigator.geolocation) return fail(new Error("none"));
    let best: Fix | null = null, watch = 0;
    const end = (why?: GeolocationPositionError) => { clearTimeout(timer); navigator.geolocation.clearWatch(watch); if (best) done(best); else fail(why ?? new Error("none")); };
    const timer = setTimeout(end, 12_000);
    watch = navigator.geolocation.watchPosition(({ coords: c }) => {
      if (!best || c.accuracy < best.accuracy) { best = { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy }; onBetter(c.accuracy); }
      if (best.accuracy <= enough) end();
    }, (e) => { if (e.code === 1 || !best) end(e); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 });
  });
}
export const refusedLocation = (e: unknown) => (e as { code?: number } | null)?.code === 1;

/** A place found by name. "wide" is a whole town or area: good for moving the map, too rough for a pin. */
export type Found = Point & { name: string; more: string; wide: boolean };
/** OpenStreetMap's free search. Only when the person asks for it, never while typing: that is their rule. */
export async function searchPlace(text: string, lang: Language): Promise<Found[]> {
  const q = new URLSearchParams({ q: text.trim(), format: "jsonv2", countrycodes: "lk", limit: "6", "accept-language": lang === "en" ? "en" : `${lang},en` });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error("search");
  const rows: { lat: string; lon: string; name?: string; display_name: string; boundingbox: string[] }[] = await res.json();
  return rows.map((r) => {
    const [s, n, w, e] = r.boundingbox.map(Number) as [number, number, number, number], parts = r.display_name.split(", ");
    return { lat: Number(r.lat), lng: Number(r.lon), name: r.name || parts[0]!, more: parts.slice(1, 4).join(", "), wide: metres({ lat: s, lng: w }, { lat: n, lng: e }) > 1500 };
  });
}
