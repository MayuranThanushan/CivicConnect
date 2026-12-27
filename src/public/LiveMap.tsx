import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Point } from "../places.ts";
import { coverBeyond } from "./beyond.ts";

export type Mark = { id: string; lat: number; lng: number; colour: string; size?: number; title: string };
type Props = {
  marks: Mark[]; selected?: string | null; onPick?: (id: string) => void; label: string;
  /** The view moves to show every mark when this changes, not on every refresh. */
  fit: string;
  /** Joins marks that would overlap into one circle with a number. The text is what the circle says when pointed at. */
  group?: string;
  /** A panel lies over the left of the map on wide screens. */
  panel?: boolean;
  here?: Point | null; onView?: (ids: string[]) => void;
};
const PANEL = 430, NEAR = 46, STREETS = 16;

/** Dots on a map. Everything on it is also in a list beside it, so nobody needs a mouse to use the page. */
export default function LiveMap(props: Props) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), layer = useRef<L.LayerGroup>(null), seen = useRef(""), late = useRef(false), still = useRef(false), now = useRef(props);
  now.current = props;
  const { marks, selected, fit, here } = props;

  // "still": nobody has moved the map since it showed every mark, so it may do that again when its size changes.
  // "late": something was chosen while the map was hidden, so it still has to move there.
  const left = () => (now.current.panel && innerWidth > 820 ? PANEL : 0);
  const shows = (m: L.Map, p: Point) => { const q = m.latLngToContainerPoint(p), s = m.getSize(); return q.x > left() + 8 && q.x < s.x - 8 && q.y > 8 && q.y < s.y - 8; };
  /** Centres on a place in the part of the map that can be seen. */
  const go = (m: L.Map, p: Point, zoom: number) => { m.setView(m.unproject(m.project(p, zoom).subtract([left() / 2, 0]), zoom), zoom); };
  const close = (m: L.Map, p: Point) => { if (!shows(m, p) || m.getZoom() < 12) go(m, p, Math.max(13, m.getZoom())); };
  const chosen = () => now.current.marks.find((k) => k.id === now.current.selected);

  function draw() {
    const m = map.current, g = layer.current, { selected, group, here } = now.current;
    if (!m || !g) return;
    g.clearLayers();
    // The chosen one is drawn last, so nothing covers it.
    const marks = [...now.current.marks].sort((a, b) => Number(a.id === selected) - Number(b.id === selected));
    const dot = (k: Mark, at: L.LatLngExpression = k) => {
      const on = k.id === selected;
      const c = L.circleMarker(at, { radius: (k.size ?? 7) + (on ? 4 : 0), color: on ? "#17181a" : "#fff", weight: on ? 3 : 2, fillColor: k.colour, fillOpacity: 0.95 }).bindTooltip(document.createTextNode(k.title) as unknown as HTMLElement).addTo(g);
      c.on("click", () => now.current.onPick?.(k.id));
    };
    if (here) L.circleMarker(here, { radius: 8, color: "#fff", weight: 3, fillColor: "#0b62d6", fillOpacity: 1, interactive: false }).addTo(g);
    if (!group) return marks.forEach((k) => dot(k));
    const zoom = m.getZoom(), close = zoom >= STREETS ? 4 : NEAR, sets: { at: L.Point; of: Mark[] }[] = [];
    for (const k of marks) {
      const at = m.project(k, zoom), set = k.id !== selected && sets.find((s) => s.of[0]!.id !== selected && s.at.distanceTo(at) < close);
      if (set) set.of.push(k); else sets.push({ at, of: [k] });
    }
    for (const { at, of } of sets) {
      if (of.length === 1) { dot(of[0]!); continue; }
      // Close up, reports on the very same spot stand in a ring, so each can be pressed.
      if (zoom >= STREETS) { const r = 10 + of.length * 3; of.forEach((k, i) => { const a = (i / of.length) * 2 * Math.PI; dot(k, m.unproject(at.add([Math.cos(a) * r, Math.sin(a) * r]), zoom)); }); continue; }
      const size = Math.round(Math.min(64, 32 + Math.sqrt(of.length) * 4)), face = document.createElement("span"), parts: string[] = [];
      let from = 0;
      for (const c of [...new Set(of.map((k) => k.colour))].sort()) { const to = from + (of.filter((k) => k.colour === c).length / of.length) * 100; parts.push(`${c} ${from}% ${to}%`); from = to; }
      face.textContent = String(of.length); face.style.setProperty("--ring", `conic-gradient(${parts.join(", ")})`);
      const area = L.latLngBounds(of.map((k) => [k.lat, k.lng]));
      L.marker(area.getCenter(), { keyboard: false, icon: L.divIcon({ className: "bunch", iconSize: [size, size], html: face }) }).bindTooltip(document.createTextNode(group.replace("{0}", String(of.length))) as unknown as HTMLElement, { offset: [size / 2, 0] }).addTo(g)
        .on("click", () => go(m, area.getCenter(), Math.min(STREETS, Math.max(zoom + 2, m.getBoundsZoom(area.pad(0.3))))));
    }
  }
  function fitAll() {
    const m = map.current, { marks, fit } = now.current;
    // Hidden, for example behind the list on a phone: wait until it is shown.
    if (!m || !marks.length || seen.current === fit || !m.getSize().x) return;
    seen.current = fit;
    m.fitBounds(L.latLngBounds(marks.map((k) => [k.lat, k.lng])), { maxZoom: 15, paddingTopLeft: [24 + left(), 24], paddingBottomRight: [24, 24] });
    still.current = true;
  }
  function tell() { const m = map.current, { onView, marks } = now.current; if (m && onView && m.getSize().x) onView(marks.filter((k) => shows(m, k)).map((k) => k.id)); }

  useEffect(() => {
    // No zoom animation: Leaflet fails if the page changes while one is running.
    const m = L.map(box.current!, { zoomAnimation: false, zoomControl: false, minZoom: now.current.group ? 6.5 : 7, zoomSnap: now.current.group ? 0.5 : 1, maxBounds: now.current.panel ? L.latLngBounds([1, 71], [14.5, 90]) : L.latLngBounds([4.5, 77.5], [11.2, 84]), maxBoundsViscosity: 1 });
    map.current = m; go(m, { lat: 7.85, lng: 80.75 }, 8);
    L.control.zoom({ position: now.current.panel ? "topright" : "topleft" }).addTo(m);
    m.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    coverBeyond(m);
    layer.current = L.layerGroup().addTo(m); seen.current = "";
    m.on("movestart", () => { still.current = false; }); m.on("zoomend", draw); m.on("moveend", tell);
    const size = new ResizeObserver(() => { m.invalidateSize(); const k = chosen(); if (still.current && !k && m.getSize().x) seen.current = ""; fitAll(); if (k && m.getSize().x) { if (late.current) close(m, k); else if (!shows(m, k)) go(m, k, m.getZoom()); late.current = false; } tell(); });
    size.observe(box.current!);
    return () => { size.disconnect(); m.remove(); map.current = null; };
  }, []);
  useEffect(() => { draw(); fitAll(); tell(); }, [marks, selected, fit, here]);
  useEffect(() => { const k = chosen(), m = map.current; late.current = !!k && !m?.getSize().x; if (k && m && !late.current) close(m, k); }, [selected]);
  useEffect(() => { if (here && map.current?.getSize().x) go(map.current, here, 14); }, [here]);
  return <div ref={box} className="map" role="application" aria-label={props.label} />;
}
