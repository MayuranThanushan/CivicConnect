import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { newToken, report, send } from "./helpers.ts";

let db: LocalDb;
const as = (key: keyof typeof USERS) => ({ userId: USERS[key] });
const [officer, manager, admin, citizen, neighbour, waste, roads, kandy] = (["officer", "manager", "admin", "citizen", "neighbour", "waste", "roads", "kandy"] as const).map(as) as [any, any, any, any, any, any, any, any];
const job = (id: string, who = officer) => db.call("get_issue", { p_id: id }, who);
const staff = (over = {}) => ({ p_email: "neighbour@example.test", p_name: "New Person", p_role: "field", p_council: "cmb", p_department: "roads", ...over });
beforeAll(async () => { db = await createLocalDb(); }, 30_000);

test("every district has a desk, and the reference shows who is responsible", async () => {
  const p = await db.call("get_places");
  expect(p.districts).toHaveLength(25);
  for (const d of p.districts) expect(p.councils.filter((c: any) => c.district === d.id && c.kind === "desk"), d.id).toHaveLength(1);
  expect(p.councils.filter((c: any) => c.kind === "municipal")).toHaveLength(29);
  // Every council accepts a report at its own centre.
  for (const c of p.councils) expect((await db.call("create_report", report({ p_council: c.id, p_lat: c.lat, p_lng: c.lng }))).ref, c.id).toMatch(/^[A-Z]{3,4}-1001$/);
});

test("the category picks the department, priority and deadline", async () => {
  const urgent = await send(db, { p_category: "tree_danger" }), low = await send(db, { p_category: "park_damage" });
  expect(await job(urgent.id)).toMatchObject({ department: "parks", priority: "urgent" });
  const days = async (id: string) => { const j = await job(id); return (Date.parse(j.due_at) - Date.parse(j.created_at)) / 864e5; };
  expect(await days(urgent.id)).toBeLessThan(5);
  expect(await days(low.id)).toBeGreaterThan(20);
});

test("changing priority moves the deadline from the start date, and is logged", async () => {
  const { id, token } = await send(db);
  const before = await job(id);
  await db.call("set_priority", { p_id: id, p_priority: "low" }, officer);
  const low = await job(id);
  expect(Date.parse(low.due_at)).toBeGreaterThan(Date.parse(before.due_at));
  await db.pg.query("update app.issues set created_at = now() - interval '20 days' where id = $1", [id]);
  await db.call("set_priority", { p_id: id, p_priority: "urgent" }, officer);
  expect((await job(id)).overdue).toBe(true);
  expect((await db.call("track_report", { p_token: token })).events.at(-1)).toMatchObject({ kind: "priority", note: "urgent" });
  await expect(db.call("set_priority", { p_id: id, p_priority: "huge" }, officer)).rejects.toThrow("bad_input");
  await expect(db.call("set_priority", { p_id: id, p_priority: "low" }, waste)).rejects.toThrow("not_allowed");
});

test("the list puts urgent work first, and filters and searches", async () => {
  await send(db, { p_place: "Find ME street" });
  const all = await db.call("list_issues", { p_view: "new", p_council: "cmb" }, officer);
  const order = ["urgent", "high", "normal", "low"], ranks = all.rows.map((r: any) => order.indexOf(r.priority));
  expect(ranks).toEqual([...ranks].sort());
  expect(all.counts.new).toBe(all.rows.length);
  const found = await db.call("list_issues", { p_view: "new", p_search: " find me " }, officer);
  expect(found.rows.map((r: any) => r.place)).toEqual(["Find ME street"]);
  expect((await db.call("list_issues", { p_view: "new", p_search: "%" }, officer)).rows).toEqual([]);
  const parks = await db.call("list_issues", { p_view: "new", p_department: "parks" }, officer);
  expect(new Set(parks.rows.map((r: any) => r.department))).toEqual(new Set(["parks"]));
});

test("a department officer sees only that department", async () => {
  const road = await send(db, { p_category: "road_damage" }), garbage = await send(db);
  expect((await job(road.id, as("roadsOfficer"))).ref).toBe(road.ref);
  await expect(job(garbage.id, as("roadsOfficer"))).rejects.toThrow("not_found");
});

test("a job given to one worker is hidden from the others", async () => {
  const { id } = await send(db);
  await expect(job(id, waste)).rejects.toThrow("not_found");
  await db.call("save_staff", staff({ p_department: "waste" }), manager);
  await db.call("assign_issue", { p_id: id, p_department: "waste", p_person: USERS.neighbour }, officer);
  await expect(job(id, waste)).rejects.toThrow("not_found");
  expect((await job(id, neighbour)).assignee).toBe("New Person");
  // Someone who leaves does not take the job with them.
  await db.call("set_staff_active", { p_user: USERS.neighbour, p_active: false }, manager);
  expect((await job(id, waste)).assignee).toBeNull();
  await expect(job(id, neighbour)).rejects.toThrow("not_allowed");
});

