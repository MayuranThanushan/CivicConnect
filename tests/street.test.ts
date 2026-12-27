// Migration 0009: streets, collection days, grouping, trouble spots, the monthly card, storm mode and voice notes.
import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { JPEG, newToken, report, send } from "./helpers.ts";

let db: LocalDb;
beforeAll(async () => { db = await createLocalDb(); }, 30_000);
const officer = { userId: USERS.officer }, manager = { userId: USERS.manager }, citizen = { userId: USERS.citizen }, neighbour = { userId: USERS.neighbour }, kandy = { userId: USERS.kandy };
const q = async (sql: string, args: unknown[] = []) => (await db.pg.query<any>(sql, args)).rows;
const SPOT = { p_council: "cmb", p_lat: 6.9, p_lng: 79.86, p_radius: 500 };
const follow = (over: object = {}, who = citizen) => db.call("save_follow", { ...SPOT, p_name: "Home", ...over }, who);
const accept = (id: string) => db.call("assign_issue", { p_id: id, p_department: "roads" }, officer);
const at = (lat: number, lng: number, over: object = {}) => send(db, { p_lat: lat, p_lng: lng, p_category: "road_damage", ...over });

test("a street shows accepted problems around it, and never where exactly", async () => {
  const near = await at(6.90049, 79.86049), hidden = await at(6.9002, 79.8602), far = await at(6.93, 79.87);
  await accept(near.id); await accept(far.id);
  const seen = await db.call("street_view", SPOT);
  expect(seen).toMatchObject({ open: 1, fixed: 0, storm: null, rounds: [], notices: [] });
  expect(seen.rows.map((r: any) => r.ref)).toEqual([near.ref]);
  expect([seen.rows[0].lat, seen.rows[0].metres]).toEqual([6.9, 0]);
  expect(JSON.stringify(seen)).not.toContain("market");
  expect(JSON.stringify(seen)).not.toContain(hidden.ref);
  for (const over of [{ p_radius: 50 }, { p_radius: null }, { p_council: "nowhere" }, { p_lat: null }]) await expect(db.call("street_view", { ...SPOT, ...over })).rejects.toThrow("bad_input");
});

test("three places at most, each person sees only their own, and news about them arrives once", async () => {
  await expect(follow({}, {} as any)).rejects.toThrow("permission denied");
  const id = await follow();
  await follow({ p_name: "Work" }); await follow({ p_name: "School" });
  await expect(follow({ p_name: "One more" })).rejects.toThrow("three_places");
  await expect(follow({ p_id: id }, neighbour)).rejects.toThrow("not_found");
  await expect(follow({ p_lat: 51 }, neighbour)).rejects.toThrow("bad_input");
  await expect(follow({ p_name: "fuck" }, neighbour)).rejects.toThrow("rude");
  await db.call("drop_follow", { p_id: id }, neighbour);
  expect((await db.call("my_follows", {}, citizen)).map((f: any) => f.name)).toEqual(["Home", "Work", "School"]);
  expect(await db.call("my_follows", {}, neighbour)).toEqual([]);
  await db.call("save_channels", { p_email: true, p_sms: true, p_lang: "en" }, citizen);
  const a = await at(6.901, 79.861), b = await at(6.9013, 79.8613), away = await at(6.95, 79.87);
  for (const x of [a, b, away]) await accept(x.id);
  expect((await db.call("my_alerts", { p_staff: false }, citizen)).rows.filter((r: any) => r.kind === "area_new").map((r: any) => r.ref).sort()).toEqual([a.ref, b.ref].sort());
  expect(await q("select channel, kind, ref from app.outbox")).toEqual([{ channel: "email", kind: "area_new", ref: "" }]);
});

