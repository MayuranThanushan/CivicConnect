import type { Council } from "../api.ts";
export type Point = { lat: number; lng: number };
export const inside = (c: Council, p: Point) => p.lat >= c.south && p.lat <= c.north && p.lng >= c.west && p.lng <= c.east;