test("a complaint sent to the wrong council can be moved", async () => {
  const { id, token } = await send(db);
  await db.call("transfer_issue", { p_id: id, p_council: "kan" }, officer);
  await expect(job(id)).rejects.toThrow("not_found");
  expect(await job(id, kandy)).toMatchObject({ status: "submitted", council: "kan" });
  expect((await db.call("track_report", { p_token: token })).events.at(-1)).toMatchObject({ kind: "transferred", note: "kan" });
  await expect(db.call("transfer_issue", { p_id: id, p_council: "nowhere" }, kandy)).rejects.toThrow("bad_input");
});

test("the administrator sees every council; a manager does not", async () => {
  const { id } = await send(db, { p_council: "gal", p_lat: 6.045, p_lng: 80.215 });
  expect((await job(id, admin)).council).toBe("gal");
  await expect(job(id, manager)).rejects.toThrow("not_found");
  const d = await db.call("get_dashboard", {}, admin);
  expect(d.councils.length).toBeGreaterThan(50);
  expect((await db.call("get_dashboard", { p_council: "gal" }, admin)).open).toBe(2);
  expect((await db.call("get_dashboard", { p_council: "gal" }, manager)).open).toBe(0);
  expect((await db.call("get_export", { p_council: "gal" }, manager))).toEqual([]);
});

test("citizens open their own complaints from the account, and nobody else's", async () => {
  const args = report({ p_place: "MY PLACE" });
  const { ref } = await db.call("create_report", args, citizen);
  expect((await db.call("my_reports", {}, citizen))[0]).toMatchObject({ ref, place: "MY PLACE" });
  expect(await db.call("track_report", { p_token: ref }, citizen)).toMatchObject({ ref, place: "MY PLACE", first: true });
  await expect(db.call("track_report", { p_token: ref }, neighbour)).rejects.toThrow("not_found");
  await expect(db.call("track_report", { p_token: ref })).rejects.toThrow("not_found");
  await expect(db.call("my_reports")).rejects.toThrow();
  const { rows } = await db.pg.query<{ id: string }>("select id from app.issues where ref = $1", [ref]);
  expect((await job(rows[0]!.id)).contact).toEqual({ name: "Nadeesha Perera", phone: "0770000000" });
  await db.call("assign_issue", { p_id: rows[0]!.id, p_department: "waste" }, officer);
  expect((await job(rows[0]!.id, waste)).contact).toBeNull();
});

test("reports made before signing in can be added to the account once", async () => {
  const guest = await send(db);
  expect(await db.call("claim_reports", { p_tokens: [guest.token, newToken()] }, citizen)).toBe(1);
  expect(await db.call("claim_reports", { p_tokens: [guest.token] }, neighbour)).toBe(0);
  expect((await db.call("my_reports", {}, citizen)).some((r: any) => r.ref === guest.ref)).toBe(true);
});

test("a reference number alone shows progress, never the place or words", async () => {
  const { ref } = await send(db, { p_place: "SECRET PLACE", p_description: "SECRET WORDS" });
  const seen = await db.call("check_ref", { p_ref: ` ${ref.toLowerCase()} ` });
  expect(seen).toMatchObject({ ref, status: "submitted", council: "cmb" });
  expect(JSON.stringify(seen)).not.toContain("SECRET");
  await expect(db.call("check_ref", { p_ref: "CMB-1" })).rejects.toThrow("not_found");
});

test("messages: officers and the first reporter talk; internal notes stay inside", async () => {
  const { id, token } = await send(db);
  await db.call("staff_message", { p_id: id, p_body: "INTERNAL NOTE", p_internal: true }, officer);
  await db.call("staff_message", { p_id: id, p_body: "Which side of the road?", p_internal: false }, officer);
  await db.call("send_message", { p_token: token, p_body: "The left side" });
  const seen = await db.call("track_report", { p_token: token });
  expect(seen.messages.map((m: any) => m.body)).toEqual(["Which side of the road?", "The left side"]);
  expect(JSON.stringify(seen)).not.toContain("INTERNAL");
  expect((await db.call("list_issues", { p_view: "new", p_search: (await job(id)).ref }, officer)).rows[0].unanswered).toBe(true);
  const other = newToken();
  await db.call("join_report", { p_token: other, p_issue: id });
  expect((await db.call("track_report", { p_token: other })).messages).toEqual([]);
  await expect(db.call("send_message", { p_token: other, p_body: "hi" })).rejects.toThrow("changed");
  await db.call("assign_issue", { p_id: id, p_department: "waste" }, officer);
  await expect(db.call("staff_message", { p_id: id, p_body: "hi", p_internal: false }, waste)).rejects.toThrow("not_allowed");
  for (let i = 0; i < 9; i++) await db.call("send_message", { p_token: token, p_body: "more" });
  await expect(db.call("send_message", { p_token: token, p_body: "more" })).rejects.toThrow("too_many");
});

