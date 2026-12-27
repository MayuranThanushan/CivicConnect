import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Council } from "../api.ts";
import { coverBeyond } from "./beyond.ts";
import type { Point } from "../places.ts";

/** Tap to place the pin. With a keyboard: arrows move the map, Enter places the pin at its centre. */
export default function MapPicker({ council, value, onPick, label }: { council: Council | undefined; value: (Point & { exact?: boolean }) | null; onPick: (p: Point) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), pin = useRef<L.Marker>(null), pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const island = L.latLngBounds([5.85, 79.4], [9.9, 82]);
    // No zoom animation: Leaflet fails if the page changes while one is running.
    const m = L.map(box.current!, { zoomAnimation: false, maxBounds: island.pad(0.3), maxBoundsViscosity: 1, minZoom: 7 }).setView([7.85, 80.75], 7);
    m.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    coverBeyond(m);
    m.on("click", (e) => pick.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    const enter = (e: KeyboardEvent) => { if (e.key === "Enter" && e.target === box.current) { const c = m.getCenter(); pick.current({ lat: c.lat, lng: c.lng }); } };
    const node = box.current!;
    node.addEventListener("keydown", enter);
    map.current = m;
    return () => { node.removeEventListener("keydown", enter); m.remove(); map.current = null; pin.current = null; };
  }, []);
  // Choosing a council moves the map there, unless the pin is already placed.
  useEffect(() => { if (council && !pin.current) map.current?.setView(council, council.kind === "desk" ? 10 : 14); }, [council]);
  useEffect(() => {
    const m = map.current;
    if (!m || !value) return;
    if (pin.current) pin.current.setLatLng(value);
    else pin.current = L.marker(value, { keyboard: false, icon: L.divIcon({ className: "pin", iconSize: [28, 36], iconAnchor: [14, 36], html: '<svg viewBox="0 0 28 36" aria-hidden="true"><path d="M14 35 4 20a12 12 0 1 1 20 0z" fill="#17181a" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="4.500" fill="#f86308"/></svg>' }) }).addTo(m);
    // Zoom in after each tap until streets are clear, so a pin on the wrong street is easy to see and correct.
    const zoom = m.getZoom();
    if (zoom < 17 || !m.getBounds().contains(value)) m.setView(value, value.exact || zoom >= 13 ? Math.max(17, zoom) : zoom + 4);
  }, [value]);
  return <div ref={box} className="map pick-here" role="application" aria-label={label} />;
}
