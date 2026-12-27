import { expect, test } from "vitest";
import { areasOf, comingTo, daysUntil } from "../src/public/rounds.ts";

// 27 December 2026 is a Sunday. Sri Lanka is 5 hours 30 minutes ahead.
const at = (iso: string) => new Date(`${iso}+05:30`);
test("the next truck is counted in Sri Lankan days", () => {
  expect(daysUntil({ days: [1, 4], starts: "06:30" }, at("2026-12-27T10:00:00"))).toBe(1);
  // Still Sunday evening in London, already Monday here.
  expect(daysUntil({ days: [1], starts: "06:30" }, at("2026-12-28T00:30:00"))).toBe(0);
  expect(daysUntil({ days: [0], starts: null }, at("2026-12-27T11:59:00"))).toBe(0);
});
test("a truck that has already come is not announced again", () => {
  expect(daysUntil({ days: [0], starts: "06:30" }, at("2026-12-27T12:00:00"))).toBe(7);
  expect(daysUntil({ days: [0, 3], starts: "06:30" }, at("2026-12-27T20:00:00"))).toBe(3);
  expect(daysUntil({ days: [0], starts: "18:00" }, at("2026-12-27T20:00:00"))).toBe(0);
});
test("areas are listed once, and the next kind comes first", () => {
  const r = [{ id: "1", area: "Lake", kind: "mixed", days: [5], starts: null }, { id: "2", area: "lake", kind: "recycling", days: [1], starts: null }] as const, rounds = r.map((x) => ({ ...x, days: [...x.days] }));
  expect(areasOf(rounds)).toHaveLength(1);
  expect(comingTo(rounds, "LAKE", at("2026-12-27T10:00:00")).map((x) => x.kind)).toEqual(["recycling", "mixed"]);
  expect(comingTo(rounds, null)).toEqual([]);
});
