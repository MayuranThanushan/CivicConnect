import L from "leaflet";
import { outlines } from "../check.ts";

/** Covers everything that is not Sri Lanka while zoomed out. Close up the outline is too rough, so the full map shows. */
export function coverBeyond(m: L.Map) {
  const world: [number, number][] = [[-20, 40], [-20, 120], [40, 120], [40, 40]];
  const cover = L.polygon([world, ...outlines()], { stroke: false, fillOpacity: 0.88, className: "beyond", interactive: false });
  const look = () => { if (m.getZoom() <= 9) cover.addTo(m).bringToBack(); else cover.remove(); };
  m.on("zoomend", look); look();
}