test("collection days: only that council's manager sets them, and followers hear the evening before", async () => {
  const tomorrow = (await q("select extract(dow from (now() at time zone 'Asia/Colombo')::date + 1)::int d"))[0].d;
  const save = (over: object = {}, who = manager) => db.call("save_round", { p_council: "cmb", p_area: "Kirulapone", p_kind: "mixed", p_days: [tomorrow, tomorrow], p_starts: "06:30", ...over }, who);
  await expect(save({}, officer)).rejects.toThrow("not_allowed");
  await expect(save({ p_council: "kan" })).rejects.toThrow("not_allowed");
  for (const over of [{ p_days: [] }, { p_days: [7] }, { p_days: null }, { p_days: [1, null] }, { p_kind: "gold" }, { p_starts: "25:00" }, { p_area: "" }]) await expect(save(over), JSON.stringify(over)).rejects.toThrow("bad_input");
  await save(); await save({ p_area: "KIRULAPONE", p_starts: "" });
  const [r, ...more] = await db.call("get_rounds", { p_council: "cmb" });
  expect(more).toEqual([]);
  expect(r).toMatchObject({ area: "KIRULAPONE", days: [tomorrow], starts: null });
  const [home] = await db.call("my_follows", {}, citizen);
  await expect(follow({ p_id: home.id, p_area: "Atlantis" })).rejects.toThrow("bad_input");
  await follow({ p_id: home.id, p_area: "Kirulapone" });
  await q("select app.remind()"); await q("select app.remind()");
  expect(await q("select channel from app.outbox where kind = 'collection'")).toEqual([{ channel: "email" }]);
  await db.call("drop_round", { p_id: r.id }, manager);
  expect(await db.call("get_rounds", { p_council: "cmb" })).toEqual([]);
});

test("storm mode raises water, trees and manholes one step, only there and only while it lasts", async () => {
  await expect(db.call("set_storm", { p_council: null, p_hours: 5 }, manager)).rejects.toThrow("not_allowed");
  await expect(db.call("set_storm", { p_council: "cmb", p_hours: 100 }, manager)).rejects.toThrow("bad_input");
  const level = async (category: string, over: object = {}) => { const { id } = await send(db, { p_category: category, p_lat: 6.92, ...over }); return (await q("select i.priority, c.priority as usual, i.due_at < app.due(i.category, c.priority, i.created_at) as sooner from app.issues i join app.categories c on c.code = i.category where i.id = $1", [id]))[0]; };
  await db.call("set_storm", { p_council: "cmb", p_hours: 12 }, manager);
  expect((await db.call("storm_now")).map((s: any) => s.council)).toEqual(["cmb"]);
  await q("update app.categories set priority = 'normal' where code in ('drain_blocked', 'road_flooded')");
  expect(await level("drain_blocked")).toEqual({ priority: "high", usual: "normal", sooner: true });
  expect((await level("street_light")).priority).toBe((await q("select priority from app.categories where code = 'street_light'"))[0].priority);
  await db.call("set_storm", { p_council: "cmb", p_hours: 0 }, manager);
  expect(await db.call("storm_now")).toEqual([]);
  expect((await level("road_flooded")).priority).toBe("normal");
});

test("many reports become one job, and everyone who reported follows it", async () => {
  const first = await at(6.94, 79.86, { p_place: "Flower Road" }), token = newToken();
  const { ref } = await db.call("create_report", report({ p_token: token, p_category: "road_damage", p_lat: 6.9405, p_lng: 79.8604, p_place: "Flower Road corner", p_description: "Hidden under water", p_photo: JPEG }), neighbour);
  const [{ id }] = await q("select id from app.issues where ref = $1", [ref]), light = await send(db, { p_category: "street_light", p_lat: 6.94 }), away = await at(6.96, 79.87);
  await q("update app.issues set priority = 'urgent', due_at = now() + interval '1 hour' where id = $1", [id]);
  const before = await db.call("issue_context", { p_id: first.id }, officer);
  expect(before.similar.map((s: any) => s.ref)).toEqual([ref]);
  expect(before.times).toBe(2);
  const group = (ids: string[], who = officer) => db.call("group_issues", { p_into: first.id, p_ids: ids }, who);
  await expect(group([id], { userId: USERS.roads })).rejects.toThrow("not_allowed");
  await expect(group([id], kandy)).rejects.toThrow("not_found");
  for (const ids of [[], [first.id], [light.id], [away.id], [id, light.id]]) await expect(group(ids)).rejects.toThrow("bad_input");
  expect((await q("select status from app.issues where id = $1", [id]))[0].status).toBe("submitted");
  expect(await group([id])).toBe(1);
  await expect(group([id])).rejects.toThrow("changed");
  const mine = await db.call("track_report", { p_token: token });
  expect(mine).toMatchObject({ ref: first.ref, people: 2, first: false, description: "", photos: [], messages: [], priority: "urgent" });
  // Old numbers and links lead to the job.
  expect((await db.call("check_ref", { p_ref: ref })).ref).toBe(first.ref);
  expect((await db.call("track_report", { p_token: ref }, neighbour)).ref).toBe(first.ref);
  expect((await db.call("my_reports", {}, neighbour)).map((r: any) => r.ref)).toEqual([first.ref]);
  const job = await db.call("get_issue", { p_id: first.id }, officer);
  expect(job.messages.at(-1)).toMatchObject({ internal: true, body: `${ref}, Flower Road corner: Hidden under water` });
  expect(JSON.stringify(await db.call("track_report", { p_token: first.token }))).not.toContain("Hidden under water");
  expect(await db.call("issue_context", { p_id: first.id }, officer)).toMatchObject({ similar: [], joined: [{ ref }] });
  expect(await db.call("issue_context", { p_id: id }, officer)).toMatchObject({ into: { ref: first.ref } });
  // Joining a job that already holds others takes them along.
  const third = await at(6.9402, 79.8602);
  await db.call("group_issues", { p_into: third.id, p_ids: [first.id] }, officer);
  expect((await db.call("check_ref", { p_ref: ref })).ref).toBe(third.ref);
  expect((await db.call("track_report", { p_token: token })).people).toBe(3);
});