test("managers run only their own council's staff, and nobody changes themselves", async () => {
  const save = (over: object, who: object) => db.call("save_staff", staff(over), who);
  await expect(save({}, officer)).rejects.toThrow("not_allowed");
  await expect(save({}, citizen)).rejects.toThrow("not_allowed");
  await expect(save({ p_role: "admin" }, manager)).rejects.toThrow("not_allowed");
  await expect(save({ p_council: "kan" }, manager)).rejects.toThrow("not_allowed");
  await expect(save({ p_email: "kandy@example.test" }, manager)).rejects.toThrow("not_allowed");
  await expect(save({ p_email: "admin@example.test" }, manager)).rejects.toThrow("not_allowed");
  await expect(save({ p_email: "manager@example.test" }, manager)).rejects.toThrow("not_allowed");
  await expect(save({ p_email: "nobody@example.test" }, manager)).rejects.toThrow("no_account");
  await expect(save({ p_department: null }, manager)).rejects.toThrow("bad_input");
  await expect(db.call("set_staff_active", { p_user: USERS.kandy, p_active: false }, manager)).rejects.toThrow("not_found");
  await expect(db.call("set_staff_active", { p_user: USERS.manager, p_active: false }, manager)).rejects.toThrow("not_allowed");
  expect(new Set((await db.call("list_staff", {}, manager)).map((s: any) => s.council))).toEqual(new Set(["cmb"]));
  await db.call("save_staff", staff({ p_role: "admin" }), admin);
  expect(await db.call("my_profile", {}, neighbour)).toMatchObject({ role: "admin", council: null });
  // An account whose email was never confirmed could belong to anyone.
  await db.pg.exec("insert into auth.users (email, password, email_confirmed_at) values ('fake@example.test', 'x', null)");
  await expect(save({ p_email: "fake@example.test" }, manager)).rejects.toThrow("no_account");
});

test("only the administrator adds councils and changes deadlines", async () => {
  const c = { p_name: "Kesbewa", p_name_si: "", p_name_ta: "", p_kind: "urban", p_district: "colombo", p_prefix: "KSB", p_lat: 6.795, p_lng: 79.94, p_radius: 12 };
  await expect(db.call("add_council", c, manager)).rejects.toThrow("not_allowed");
  await db.call("add_council", c, admin);
  await expect(db.call("add_council", c, admin)).rejects.toThrow("taken");
  expect((await send(db, { p_council: "ksb", p_lat: 6.795, p_lng: 79.94 })).ref).toBe("KSB-1001");
  await expect(db.call("save_category", { p_code: "footpath", p_fix_days: 2, p_priority: "high" }, manager)).rejects.toThrow("not_allowed");
  await db.call("save_category", { p_code: "footpath", p_fix_days: 2, p_priority: "high" }, admin);
  expect(await job((await send(db, { p_category: "footpath" })).id)).toMatchObject({ priority: "high" });
});

test("phone numbers are checked and names are required", async () => {
  await db.call("save_account", { p_name: "  Someone ", p_phone: "077 123-4567" }, neighbour);
  expect(await db.call("my_account", {}, neighbour)).toMatchObject({ name: "Someone", phone: "0771234567" });
  await db.call("save_account", { p_name: "කවිඳු", p_phone: "+94 11 269 1111" }, neighbour);
  expect(await db.call("my_account", {}, neighbour)).toMatchObject({ name: "කවිඳු", phone: "0112691111" });
  for (const p_phone of ["12", "+91 98765 43210", "0071234567"]) await expect(db.call("save_account", { p_name: "Someone", p_phone }, neighbour), p_phone).rejects.toThrow("bad_input");
  for (const p_name of ["x", "Someone 5", "www.spam.lk"]) await expect(db.call("save_account", { p_name, p_phone: null }, neighbour), p_name).rejects.toThrow("bad_input");
  await expect(db.call("save_account", { p_name: " ", p_phone: null }, neighbour)).rejects.toThrow("bad_input");
  await expect(db.call("save_account", { p_name: "x", p_phone: null })).rejects.toThrow();
  void roads;
});
