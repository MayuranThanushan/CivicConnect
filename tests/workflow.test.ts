import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { JPEG, newToken, report, send } from "./helpers.ts";

let db: LocalDb;
const officer = { userId: USERS.officer }, field = { userId: USERS.waste };
beforeAll(async () => { db = await createLocalDb(); }, 30_000);

test("a report goes from phone to confirmed fix, through one reopening", async () => {
  const { token, id, ref } = await send(db);
  expect(ref).toMatch(/^CMB-\d+$/);
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: id }, field);
  await db.call("block_issue", { p_id: id, p_reason: "weather" }, field);
  await db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, field);
  await db.call("answer_fix", { p_token: token, p_fixed: false });
  expect((await db.call("track_report", { p_token: token })).status).toBe("reopened");
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: id }, field);
  await db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, field);
  await db.call("answer_fix", { p_token: token, p_fixed: true });
  const seen = await db.call("track_report", { p_token: token });
  expect(seen.status).toBe("closed");
  expect(seen.events.map((e: any) => e.kind)).toEqual(["submitted", "assigned", "started", "blocked", "fix_submitted",
    "reopened", "assigned", "started", "fix_submitted", "confirmed"]);
  expect(seen.photos.map((p: any) => p.kind)).toEqual(["before", "after", "after"]);
  expect(await db.call("report_photo", { p_token: token, p_photo: seen.photos[0].id })).toBe(JPEG);
  const staffView = await db.call("get_issue", { p_id: id }, officer);
  expect(staffView.reopened_count).toBe(1);
  expect(staffView.events[1].actor).toBe("Dilani Fernando");
});

test("steps out of order are refused", async () => {
  const { token, id } = await send(db);
  await expect(db.call("start_issue", { p_id: id }, officer)).rejects.toThrow("changed");
  await expect(db.call("submit_fix", { p_id: id, p_photo: JPEG, p_reason: null }, officer)).rejects.toThrow("changed");
  await expect(db.call("answer_fix", { p_token: token, p_fixed: true })).rejects.toThrow("changed");
});

test("two people acting on one job: the second is told it changed", async () => {
  const { id } = await send(db);
  const both = await Promise.allSettled([
    db.call("reject_issue", { p_id: id, p_reason: "not_found" }, officer),
    db.call("assign_issue", { p_id: id, p_department: "roads" }, officer)]);
  expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
});

test("sending again after a lost connection does not make a second report", async () => {
  const same = report();
  const first = await db.call("create_report", same);
  expect(await db.call("create_report", same)).toEqual(first);
  const { rows } = await db.pg.query("select 1 from app.issues where ref = $1", [first.ref]);
  expect(rows).toHaveLength(1);
});

test("a fix needs a photo or an accepted reason", async () => {
  const { id } = await send(db);
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await db.call("start_issue", { p_id: id }, field);
  await expect(db.call("submit_fix", { p_id: id, p_photo: null, p_reason: null }, field)).rejects.toThrow("bad_input");
  await expect(db.call("submit_fix", { p_id: id, p_photo: null, p_reason: "lazy" }, field)).rejects.toThrow("bad_input");
  await db.call("submit_fix", { p_id: id, p_photo: null, p_reason: "unsafe" }, field);
});

test.each([
  ["far from the chosen council", { p_lat: 7.29 }, "outside_area"],
  ["unknown category", { p_category: "magic" }, "bad_input"],
  ["very long description", { p_description: "x".repeat(1001) }, "bad_input"],
  ["place without letters", { p_place: "12/4" }, "bad_input"],
  ["link in the place", { p_place: "http://spam.example" }, "bad_input"],
  ["link in the words", { p_description: "See www.spam.example" }, "bad_input"],
  ["something else, hardly explained", { p_category: "other", p_description: "bad" }, "bad_input"],
  ["empty place", { p_place: "  " }, "bad_input"],
  ["weak token", { p_token: "123" }, "bad_input"],
  ["'something else' without words", { p_category: "other" }, "bad_input"],
  ["unknown council", { p_council: "atlantis" }, "bad_input"],
  ["outside Sri Lanka", { p_council: "jaf", p_lat: 9.95, p_lng: 80.0 }, "outside_area"],
  ["not a photo", { p_photo: Buffer.from("<script>").toString("base64") }, "bad_photo"],
  ["not base64", { p_photo: "%%%" }, "bad_photo"],
  ["oversized photo", { p_photo: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(400_001)]).toString("base64") }, "bad_photo"],
])("refuses a report: %s", async (_, over, code) => {
  await expect(db.call("create_report", report(over))).rejects.toThrow(code);
});

test("guests on one address can send ten reports an hour, and people with an account still get through", async () => {
  for (let i = 0; i < 10; i++) await db.call("create_report", report(), { ip: "192.0.2.1" });
  await expect(db.call("create_report", report(), { ip: "192.0.2.1" })).rejects.toThrow("guest_limit");
  const mine = { ip: "192.0.2.1", userId: USERS.citizen };
  for (let i = 0; i < 10; i++) await db.call("create_report", report(), mine);
  await expect(db.call("create_report", report(), mine)).rejects.toThrow("too_many");
  await expect(db.call("create_report", report(), { ip: "192.0.2.3", userId: USERS.citizen })).rejects.toThrow("too_many");
  await db.call("create_report", report({ p_token: newToken() }), { ip: "192.0.2.2" });
});

test("deadlines skip weekends and holidays", async () => {
  const due = async () => (await db.pg.query<{ d: string }>(
    `select to_char(app.add_working_days('2027-01-08 18:00+05:30', 3) at time zone 'Asia/Colombo', 'Dy YYYY-MM-DD') d`)).rows[0]!.d;
  expect(await due()).toBe("Wed 2027-01-13");
  await db.pg.exec("insert into app.holidays values ('2027-01-12')");
  expect(await due()).toBe("Thu 2027-01-14");
  await db.pg.exec("delete from app.holidays");
});
