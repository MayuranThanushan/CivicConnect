import { beforeEach, beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { JPEG, newToken, report, send } from "./helpers.ts";

let db: LocalDb;
const officer = { userId: USERS.officer }, field = { userId: USERS.waste };
beforeAll(async () => { db = await createLocalDb(); }, 30_000);
// Each test starts with an empty area, so earlier reports are never "nearby".
beforeEach(async () => { await db.pg.exec("truncate app.events, app.photos, app.reports, app.issues cascade"); });

const clock = () => db.pg.exec("select app.run_clock()");
const track = (token: string) => db.call("track_report", { p_token: token });
const kinds = async (token: string) => (await track(token)).events.map((e: any) => e.kind + (e.kind === "overdue" ? e.note : ""));
const set = (id: string, change: string) => db.pg.exec(`update app.issues set ${change} where id = '${id}'`);
const join = async (id: string) => { const token = newToken(); await db.call("join_report", { p_token: token, p_issue: id }); return token; };
const nearby = (lat = 6.9147, lng = 79.8606) => db.call("nearby_issues", { p_category: "garbage_missed", p_lat: lat, p_lng: lng });
async function fixed(over = {}) {
  const r = await send(db, over);
  await db.call("assign_issue", { p_id: r.id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: r.id }, field);
  await db.call("submit_fix", { p_id: r.id, p_photo: JPEG, p_reason: null }, field);
  return r;
}

test("late work goes to the supervisor, then the head of department, once each", async () => {
  const { token, id } = await send(db);
  await clock();
  expect(await kinds(token)).toEqual(["submitted"]);
  await set(id, "due_at = now() - interval '1 minute'");
  await clock(); await clock();
  expect(await kinds(token)).toEqual(["submitted", "overdue1"]);
  await set(id, "due_at = now() - interval '9 days'");
  await clock(); await clock();
  expect(await kinds(token)).toEqual(["submitted", "overdue1", "overdue2"]);
});

test("after a long sleep the clock records both steps", async () => {
  const { token, id } = await send(db);
  await set(id, "due_at = now() - interval '20 days'");
  await db.call("list_issues", { p_view: "open" }, officer);
  expect(await kinds(token)).toEqual(["submitted", "overdue1", "overdue2"]);
});

test("the head of department step waits for the third working day", async () => {
  const { rows } = await db.pg.query<{ a: number; b: number }>(
    `select app.late_step('2027-01-08 23:59:59+05:30', '2027-01-12 12:00+05:30') a,
            app.late_step('2027-01-08 23:59:59+05:30', '2027-01-13 00:01+05:30') b`);
  expect(rows[0]).toEqual({ a: 1, b: 2 });
});

test("a fix with no answer closes after 7 days, and is not called confirmed", async () => {
  const { token, id } = await fixed();
  await set(id, "fixed_at = now() - interval '6 days 23 hours'"); await clock();
  expect((await track(token)).status).toBe("fix_submitted");
  await set(id, "fixed_at = now() - interval '7 days 1 minute'"); await clock(); await clock();
  expect((await track(token)).status).toBe("unconfirmed");
  expect((await kinds(token)).filter((k: string) => k === "auto_closed")).toHaveLength(1);
});

test("an answer that arrives before the clock runs still counts", async () => {
  const { token, id } = await fixed();
  await set(id, "fixed_at = now() - interval '8 days'");
  await db.call("answer_fix", { p_token: token, p_fixed: true });
  await clock();
  expect((await track(token)).status).toBe("closed");
});

test("waiting for a resident is never late", async () => {
  const { token, id } = await fixed();
  await set(id, "due_at = now() - interval '9 days'"); await clock();
  expect(await kinds(token)).not.toContain("overdue1");
});

test("nearby shows only open problems close by, with no free text", async () => {
  const { id } = await send(db, { p_place: "SECRET PLACE", p_description: "SECRET WORDS" });
  const found = await nearby(6.9149);
  expect(found).toHaveLength(1);
  expect(found[0]).toMatchObject({ id, category: "garbage_missed", people: 1 });
  expect(found[0].metres).toBeGreaterThan(15);
  expect(found[0].metres).toBeLessThan(30);
  expect(JSON.stringify(found)).not.toContain("SECRET");
  expect(await nearby(6.9157)).toEqual([]);
  await db.call("reject_issue", { p_id: id, p_reason: "not_found" }, officer);
  expect(await nearby()).toEqual([]);
});

test("a neighbour joins one job; retrying does not count twice", async () => {
  const { id, ref, token } = await send(db);
  const args = { p_token: newToken(), p_issue: id };
  expect(await db.call("join_report", args)).toEqual({ ref, category: "garbage_missed" });
  await db.call("join_report", args);
  expect(await track(token)).toMatchObject({ people: 2, first: true });
  expect(await track(args.p_token)).toMatchObject({ ref, people: 2, first: false });
  expect((await db.call("get_issue", { p_id: id }, officer)).people).toBe(2);
  expect((await db.call("list_issues", { p_view: "new" }, officer)).rows[0].people).toBe(2);
});

test("a neighbour sees the place and photo only after an officer accepts, and never the words", async () => {
  const { id, token } = await send(db, { p_place: "SECRET PLACE", p_description: "SECRET WORDS" });
  const neighbour = await join(id), photo = (await track(token)).photos[0].id;
  const before = await track(neighbour);
  expect(JSON.stringify(before)).not.toContain("SECRET");
  expect(before.photos).toEqual([]);
  await expect(db.call("report_photo", { p_token: neighbour, p_photo: photo })).rejects.toThrow("not_found");
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  const after = await track(neighbour);
  expect(after).toMatchObject({ place: "SECRET PLACE", description: "" });
  expect(await db.call("report_photo", { p_token: neighbour, p_photo: photo })).toBe(JPEG);
});

test("joining is refused for closed jobs, and nobody can pretend to be a crowd", async () => {
  const { id } = await send(db);
  const ip = { ip: "192.0.2.9" }, add = (who: object) => db.call("join_report", { p_token: newToken(), p_issue: id }, who);
  for (let i = 0; i < 3; i++) await add(ip);
  await expect(add(ip)).rejects.toThrow("already");
  await add({ ip: "192.0.2.10" });
  await add({ userId: USERS.citizen });
  await expect(add({ userId: USERS.citizen })).rejects.toThrow("already");
  for (let i = 0; i < 7; i++) await db.call("create_report", report(), ip);
  await expect(db.call("create_report", report(), ip)).rejects.toThrow("guest_limit");
  await db.call("reject_issue", { p_id: id, p_reason: "not_found" }, officer);
  await expect(join(id)).rejects.toThrow("changed");
});

test("a neighbour's yes is recorded but does not close; it counts if nobody else answers", async () => {
  const { id, token } = await send(db);
  const neighbour = await join(id);
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: id }, field);
  await db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, field);
  await db.call("answer_fix", { p_token: neighbour, p_fixed: true });
  expect(await track(neighbour)).toMatchObject({ status: "fix_submitted", answered: true });
  expect((await track(token)).answered).toBe(false);
  await expect(db.call("answer_fix", { p_token: neighbour, p_fixed: true })).rejects.toThrow("changed");
  await set(id, "fixed_at = now() - interval '8 days'"); await clock();
  expect((await track(token)).status).toBe("closed");
  expect(await kinds(token)).toContain("auto_confirmed");
});

