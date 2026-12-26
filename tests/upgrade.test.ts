import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";
import { createLocalDb } from "../dev/local-db.ts";
import { report } from "./helpers.ts";

test("a database from the first version keeps its reports", async () => {
  // Rebuild the first version exactly as it was set up then, including one report.
  const pg = await PGlite.create();
  const old = readFileSync(new URL("./version1.sql", import.meta.url), "utf8");
  const file = (p: string) => readFileSync(new URL(`../supabase/${p}`, import.meta.url), "utf8");
  await pg.exec(old.replace("--MIGRATION--", () => file("migrations/0001_core.sql") + file("pilot.sql")));
  const args = report();
  await pg.query("select public.create_report($1,$2,$3,$4,$5,$6,$7,$8)", Object.values(args));
  const db = await createLocalDb({ pg });
  expect(await db.call("track_report", { p_token: args.p_token })).toMatchObject({ ref: "WEL-1001", people: 1, first: true, answered: false });
  // Opening it again changes nothing.
  const again = await createLocalDb({ pg });
  expect((await again.call("track_report", { p_token: args.p_token })).events).toHaveLength(1);
}, 30_000);
