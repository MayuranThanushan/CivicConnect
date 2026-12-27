// Migration 0007: more problems, polite words, questions to councils, live activity and fuller results.
import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { CATEGORIES } from "../src/api.ts";
import { badPlace, badText, rude, RUDE_STARTS, RUDE_WORDS } from "../src/check.ts";
import { newToken, report, send } from "./helpers.ts";

let db: LocalDb;
beforeAll(async () => { db = await createLocalDb(); }, 30_000);
const officer = { userId: USERS.officer }, citizen = { userId: USERS.citizen }, neighbour = { userId: USERS.neighbour };
const ask = (over: object = {}) => ({ p_token: newToken(), p_council: "cmb", p_kind: "question", p_body: "Which day is the paper collected?", ...over });

test("the page and the database know the same problems and the same bad words", async () => {
  expect((await db.call("get_places")).categories.map((c: any) => c.code).sort()).toEqual([...CATEGORIES].sort());
  const sql = readFileSync(new URL("../supabase/migrations/0007_wider.sql", import.meta.url), "utf8");
  expect(sql).toContain(`'^(${RUDE_STARTS})'`);
  for (const x of RUDE_WORDS) expect(sql, x).toContain(`'${x}'`);
});

test("bad words are caught in every disguise, honest words are not, and both sides agree", async () => {
  const bad = ["fuck this", "What a F.U.C.K", "fuuuuck", "sh1t road", "f*uck", "you b1tch!", "මේ හුත්ත පාර", "இந்த புண்டை வீதி", "ponnaya", "s h i t"];
  const fine = ["Dickman's Road", "Scunthorpe assessment of the class", "Cockroaches in the drain", "Sunni mosque, Main Street", "Puke on the bus stop", "Stray dogs, 5 of them", "ගාලු පාර කැඩිලා", "காலி வீதியில் குழி", "Pussellawa Road", "No 12, A5 road, 1st lane", "Bittern grass", ""];
  for (const [list, want] of [[bad, true], [fine, false]] as const) for (const x of list) {
    expect(rude(x), x).toBe(want);
    expect((await db.pg.query<{ r: boolean }>("select app.rude($1) r", [x])).rows[0]!.r, `database: ${x}`).toBe(want);
  }
});

test("links, page code, contact details and mashed keys are refused in the page and the database", async () => {
  const cases: [string, string][] = [["Lane by spam.com", "noLinks"], ["<script>alert(1)", "noLinks"], ["aaaaaaa", "mashed"], ["Call 077 123 4567 near temple", "noContact"], ["ask me@home.example near temple", "noContact"], ["fuck road", "rude"]];
  for (const [text, why] of cases) {
    expect(badPlace(text), text).toBe(why);
    await expect(db.call("create_report", report({ p_place: text })), text).rejects.toThrow(why === "rude" ? "rude" : "bad_input");
  }
  for (const text of ["No 123/4, Galle Road", "Opposite shop 3 < 5 & co", "Km 14, near temple"]) { expect(badPlace(text), text).toBe(null); await send(db, { p_place: text }); }
  // Someone may give their number to the officer, but not to neighbours.
  expect(badText("Call me on 077 123 4567")).toBe(null);
  const { token, id } = await send(db, { p_description: "Call me on 077 123 4567" });
  await expect(db.call("send_message", { p_token: token, p_body: "you bastards" })).rejects.toThrow("rude");
  await expect(db.call("send_message", { p_token: token, p_body: "see www.spam.example" })).rejects.toThrow("bad_input");
  await expect(db.call("staff_message", { p_id: id, p_body: "what a bitch", p_internal: false }, officer)).rejects.toThrow("rude");
  await expect(db.call("save_account", { p_name: "Shit Head", p_phone: "" }, citizen)).rejects.toThrow("rude");
});

test("someone whose reports keep being unsuitable has to wait; honest mistakes do not count", async () => {
  const guest = { ip: "203.0.113.9" };
  const once = async (who: object, reason: string) => {
    const args = report(); const { ref } = await db.call("create_report", args, who);
    const id = (await db.pg.query<{ id: string }>("select id from app.issues where ref = $1", [ref])).rows[0]!.id;
    await db.call("reject_issue", { p_id: id, p_reason: reason }, officer);
  };
  for (let i = 0; i < 3; i++) await once(guest, "duplicate");
  await once(guest, "unsuitable"); await once(guest, "unsuitable");
  await expect(db.call("create_report", report(), guest)).rejects.toThrow("paused");
  for (let i = 0; i < 3; i++) await once(neighbour, "unsuitable");
  await expect(db.call("create_report", report(), neighbour)).rejects.toThrow("paused");
  await db.call("create_report", report(), { ip: "203.0.113.10" });
});

test("a report can be taken back only by its first reporter, before anyone acts or joins", async () => {
  const a = await send(db), b = await send(db), c = await send(db);
  await db.call("withdraw_report", { p_token: a.token });
  const seen = await db.call("track_report", { p_token: a.token });
  expect([seen.status, seen.events.at(-1).note]).toEqual(["rejected", "withdrawn"]);
  await db.call("assign_issue", { p_id: b.id, p_department: "waste" }, officer);
  await expect(db.call("withdraw_report", { p_token: b.token })).rejects.toThrow("changed");
  const other = newToken(); await db.call("join_report", { p_token: other, p_issue: c.id });
  for (const t of [other, c.token]) await expect(db.call("withdraw_report", { p_token: t })).rejects.toThrow("changed");
});

