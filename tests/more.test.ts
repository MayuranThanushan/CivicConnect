import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";

let db: LocalDb;
const officer = { userId: USERS.officer }, manager = { userId: USERS.manager }, admin = { userId: USERS.admin }, waste = { userId: USERS.waste }, citizen = { userId: USERS.citizen };
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, ...Array(200).fill(7)]).toString("base64");
let n = 0;
async function file(who = {}, more: object = {}) {
  const token = `${"a".repeat(38)}${String(10000 + ++n)}`;
  const args = { p_token: token, p_council: "cmb", p_category: "garbage_missed", p_lat: 6.91234, p_lng: 79.86123, p_place: "Secret Street", p_description: "Private words", p_photo: null, ...more };
  const { ref } = await db.call("create_report", args, { ip: `10.0.0.${n}`, ...who });
  const id = (await db.pg.query<{ id: string }>("select id from app.issues where ref = $1", [ref])).rows[0]!.id;
  return { token, ref, id };
}
beforeAll(async () => { db = await createLocalDb(); }, 60_000);

test("the public map shows only accepted complaints, without the street, words or exact spot", async () => {
  const a = await file();
  expect((await db.call("public_issues")).map((x: any) => x.ref)).not.toContain(a.ref);
  await db.call("assign_issue", { p_id: a.id, p_department: "waste" }, officer);
  const all = await db.call("public_issues", { p_district: "colombo", p_state: "open" }), found = all.find((x: any) => x.ref === a.ref);
  expect(found).toMatchObject({ lat: 6.912, lng: 79.861, status: "assigned" });
  expect(JSON.stringify(all)).not.toMatch(/Secret|Private/);
  expect(await db.call("public_issues", { p_district: "galle" })).toEqual([]);
  expect(await db.call("public_issues", { p_state: "fixed" })).toEqual([]);
});

test("the public overview counts by district and works with nothing in it", async () => {
  const all = await db.call("public_overview"), none = await db.call("public_overview", { p_district: "mannar" });
  expect(all.received).toBeGreaterThan(0);
  expect(all.weeks).toHaveLength(12);
  expect(all.weeks.reduce((s: number, w: any) => s + w.received, 0)).toBe(all.received);
  expect(none).toMatchObject({ received: 0, fixed: 0, days: null, districts: [] });
});

test("up to three photos, only from the first reporter and only while it is open", async () => {
  const a = await file({}, { p_photo: PHOTO });
  await db.call("add_evidence", { p_token: a.token, p_photo: PHOTO });
  await db.call("add_evidence", { p_token: a.token, p_photo: PHOTO });
  await expect(db.call("add_evidence", { p_token: a.token, p_photo: PHOTO })).rejects.toThrow("too_many");
  await expect(db.call("add_evidence", { p_token: a.token, p_photo: "bm90" })).rejects.toThrow();
  const b = await file(), neighbour = "b".repeat(43);
  await db.call("join_report", { p_token: neighbour, p_issue: b.id }, { ip: "10.1.1.1" });
  await expect(db.call("add_evidence", { p_token: neighbour, p_photo: PHOTO })).rejects.toThrow("changed");
  await db.call("reject_issue", { p_id: b.id, p_reason: "duplicate" }, officer);
  await expect(db.call("add_evidence", { p_token: b.token, p_photo: PHOTO })).rejects.toThrow("changed");
});

test("alerts tell each side what the other did, and stay read", async () => {
  await db.call("read_alerts", { p_staff: true }, officer);
  const a = await file(citizen);
  let o = await db.call("my_alerts", { p_staff: true }, officer);
  expect(o.unread).toBe(1);
  expect(o.rows[0]).toMatchObject({ ref: a.ref, kind: "submitted", unread: true });
  await db.call("assign_issue", { p_id: a.id, p_department: "waste", p_person: USERS.waste }, officer);
  await db.call("staff_message", { p_id: a.id, p_body: "Hello", p_internal: false }, officer);
  await db.call("staff_message", { p_id: a.id, p_body: "Secret note", p_internal: true }, officer);
  const c = await db.call("my_alerts", { p_staff: false }, citizen);
  expect(c.rows.map((r: any) => r.kind).sort()).toEqual(["assigned", "message"]);
  expect(JSON.stringify(c)).not.toContain("Secret");
  await db.call("read_alerts", { p_staff: false }, citizen);
  expect((await db.call("my_alerts", { p_staff: false }, citizen)).unread).toBe(0);
  expect((await db.call("my_alerts", { p_staff: true }, waste)).rows.some((r: any) => r.ref === a.ref && r.kind === "assigned")).toBe(true);
  o = await db.call("my_alerts", { p_staff: true }, officer);
  expect(o.rows.filter((r: any) => r.kind === "assigned")).toEqual([]);
  // People who are not staff, or not signed in, get nothing.
  await expect(db.call("my_alerts", { p_staff: true }, citizen)).rejects.toThrow("not_allowed");
  await expect(db.call("my_alerts", { p_staff: false })).rejects.toThrow();
  expect((await db.call("my_alerts", { p_staff: true }, { userId: USERS.kandy })).rows).toEqual([]);
});

