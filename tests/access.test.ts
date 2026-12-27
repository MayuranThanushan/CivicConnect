import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { JPEG, newToken, send } from "./helpers.ts";

let db: LocalDb;
let issue: Awaited<ReturnType<typeof send>>;
let photo: string;
const officer = { userId: USERS.officer };
const staffCalls = (): [string, Record<string, unknown>][] => [
  ["get_issue", { p_id: issue.id }], ["staff_photo", { p_photo: photo }], ["assign_issue", { p_id: issue.id, p_department: "waste" }],
  ["start_issue", { p_id: issue.id }], ["block_issue", { p_id: issue.id, p_reason: "vehicle" }],
  ["submit_fix", { p_id: issue.id, p_photo: JPEG, p_reason: null }], ["reject_issue", { p_id: issue.id, p_reason: "not_found" }]];

beforeAll(async () => {
  db = await createLocalDb();
  issue = await send(db);
  photo = (await db.call("track_report", { p_token: issue.token })).photos[0].id;
}, 30_000);

test("another council cannot see or change anything", async () => {
  for (const [name, args] of staffCalls()) await expect(db.call(name, args, { userId: USERS.kandy }), name).rejects.toThrow("not_found");
  expect((await db.call("list_issues", { p_view: "new" }, { userId: USERS.kandy })).rows).toEqual([]);
});

test("a signed-in person who is not staff is refused", async () => {
  for (const [name, args] of [...staffCalls(), ["my_profile", {}], ["list_issues", { p_view: "open" }]] as const)
    await expect(db.call(name, args, { userId: USERS.citizen }), name).rejects.toThrow("not_allowed");
});

test("signed-out visitors can run only the resident functions", async () => {
  const { rows } = await db.pg.query<{ proname: string }>(
    "select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1");
  expect(rows.map((r) => r.proname)).toEqual(["add_evidence", "add_voice", "answer_fix", "check_ref", "council_month", "create_report", "get_notices", "get_places", "get_rounds", "join_report", "my_notes", "nearby_issues", "public_activity", "public_issues", "public_overview", "rate_fix", "report_photo", "report_voice", "send_message", "send_note", "storm_now", "street_view", "track_report", "withdraw_report"]);
});

test("no web role can reach the tables or internal functions", async () => {
  const { rows } = await db.pg.query(
    `select r from unnest(array['anon', 'authenticated']) r where has_schema_privilege(r, 'app', 'usage')
     union all select tablename from pg_tables where schemaname = 'public'
     union all select tablename from pg_tables where schemaname = 'app' and not rowsecurity`);
  expect(rows).toEqual([]);
});

test("field staff see and change only their own department's jobs, and cannot assign", async () => {
  const mine = await send(db);
  await db.call("assign_issue", { p_id: mine.id, p_department: "waste" }, officer);
  const a = { userId: USERS.waste }, b = { userId: USERS.roads };
  expect((await db.call("list_issues", { p_view: "open" }, a)).rows.map((i: any) => i.ref)).toEqual([mine.ref]);
  expect((await db.call("list_issues", { p_view: "open" }, b)).rows).toEqual([]);
  await expect(db.call("start_issue", { p_id: mine.id }, b)).rejects.toThrow("not_found");
  await expect(db.call("assign_issue", { p_id: mine.id, p_department: "waste" }, a)).rejects.toThrow("not_allowed");
  await expect(db.call("reject_issue", { p_id: mine.id, p_reason: "not_found" }, a)).rejects.toThrow("not_allowed");
});

test("a job cannot be given to an unknown department, or to someone outside it", async () => {
  await expect(db.call("assign_issue", { p_id: issue.id, p_department: "magic" }, officer)).rejects.toThrow("bad_input");
  for (const p_person of [USERS.roads, USERS.kandy, USERS.officer]) await expect(db.call("assign_issue", { p_id: issue.id, p_department: "waste", p_person }, officer)).rejects.toThrow("bad_input");
});

test("a deactivated staff member loses access", async () => {
  await db.pg.exec(`update app.staff set active = false where user_id = '${USERS.roads}'`);
  await expect(db.call("my_profile", {}, { userId: USERS.roads })).rejects.toThrow("not_allowed");
});

test("a private link opens only its own report", async () => {
  await expect(db.call("track_report", { p_token: newToken() })).rejects.toThrow("not_found");
  const second = await send(db);
  await expect(db.call("report_photo", { p_token: second.token, p_photo: photo })).rejects.toThrow("not_found");
  await expect(db.call("answer_fix", { p_token: newToken(), p_fixed: true })).rejects.toThrow("not_found");
});

test("residents never see staff names or internal ids, and tokens are not stored", async () => {
  const text = JSON.stringify(await db.call("track_report", { p_token: issue.token }));
  for (const name of ["Dilani", "Kamal"]) expect(text).not.toContain(name);
  expect(text).not.toContain(issue.id);
  const { rows } = await db.pg.query("select 1 from app.reports where token_hash = $1", [issue.token]);
  expect(rows).toEqual([]);
});

test("the activity log cannot be changed, even by the database owner", async () => {
  await expect(db.pg.exec("update app.events set note = 'x'")).rejects.toThrow("activity log");
  await expect(db.pg.exec("delete from app.events")).rejects.toThrow("activity log");
});
