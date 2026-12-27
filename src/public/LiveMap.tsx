import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { coverBeyond } from "./beyond.ts";

export type Mark = { id: string; lat: number; lng: number; colour: string; size?: number; title: string };
/** Dots on a map. Everything on it is also in a list beside it, so nobody needs a mouse to use the page. */
export default function LiveMap({ marks, selected, onPick, label, fit }: { marks: Mark[]; selected?: string | null; onPick?: (id: string) => void; label: string; fit: string }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), layer = useRef<L.LayerGroup>(null), pick = useRef(onPick), seen = useRef("");
  pick.current = onPick;
  useEffect(() => {
    // No zoom animation: Leaflet fails if the page changes while one is running.
    const m = L.map(box.current!, { zoomAnimation: false, minZoom: 7, maxBounds: L.latLngBounds([4.5, 77.5], [11.2, 84]), maxBoundsViscosity: 1 }).setView([7.85, 80.75], 8);
    m.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    coverBeyond(m);
    layer.current = L.layerGroup().addTo(m); map.current = m; seen.current = "";
    const size = new ResizeObserver(() => m.invalidateSize());
    size.observe(box.current!);
    return () => { size.disconnect(); m.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const m = map.current, g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    for (const k of marks) {
      const on = k.id === selected;
      const dot = L.circleMarker(k, { radius: (k.size ?? 7) + (on ? 4 : 0), color: on ? "#17181a" : "#fff", weight: on ? 3 : 2, fillColor: k.colour, fillOpacity: 0.95 }).bindTooltip(document.createTextNode(k.title) as unknown as HTMLElement).addTo(g);
      dot.on("click", () => pick.current?.(k.id));
      if (on) dot.bringToFront();
    }
    // Move the view only when the filters change, not on every refresh.
    if (marks.length && seen.current !== fit) { seen.current = fit; m.fitBounds(L.latLngBounds(marks.map((k) => [k.lat, k.lng])), { maxZoom: 15, padding: [24, 24] }); }
  }, [marks, selected, fit]);
  useEffect(() => { const k = marks.find((x) => x.id === selected), m = map.current; if (k && m && (!m.getBounds().contains(k) || m.getZoom() < 12)) m.setView(k, Math.max(13, m.getZoom())); }, [selected]);
  return <div ref={box} className="map" role="application" aria-label={label} />;
}