test("a question reaches its own council, and only the person who asked reads the answer", async () => {
  const q = ask(), who = { ip: "203.0.113.20" };
  await db.call("send_note", q, who); await db.call("send_note", q, who);
  const list = await db.call("list_notes", {}, officer), n = list.rows.find((x: any) => x.body === q.p_body);
  expect(list.rows.filter((x: any) => x.body === q.p_body)).toHaveLength(1);
  expect((await db.call("list_notes", {}, { userId: USERS.kandy })).rows).toEqual([]);
  await expect(db.call("answer_note", { p_id: n.id, p_reply: "x" }, { userId: USERS.kandy })).rejects.toThrow("changed");
  for (const w of [{ userId: USERS.waste }, citizen]) await expect(db.call("list_notes", {}, w)).rejects.toThrow("not_allowed");
  await db.call("answer_note", { p_id: n.id, p_reply: "Every Monday." }, officer);
  await expect(db.call("answer_note", { p_id: n.id, p_reply: "Twice" }, officer)).rejects.toThrow("changed");
  const [mine] = await db.call("my_notes", { p_tokens: [q.p_token, newToken()] });
  expect(mine).toMatchObject({ reply: "Every Monday.", kind: "question", council: "cmb" });
  expect(JSON.stringify(mine)).not.toContain(USERS.officer);
  expect(await db.call("my_notes", { p_tokens: [newToken()] })).toEqual([]);
  expect(await db.call("my_notes")).toEqual([]);
});

test("questions are checked and limited, and answers arrive as alerts", async () => {
  for (const over of [{ p_body: "short" }, { p_body: "see www.spam.example today" }, { p_kind: "x" }, { p_council: "nope" }, { p_token: "x" }]) await expect(db.call("send_note", ask(over))).rejects.toThrow("bad_input");
  await expect(db.call("send_note", ask({ p_body: "you are all bastards here" }))).rejects.toThrow("rude");
  const before = await db.call("my_alerts", { p_staff: true }, officer);
  for (let i = 0; i < 5; i++) await db.call("send_note", ask(), neighbour);
  await expect(db.call("send_note", ask(), neighbour)).rejects.toThrow("too_many_notes");
  expect((await db.call("my_alerts", { p_staff: true }, officer)).unread).toBe(before.unread + 5);
  const n = (await db.call("list_notes", {}, officer)).rows.find((x: any) => x.name === "Ravi Kumar");
  await db.call("answer_note", { p_id: n.id, p_reply: "Thank you, we will look." }, officer);
  expect((await db.call("my_alerts", { p_staff: false }, neighbour)).rows.filter((r: any) => r.kind === "note_reply")).toHaveLength(1);
});

test("live activity shows accepted work only, with nothing private", async () => {
  const hidden = await send(db, { p_place: "SECRET PLACE", p_description: "SECRET WORDS" }), shown = await send(db, { p_place: "SECRET PLACE" });
  await db.call("assign_issue", { p_id: shown.id, p_department: "waste" }, officer);
  const live = await db.call("public_activity"), text = JSON.stringify(live);
  expect(live.rows.map((r: any) => r.ref)).toContain(shown.ref);
  expect(text).not.toContain(hidden.ref); expect(text).not.toContain("SECRET");
  expect(Object.keys(live.rows[0]).sort()).toEqual(["at", "category", "council", "kind", "ref"]);
  const steps = await db.call("check_ref", { p_ref: shown.ref });
  expect(steps.events.map((e: any) => e.kind)).toEqual(["submitted", "assigned"]);
  expect(JSON.stringify(steps)).not.toMatch(/SECRET|Dilani|0000-4000/);
});

test("results for one council add up", async () => {
  await send(db, { p_council: "kan", p_lat: 7.2906, p_lng: 80.6337 });
  const all = await db.call("public_overview"), cmb = await db.call("public_overview", { p_council: "cmb" }), kan = await db.call("public_overview", { p_council: "kan" });
  expect(cmb.received + kan.received).toBe(all.received);
  expect(kan.councils.map((c: any) => c.id)).toEqual(["kan"]);
  expect(cmb.departments.reduce((n: number, d: any) => n + d.received, 0)).toBe(cmb.received);
});

test("a person can delete their account; reports stay without their name, and staff cannot", async () => {
  const { rows } = await db.pg.query<{ id: string }>(`insert into auth.users (email, password, raw_user_meta_data) values ('gone@example.test', 'x', '{"name": "Gone Person"}') returning id`), me = { userId: rows[0]!.id };
  const args = report(); const { ref } = await db.call("create_report", args, me);
  await db.call("save_account", { p_name: "Gone Person", p_phone: "0771234567" }, me); await db.call("send_note", ask(), me);
  await db.call("delete_account", {}, me);
  for (const t of ["app.citizens where user_id", "app.notes where user_id", "app.reports where user_id", "auth.users where id"]) expect((await db.pg.query(`select 1 from ${t} = $1`, [me.userId])).rows, t).toEqual([]);
  expect((await db.call("track_report", { p_token: args.p_token })).ref).toBe(ref);
  await expect(db.call("delete_account", {}, officer)).rejects.toThrow("not_allowed");
  await expect(db.call("delete_account")).rejects.toThrow();
});

test("a sign-up name with bad words is never shown to staff", async () => {
  const { rows } = await db.pg.query<{ id: string }>(`insert into auth.users (email, password, raw_user_meta_data) values ('rude@example.test', 'x', '{"name": "Fuck You"}') returning id`);
  expect((await db.call("my_account", {}, { userId: rows[0]!.id })).name).toBe("");
});
