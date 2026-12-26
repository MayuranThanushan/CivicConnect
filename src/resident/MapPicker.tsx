import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Council } from "../api.ts";
import type { Point } from "./area.ts";


/** Tap to place the pin. With a keyboard: arrows move the map, Enter places the pin at its centre. */
export default function MapPicker({ council, value, onPick, label }: { council: Council; value: Point | null; onPick: (p: Point) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), pin = useRef<L.Marker>(null), pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const area = L.latLngBounds([council.south, council.west], [council.north, council.east]);
    // No zoom animation: Leaflet fails if the page changes while one is running.
    const m = L.map(box.current!, { zoomAnimation: false, maxBounds: area.pad(0.3), minZoom: 13 }).setView(area.getCenter(), 15);
    m.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    m.on("click", (e) => pick.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    const enter = (e: KeyboardEvent) => { if (e.key === "Enter" && e.target === box.current) { const c = m.getCenter(); pick.current({ lat: c.lat, lng: c.lng }); } };
    const node = box.current!;
    node.addEventListener("keydown", enter);
    map.current = m;
    return () => { node.removeEventListener("keydown", enter); m.remove(); map.current = null; pin.current = null; };
  }, [council]);
  useEffect(() => {
    const m = map.current;
    if (!m || !value) return;
    if (pin.current) pin.current.setLatLng(value);
    else pin.current = L.marker(value, { keyboard: false, icon: L.divIcon({ className: "pin", iconSize: [28, 36], iconAnchor: [14, 36], html: '<svg viewBox="0 0 28 36" aria-hidden="true"><path d="M14 35 4 20a12 12 0 1 1 20 0z" fill="#b85f00" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="4" fill="#fff"/></svg>' }) }).addTo(m);
    // Zoom in after the first tap so a pin on the wrong street is easy to see and correct.
    if (m.getZoom() < 17 || !m.getBounds().contains(value)) m.setView(value, Math.max(17, m.getZoom()));
  }, [value]);
  return <div ref={box} className="map" role="application" aria-label={label} />;
}