test("a place that keeps breaking is shown once, to its own council", async () => {
  for (let i = 0; i < 4; i++) await at(6.885 + i * 0.0003, 79.862, { p_category: "water_leak" });
  await at(6.8853, 79.862, { p_category: "footpath" });
  const spots = (await db.call("trouble_spots", {}, officer)).filter((s: any) => s.category === "water_leak");
  expect(spots).toHaveLength(1);
  expect(spots[0]).toMatchObject({ times: 4, council: "cmb" });
  expect(await db.call("trouble_spots", {}, kandy)).toEqual([]);
  await expect(db.call("trouble_spots", {}, { userId: USERS.waste })).rejects.toThrow("not_allowed");
});

test("the monthly card counts a whole Sri Lankan month", async () => {
  const [{ a }] = await q("select (date_trunc('month', now() at time zone 'Asia/Colombo') - interval '1 month') at time zone 'Asia/Colombo' as a");
  const one = await at(6.87, 79.865), two = await at(6.875, 79.865);
  await q("update app.issues set created_at = $2::timestamptz + interval '1 minute', fixed_at = $2::timestamptz + interval '2 days', due_at = $2::timestamptz + interval '3 days', status = 'closed' where id = $1", [one.id, a]);
  await q("update app.issues set created_at = $2::timestamptz - interval '3 days', fixed_at = $2::timestamptz - interval '1 minute', status = 'closed' where id = $1", [two.id, a]);
  expect(await db.call("council_month", { p_council: "cmb" })).toMatchObject({ received: 1, fixed: 1, on_time: 1, days: 2, before: 1, top: [{ id: "road_damage", n: 1 }] });
  await expect(db.call("council_month", { p_council: "cmb", p_back: 12 })).rejects.toThrow("bad_input");
});

test("a voice note is really sound, one for each report, and only for its owner and the staff on it", async () => {
  const sound = Buffer.concat([Buffer.from("1a45dfa3", "hex"), Buffer.alloc(400, 3)]).toString("base64"), a = await at(6.95, 79.88);
  for (const p_audio of [JPEG, "%%%", null, Buffer.alloc(700_000).toString("base64"), Buffer.from("<script>".repeat(50)).toString("base64")]) await expect(db.call("add_voice", { p_token: a.token, p_audio })).rejects.toThrow("bad_voice");
  expect(await db.call("report_voice", { p_token: a.token })).toBe(null);
  await db.call("add_voice", { p_token: a.token, p_audio: sound }); await db.call("add_voice", { p_token: a.token, p_audio: sound });
  expect(await db.call("report_voice", { p_token: a.token })).toEqual({ type: "audio/webm", data: sound });
  const other = newToken();
  await db.call("join_report", { p_token: other, p_issue: a.id });
  expect(await db.call("report_voice", { p_token: other })).toBe(null);
  await expect(db.call("add_voice", { p_token: other, p_audio: sound })).rejects.toThrow("changed");
  await expect(db.call("staff_voice", { p_id: a.id }, kandy)).rejects.toThrow("not_found");
  expect((await db.call("staff_voice", { p_id: a.id }, officer)).data).toBe(sound);
  await db.call("remove_voice", { p_id: a.id }, officer);
  expect(await db.call("report_voice", { p_token: a.token })).toBe(null);
  // Erased with everything else about an old report.
  const b = await at(6.951, 79.881);
  await db.call("add_voice", { p_token: b.token, p_audio: sound });
  await q("update app.issues set status = 'closed', closed_at = now() - interval '2 years' where id = $1", [b.id]);
  await q("select app.tidy()");
  expect(await q("select 1 from app.voices")).toEqual([]);
});

test("a deleted account takes its places along", async () => {
  await db.call("delete_account", {}, citizen);
  expect(await q("select 1 from app.follows")).toEqual([]);
});
