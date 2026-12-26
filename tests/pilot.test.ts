import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { JPEG, newToken, report, send } from "./helpers.ts";

let db: LocalDb;
const officer = { userId: USERS.officer }, field = { userId: USERS.fieldA };
beforeAll(async () => { db = await createLocalDb(); }, 30_000);
const track = (token: string) => db.call("track_report", { p_token: token });
const byStaff = (over = {}) => { const { p_council: _, ...r } = report(over); return r; };
async function closed() {
  const r = await send(db, { p_place: "SECRET PLACE", p_description: "SECRET WORDS" });
  await db.call("assign_issue", { p_id: r.id, p_team: 1 }, officer);
  await db.call("start_issue", { p_id: r.id }, field);
  await db.call("submit_fix", { p_id: r.id, p_photo: JPEG, p_reason: null }, field);
  await db.call("answer_fix", { p_token: r.token, p_fixed: true });
  return r;
}

test("a password alone opens nothing when two-step sign-in is on", async () => {
  const other = USERS.other;
  for (const [name, args] of [["my_profile", {}], ["list_issues", { p_view: "open" }], ["get_dashboard", {}], ["get_export", {}]] as const) {
    await expect(db.call(name, args, { userId: other, aal: "aal1" }), name).rejects.toThrow("two_step");
    await db.call(name, args, { userId: other, aal: "aal2" });
  }
  await expect(db.call("my_profile", {}, { userId: USERS.stranger, aal: "aal1" })).rejects.toThrow("not_allowed");
});

test("two-step sign-in is on unless someone turns it off", async () => {
  await db.pg.exec("insert into app.councils (id, name, ref_prefix, south, west, north, east) values ('new', 'New', 'NEW', 1, 1, 2, 2)");
  expect((await db.pg.query("select two_step from app.councils where id = 'new'")).rows).toEqual([{ two_step: true }]);
});

test("officers can take a report by phone, without a photo, and pass on the link", async () => {
  const args = byStaff({ p_photo: null });
  const first = await db.call("staff_report", args, officer);
  expect(await db.call("staff_report", args, officer)).toEqual(first);
  const seen = await track(args.p_token);
  expect(seen).toMatchObject({ ref: first.ref, first: true, photos: [] });
  expect(seen.events[0]).toMatchObject({ kind: "submitted", note: "by_staff" });
  await expect(db.call("staff_report", byStaff(), field)).rejects.toThrow("not_allowed");
  await expect(db.call("staff_report", byStaff({ p_lat: 0 }), officer)).rejects.toThrow("outside_area");
  await expect(db.call("staff_report", args, { userId: USERS.other })).rejects.toThrow("bad_input");
});

test("removing a photo deletes it, and the log says who and why", async () => {
  const { id, token } = await send(db);
  const photo = (await track(token)).photos[0].id, args = { p_photo: photo, p_reason: "person" };
  await expect(db.call("remove_photo", args, field)).rejects.toThrow("not_allowed");
  await expect(db.call("remove_photo", args, { userId: USERS.other })).rejects.toThrow("not_found");
  await expect(db.call("remove_photo", { ...args, p_reason: "embarrassing" }, officer)).rejects.toThrow("bad_input");
  await db.call("remove_photo", args, officer);
  expect((await db.pg.query("select 1 from app.photos where id = $1", [photo])).rows).toEqual([]);
  const job = await db.call("get_issue", { p_id: id }, officer);
  expect(job.photos).toEqual([]);
  expect(job.events.at(-1)).toMatchObject({ kind: "photo_removed", note: "person", actor: "Local Officer" });
});

test("only the first reporter rates, once, after confirming", async () => {
  const waiting = await send(db);
  await expect(db.call("rate_fix", { p_token: waiting.token, p_rating: 5 })).rejects.toThrow("changed");
  const neighbour = newToken();
  await db.call("join_report", { p_council: "colombo", p_token: neighbour, p_issue: waiting.id });
  const done = await closed();
  await expect(db.call("rate_fix", { p_token: done.token, p_rating: 6 })).rejects.toThrow("bad_input");
  await db.call("rate_fix", { p_token: done.token, p_rating: 4 });
  await expect(db.call("rate_fix", { p_token: done.token, p_rating: 1 })).rejects.toThrow("changed");
  await expect(db.call("rate_fix", { p_token: neighbour, p_rating: 1 })).rejects.toThrow("changed");
  expect((await track(done.token)).rating).toBe(4);
  expect(await db.call("get_dashboard", {}, officer)).toMatchObject({ rated: 1, happy: 1 });
});

test("the spreadsheet has every job of this council and none of the residents' words", async () => {
  const { ref } = await closed();
  const rows = await db.call("get_export", {}, officer);
  expect(rows.find((r: any) => r.ref === ref)).toMatchObject({ status: "closed", team: "Team A", taken_by: "online", people: 1 });
  expect(JSON.stringify(rows)).not.toContain("SECRET");
  expect(await db.call("get_export", {}, { userId: USERS.other })).toEqual([]);
  await expect(db.call("get_export", {}, field)).rejects.toThrow("not_allowed");
});

test("old details are erased, while results and the log stay", async () => {
  const old = await closed(), recent = await closed(), open = await send(db);
  await db.pg.query("update app.issues set closed_at = now() - interval '13 months' where id = $1", [old.id]);
  await db.pg.query("update app.issues set created_at = now() - interval '20 months' where id = $1", [open.id]);
  await db.pg.exec("update app.reports set ip_hash = 'x', created_at = now() - interval '2 days'");
  await db.pg.exec("select app.tidy(); select app.tidy()");
  await expect(track(old.token)).rejects.toThrow("not_found");
  const job = await db.call("get_issue", { p_id: old.id }, officer);
  expect(job).toMatchObject({ place: "", description: "", photos: [], lat: 6.87 });
  expect(job.events.length).toBeGreaterThan(3);
  expect((await track(recent.token)).photos).toHaveLength(2);
  expect((await track(open.token)).photos).toHaveLength(1);
  expect((await db.pg.query("select 1 from app.reports where ip_hash is not null")).rows).toEqual([]);
  expect((await db.call("get_export", {}, officer)).some((r: any) => r.ref === old.ref)).toBe(true);
});