test("anyone's no reopens, with a fresh deadline and fresh answers", async () => {
  const { id, token } = await send(db);
  const neighbour = await join(id), other = await join(id);
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: id }, field);
  await db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, field);
  await db.call("answer_fix", { p_token: other, p_fixed: true });
  await set(id, "due_at = now() - interval '9 days', late_step = 2");
  await db.call("answer_fix", { p_token: neighbour, p_fixed: false });
  const r = await track(token);
  expect(r.status).toBe("reopened");
  expect(new Date(r.due_at).getTime()).toBeGreaterThan(Date.now());
  expect((await track(other)).answered).toBe(false);
  await clock();
  expect(await kinds(token)).not.toContain("overdue1");
});

test("results count only decided work, and separate confirmed from unconfirmed", async () => {
  const none = await db.call("get_dashboard", {}, officer);
  expect(none).toMatchObject({ decided: 0, on_time: 0, open: 0, attention: [] });
  const good = await fixed(); await db.call("answer_fix", { p_token: good.token, p_fixed: true });
  const quiet = await fixed(); await set(quiet.id, "fixed_at = now() - interval '8 days', due_at = now() - interval '7 days'");
  const again = await fixed(); await db.call("answer_fix", { p_token: again.token, p_fixed: false });
  const late = await send(db); await set(late.id, "due_at = now() - interval '9 days'");
  await send(db);
  await fixed();
  const refused = await send(db); await db.call("reject_issue", { p_id: refused.id, p_reason: "not_found" }, officer);
  const old = await fixed(); await db.call("answer_fix", { p_token: old.token, p_fixed: true }); await set(old.id, "created_at = now() - interval '31 days'");
  const d = await db.call("get_dashboard", {}, officer);
  expect(d).toMatchObject({ days: 30, decided: 4, on_time: 2, confirmed: 1, unconfirmed: 1, reopened: 1, open: 3, overdue: 1, waiting: 1 });
  expect(d.attention.map((a: any) => a.ref)).toEqual([late.ref]);
  expect(d.attention[0]).toMatchObject({ late_step: 2, department: "waste", reason: null });
  expect(d.departments).toEqual([{ id: "waste", received: 6, open: 3, overdue: 1, fixed: 2 }]);
  expect(d.councils).toEqual([]);
});

test("attention shows the latest delay reason, and anything reopened twice", async () => {
  const { id, token } = await send(db);
  for (let i = 0; i < 2; i++) {
    await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
    await db.call("start_issue", { p_id: id }, field);
    await db.call("block_issue", { p_id: id, p_reason: i ? "vehicle" : "access" }, field);
    await db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, field);
    await db.call("answer_fix", { p_token: token, p_fixed: false });
  }
  const d = await db.call("get_dashboard", {}, officer);
  expect(d.attention).toHaveLength(1);
  expect(d.attention[0]).toMatchObject({ reopened_count: 2, late_step: 0, reason: "vehicle" });
});

test("results are for officers and managers of the same council only", async () => {
  await send(db);
  await expect(db.call("get_dashboard", {}, field)).rejects.toThrow("not_allowed");
  await expect(db.call("get_dashboard", {}, { userId: USERS.citizen })).rejects.toThrow("not_allowed");
  expect((await db.call("get_dashboard", {}, { userId: USERS.kandy })).open).toBe(0);
  expect((await db.call("get_dashboard", {}, { userId: USERS.manager })).open).toBe(1);
});