test("quick filters, sorting and pages in the list", async () => {
  const late = await file();
  await db.pg.query("update app.issues set due_at = now() - interval '2 days' where id = $1", [late.id]);
  const list = (more: object, who = officer) => db.call("list_issues", { p_view: "all", ...more }, who);
  expect((await list({ p_flag: "late" })).rows.map((r: any) => r.ref)).toEqual([late.ref]);
  await db.call("send_message", { p_token: late.token, p_body: "Anyone?" });
  expect((await list({ p_flag: "unanswered" })).rows.map((r: any) => r.ref)).toEqual([late.ref]);
  expect((await list({ p_sort: "newest" })).rows[0].ref).toBe(late.ref);
  const all = await list({}), rest = await list({ p_offset: 1 });
  expect(rest.rows).toHaveLength(all.rows.length - 1);
  expect((await list({ p_flag: "mine" }, waste)).rows.every((r: any) => r.assignee === "Kamal Silva")).toBe(true);
  await expect(list({ p_flag: "nonsense" })).rejects.toThrow("bad_input");
});

test("bulk work changes all or none, within the person's own rights", async () => {
  const a = await file(), b = await file();
  expect(await db.call("bulk_update", { p_ids: [a.id, b.id], p_priority: "urgent" }, officer)).toBe(2);
  expect(await db.call("bulk_update", { p_ids: [a.id], p_department: "waste", p_person: USERS.waste }, officer)).toBe(1);
  await db.call("start_issue", { p_id: a.id }, waste);
  await expect(db.call("bulk_update", { p_ids: [b.id, a.id], p_department: "roads" }, officer)).rejects.toThrow("changed");
  expect((await db.pg.query("select status, department from app.issues where id = $1", [b.id])).rows).toEqual([{ status: "submitted", department: "waste" }]);
  await expect(db.call("bulk_update", { p_ids: [b.id], p_priority: "low" }, waste)).rejects.toThrow("not_allowed");
  await expect(db.call("bulk_update", { p_ids: [b.id], p_priority: "low" }, { userId: USERS.kandy })).rejects.toThrow("not_found");
  await expect(db.call("bulk_update", { p_ids: [], p_priority: "low" }, officer)).rejects.toThrow("bad_input");
});

test("insights stay inside the person's council", async () => {
  const m = await db.call("get_insights", {}, manager), k = await db.call("get_insights", {}, { userId: USERS.kandy }), a = await db.call("get_insights", {}, admin);
  expect(m.crew.map((c: any) => c.name)).toContain("Kamal Silva");
  expect(m.districts).toBeNull();
  expect(k).toMatchObject({ received: [0, 0], crew: [], recent: [] });
  expect(a.districts).toEqual([{ id: "colombo", open: expect.any(Number) }]);
  await expect(db.call("get_insights", {}, waste)).rejects.toThrow("not_allowed");
});

test("notices: managers write for their own council, administrators for everyone", async () => {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const post = (who: object, more: object = {}) => db.call("post_notice", { p_council: "cmb", p_kind: "works", p_title: "Road closed", p_body: "Until Friday", p_ends_on: day(3), ...more }, who);
  await post(manager);
  await expect(post(officer)).rejects.toThrow("not_allowed");
  await expect(post(manager, { p_council: "kan" })).rejects.toThrow("not_allowed");
  await expect(post(manager, { p_council: null })).rejects.toThrow("not_allowed");
  await expect(post(manager, { p_ends_on: day(-3) })).rejects.toThrow("bad_input");
  await post(admin, { p_council: null, p_title: "Everyone" });
  expect((await db.call("get_notices", { p_district: "galle" })).map((x: any) => x.title)).toEqual(["Everyone"]);
  const [mine] = await db.call("list_notices", {}, manager);
  await expect(db.call("remove_notice", { p_id: mine.id }, { userId: USERS.kandy })).rejects.toThrow("not_allowed");
  await db.call("remove_notice", { p_id: mine.id }, manager);
  expect(await db.call("list_notices", {}, manager)).toEqual([]);
});

test("the practice data loads", async () => {
  const s = await createLocalDb({ sample: true });
  expect((await s.call("public_overview")).received).toBeGreaterThan(150);
  expect((await s.pg.query("select 1 from app.issues where fixed_at < created_at or closed_at < fixed_at")).rows).toHaveLength(0);
  await s.pg.close();
}, 60_000);
