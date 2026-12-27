import { expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { dump, load, open, seal, type Query } from "../tools/backup-core.ts";
import { JPEG, send } from "./helpers.ts";

const PASSWORD = "a long test password";
const on = (db: LocalDb): Query => async (sql, params) => (await db.pg.query<Record<string, any>>(sql, params)).rows;

test("a backup restores everything into an empty database, and work carries on", async () => {
  const [from, to] = await Promise.all([createLocalDb(), createLocalDb()]);
  const officer = { userId: USERS.officer };
  const made = await send(from, { p_place: "වැල්ලවත්ත \"දුම්රිය\"\n1", p_description: "line one\nline two" });
  await from.call("assign_issue", { p_id: made.id, p_department: "waste" }, officer);
  await from.pg.query("update app.reports set ip_hash = 'secret-address'");
  // Joined to a report that was stored after it: putting it back must not depend on that order.
  const [early, late] = [await send(from, { p_category: "cemetery", p_place: "Gate one" }), await send(from, { p_category: "cemetery", p_place: "Gate two" })];
  await from.call("group_issues", { p_into: late.id, p_ids: [early.id] }, officer);
  const lines = await dump(on(from)), file = seal(lines, PASSWORD);
  expect(lines.join()).not.toContain("secret-address");
  expect(file.includes("line one")).toBe(false);

  await load(on(to), open(file, PASSWORD));
  const seen = await to.call("track_report", { p_token: made.token });
  expect(seen).toEqual(await from.call("track_report", { p_token: made.token }));
  expect(await to.call("report_photo", { p_token: made.token, p_photo: seen.photos[0].id })).toBe(JPEG);
  await to.call("start_issue", { p_id: made.id }, officer);
  expect((await to.call("check_ref", { p_ref: early.ref })).ref).toBe(late.ref);
  expect((await send(to)).ref).not.toBe(made.ref);
  expect((await dump(on(to))).length).toBeGreaterThan((await dump(on(from))).length);

  // A new project gives each person a new sign-in id. Their history must follow them.
  const renewed = "00000000-0000-4000-8000-0000000000aa";
  await to.pg.query("update app.staff set user_id = $1 where name = 'Dilani Fernando'", [renewed]);
  const log = (await to.call("get_issue", { p_id: made.id }, { userId: renewed })).events;
  expect(log.find((e: { kind: string }) => e.kind === "assigned").actor).toBe("Dilani Fernando");
  await expect(to.pg.query("update app.events set actor = $1", [USERS.waste])).rejects.toThrow("cannot be changed");

  await expect(load(on(to), open(file, PASSWORD))).rejects.toThrow("already holds reports");
  expect((await to.call("track_report", { p_token: made.token })).status).toBe("in_progress");
}, 30_000);

test("a wrong password, a changed file and a weak password are refused", () => {
  const file = seal(["settings {}"], PASSWORD);
  expect(open(file, PASSWORD)).toEqual(["settings {}"]);
  expect(() => open(file, "another long password")).toThrow("Wrong password");
  file[file.length - 1]! ^= 1;
  expect(() => open(file, PASSWORD)).toThrow("damaged");
  expect(() => open(Buffer.from("hello"), PASSWORD)).toThrow("not a CivicConnect backup");
  expect(() => seal([], "short")).toThrow("at least 12");
});
