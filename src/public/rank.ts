import type { Overview, Spot } from "../api.ts";

export const isLive = (s: Spot["status"]) => ["submitted", "assigned", "in_progress", "reopened"].includes(s);
export const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
type Row = Overview["councils"][number];
export type Order = "most" | "fast" | "best";
export const FEW = 5;
/** Most reports first, or quickest, or largest part fixed. A council with only a few reports is no fair winner, so those come last. */
export function ranked(rows: Row[], by: Order): Row[] {
  if (by === "most") return rows;
  const few = (c: Row) => Number(c.received < FEW), score = (c: Row) => (by === "fast" ? c.days ?? Infinity : -c.fixed / c.received);
  return [...rows].sort((a, b) => few(a) - few(b) || (score(a) === score(b) ? b.received - a.received : score(a) - score(b)));
}
