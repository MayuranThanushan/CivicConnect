import type { Round } from "../api.ts";

const COLOMBO = 5.5 * 3_600_000;
/** Days until the truck comes: 0 is today, which counts until six hours after it usually starts. */
export function daysUntil(r: Pick<Round, "days" | "starts">, now = new Date()) {
  const t = new Date(now.getTime() + COLOMBO), today = t.getUTCDay(), over = t.getUTCHours() >= Number(r.starts?.slice(0, 2) ?? 6) + 6;
  return Math.min(...r.days.map((d) => { const n = (d - today + 7) % 7; return n === 0 && over ? 7 : n; }));
}
export const areasOf = (rounds: Round[]) => [...new Map(rounds.map((r) => [r.area.toLowerCase(), r.area])).values()];
/** What comes to an area, the next first. */
export const comingTo = (rounds: Round[], area: string | null, now?: Date) => rounds.filter((r) => r.area.toLowerCase() === area?.toLowerCase()).map((r) => ({ ...r, inDays: daysUntil(r, now) })).sort((a, b) => a.inDays - b.inDays || (a.starts ?? "").localeCompare(b.starts ?? ""));
