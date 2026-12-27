import { expect, test } from "vitest";
import { ranked } from "../src/public/Results.tsx";

const c = (id: string, received: number, fixed: number, days: number | null) => ({ id, received, open: received - fixed, fixed, days });
const rows = [c("big", 40, 20, 6), c("good", 10, 9, 4), c("quick", 8, 4, 2), c("stuck", 6, 0, null), c("tiny", 1, 1, 0.5)];
const order = (by: "most" | "fast" | "best") => ranked(rows, by).map((r) => r.id);

test("a council with only a few reports never comes first for speed or for its part fixed", () => {
  expect(order("most")).toEqual(["big", "good", "quick", "stuck", "tiny"]);
  expect(order("fast")).toEqual(["quick", "good", "big", "stuck", "tiny"]);
  expect(order("best")).toEqual(["good", "big", "quick", "stuck", "tiny"]);
});
