// Migration 0008 and the sender: who is told what, and that nothing leaves while a channel is off.
import { beforeAll, expect, test } from "vitest";
import { createLocalDb, USERS, type LocalDb } from "../dev/local-db.ts";
import { pushProof, sendAlerts, type Keys } from "../supabase/functions/send-alerts/core.ts";
import { SAID, say, STOP } from "../supabase/functions/send-alerts/words.ts";
import { dump, load } from "../tools/backup-core.ts";
import { newToken } from "./helpers.ts";

let db: LocalDb;
beforeAll(async () => { db = await createLocalDb(); }, 30_000);
const officer = { userId: USERS.officer }, citizen = { userId: USERS.citizen }, neighbour = { userId: USERS.neighbour }, admin = { userId: USERS.admin };
const q = async (sql: string, args: unknown[] = []) => (await db.pg.query<any>(sql, args)).rows;
/** The way the server's own key runs a function. */
const rpc = async (name: string, a: any) => name === "take_outbox" ? (await q("select public.take_outbox($1) r", [a.p_limit]))[0].r : void await q("select public.finish_outbox($1, $2, $3)", [a.p_id, a.p_problem, a.p_gone]);
const box = async () => (await q("select channel, kind, state from app.outbox order by channel, kind")).map((r) => `${r.channel} ${r.kind} ${r.state}`);
const KEYS: Keys = { site: "https://civic.example/", emailKey: "e", emailFrom: "CivicConnect <a@civic.example>", smsUrl: "https://sms.example/send", smsUser: "1", smsKey: "s", smsSender: "Civic", pushKey: "" };
const PHONE = "https://fcm.googleapis.com/fcm/send/abc";
async function mine(over: object = {}) {
  const token = newToken(), { ref } = await db.call("create_report", { p_token: token, p_council: "cmb", p_category: "road_sign", p_lat: 6.9 + Math.random() / 50, p_lng: 79.87, p_place: "Beside the market", p_description: "", p_photo: null, ...over }, citizen);
  return { ref: ref as string, token, id: (await q("select id from app.issues where ref = $1", [ref]))[0].id as string };
}

test("nobody is written to unless they ask, and a text needs a phone number", async () => {
  const a = await mine();
  await db.call("assign_issue", { p_id: a.id, p_department: "roads" }, officer);
  expect(await box()).toEqual([]);
  expect(await db.call("my_channels", {}, citizen)).toEqual({ email: false, sms: false, phone: true, email_on: false, sms_on: false });
  await expect(db.call("save_channels", { p_email: true, p_sms: true, p_lang: "en" }, neighbour)).rejects.toThrow("bad_input");
  await expect(db.call("save_channels", { p_email: true, p_sms: false, p_lang: "xx" }, citizen)).rejects.toThrow("bad_input");
  await expect(db.call("save_channels", { p_email: true, p_sms: false, p_lang: "en" })).rejects.toThrow("permission denied");
});

test("only the server may take messages, and only an administrator may see how it goes", async () => {
  for (const who of [{}, citizen, admin]) { await expect(db.call("take_outbox", {}, who)).rejects.toThrow("permission denied"); await expect(db.call("finish_outbox", { p_id: USERS.admin }, who)).rejects.toThrow("permission denied"); }
  for (const who of [citizen, officer, { userId: USERS.manager }]) await expect(db.call("outbox_state", {}, who)).rejects.toThrow("not_allowed");
});

test("a phone can only be reached through the browser makers' own services", async () => {
  for (const p_endpoint of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com@evil.example/x", "https://169.254.169.254/", "https://a.b.notify.windows.com.evil/x", null])
    await expect(db.call("save_push", { p_endpoint }, citizen), String(p_endpoint)).rejects.toThrow("bad_input");
  await db.call("save_push", { p_endpoint: PHONE }, neighbour);
  await db.call("save_push", { p_endpoint: PHONE }, citizen);
  expect(await q("select user_id from app.push")).toEqual([{ user_id: USERS.citizen }]);
});

test("each step is lined up once, texts only when an answer is needed, and nothing leaves while switched off", async () => {
  await db.call("save_channels", { p_email: true, p_sms: true, p_lang: "si" }, citizen);
  const a = await mine();
  await db.call("assign_issue", { p_id: a.id, p_department: "roads" }, officer);
  for (const p_body of ["One", "Two", "Three"]) await db.call("staff_message", { p_id: a.id, p_body, p_internal: false }, officer);
  await db.call("staff_message", { p_id: a.id, p_body: "Between us", p_internal: true }, officer);
  await db.call("send_message", { p_token: a.token, p_body: "Thank you" });
  expect(await box()).toEqual(["email assigned waiting", "email message waiting", "push assigned waiting", "push message waiting"]);
  await db.call("start_issue", { p_id: a.id }, officer);
  await db.call("submit_fix", { p_id: a.id, p_photo: null, p_reason: "dark" }, officer);
  expect((await box()).filter((x) => x.includes("fix_submitted"))).toEqual(["email fix_submitted waiting", "push fix_submitted waiting", "sms fix_submitted waiting"]);
  const calls: string[] = [];
  expect(await sendAlerts(rpc, KEYS, async (u) => { calls.push(u); return { ok: true, status: 200 }; })).toEqual({ sent: 0, failed: 0 });
  expect(calls).toEqual([]);
  // A report taken back by its owner is no news to them.
  const b = await mine();
  await db.call("withdraw_report", { p_token: b.token });
  expect((await box()).join()).not.toContain("rejected");
  const state = await db.call("outbox_state", {}, admin);
  expect(state).toMatchObject({ email_on: false, sms_on: false, push_on: false, waiting: 7, sent: 0 });
  expect(JSON.stringify(state)).not.toMatch(/example\.test|0770000000|Nadeesha/);
});

test("once on, each goes to the right place in the right language, and failures are tried again", async () => {
  await q("update app.settings set email_on = true, sms_on = true, push_on = true");
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const keys = { ...KEYS, pushKey: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)) }, calls: { url: string; init: any }[] = [];
  const [{ ref }] = await q("select ref from app.outbox where channel = 'sms'");
  expect(await sendAlerts(rpc, keys, async (url, init) => { calls.push({ url, init }); return url.includes("sms") ? { ok: false, status: 503 } : url === PHONE ? { ok: false, status: 410 } : { ok: true, status: 200 }; })).toEqual({ sent: 6, failed: 1 });
  const mail = calls.filter((c) => c.url === "https://api.resend.com/emails").map((c) => JSON.parse(c.init.body));
  expect(mail.map((m) => m.subject)).toContain(say("fix_submitted", ref, "si"));
  expect(mail[0].to).toEqual(["citizen@example.test"]);
  expect(mail[0].text).toContain(`https://civic.example/#/t/${ref}`);
  const text = new URLSearchParams(calls.find((c) => c.url.includes("sms"))!.init.body);
  expect(text.get("to")).toBe("94770000000");
  // The phone is gone, so it is forgotten.
  expect(await q("select * from app.push")).toEqual([]);
  expect((await box()).filter((x) => !x.endsWith("sent"))).toEqual(["sms fix_submitted waiting"]);
  for (let i = 0; i < 5; i++) await sendAlerts(rpc, keys, async () => { throw new TypeError("secret 0770000000"); });
  expect(await q("select state, tries, problem from app.outbox where channel = 'sms'")).toEqual([{ state: "failed", tries: 4, problem: "no answer (TypeError)" }]);

  const proof = await pushProof(PHONE, JSON.parse(keys.pushKey), "https://civic.example"), [, head, body, mac] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/.exec(proof)!;
  expect(JSON.parse(Buffer.from(body!, "base64url").toString()).aud).toBe("https://fcm.googleapis.com");
  expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, Buffer.from(mac!, "base64url"), Buffer.from(`${head}.${body}`))).toBe(true);
  expect(proof.split("k=")[1]).toBe(Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url"));
});

test("old news is never sent, three texts a day is the most, and saying no stops what is waiting", async () => {
  await q("delete from app.outbox");
  await db.call("save_push", { p_endpoint: PHONE }, citizen);
  for (let i = 0; i < 4; i++) { const a = await mine(); await db.call("reject_issue", { p_id: a.id, p_reason: "not_found" }, officer); }
  expect((await box()).filter((x) => x.startsWith("sms"))).toHaveLength(3);
  await db.call("save_channels", { p_email: true, p_sms: false, p_lang: "en" }, citizen);
  expect((await box()).filter((x) => x.startsWith("sms"))).toEqual([]);
  await q("update app.outbox set created_at = now() - interval '2 days'");
  expect(await sendAlerts(rpc, KEYS, async () => ({ ok: true, status: 200 }))).toEqual({ sent: 0, failed: 0 });
  expect(new Set(await box())).toEqual(new Set(["email rejected failed", "push rejected failed"]));
});

test("a restored backup tells nobody, and a deleted account leaves nothing behind", async () => {
  const to = await createLocalDb();
  await to.call("save_channels", { p_email: true, p_sms: false, p_lang: "en" }, citizen);
  const lines = await dump(async (s, p) => (await db.pg.query<any>(s, p)).rows);
  expect(lines.some((l) => /^(outbox|push|contact) /.test(l))).toBe(false);
  await load(async (s, p) => (await to.pg.query<any>(s, p)).rows, lines);
  expect((await to.pg.query("select * from app.outbox")).rows).toEqual([]);
  await db.call("save_push", { p_endpoint: PHONE }, citizen);
  await db.call("delete_account", {}, citizen);
  expect(await q("select user_id from app.contact union all select user_id from app.push union all select user_id from app.outbox")).toEqual([]);
}, 30_000);

test("every alert is worded in every language and fits", () => {
  for (const [lang, all] of Object.entries(SAID)) for (const [kind, text] of Object.entries(all)) {
    expect(text.length, `${lang} ${kind}`).toBeLessThan(70);
    expect(text.includes("{0}"), `${lang} ${kind}`).toBe(!["note_reply", "area_new", "area_fixed", "collection"].includes(kind));
    expect(text).toMatch(lang === "si" ? /[\u0D80-\u0DFF]/ : lang === "ta" ? /[\u0B80-\u0BFF]/ : /[a-z]/);
  }
  expect(Object.keys(STOP)).toEqual(["en", "si", "ta"]);
});
