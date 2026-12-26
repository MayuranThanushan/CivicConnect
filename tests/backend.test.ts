import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { localBackend } from "../dev/local-backend.ts";
import { createLocalDb, LOCAL_PASSWORD } from "../dev/local-db.ts";
import { report } from "./helpers.ts";

let server: Server, base: string;
const post = async (path: string, body: unknown, token?: string) => {
  const res = await fetch(base + path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};
const signIn = (password: string) => post("/auth/v1/token?grant_type=password", { email: "officer@example.test", password });

beforeAll(async () => {
  const db = createLocalDb();
  await db;
  const handle = localBackend(db);
  server = createServer((req, res) => void handle(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30_000);
afterAll(() => server.close());

test("runs resident functions and keeps error codes", async () => {
  expect((await post("/rest/v1/rpc/create_report", report())).body.ref).toMatch(/^WEL-/);
  expect(await post("/rest/v1/rpc/create_report", report({ p_lat: 0 }))).toEqual({ status: 400, body: { code: "P0001", message: "outside_area" } });
});
test("internal and unknown functions do not exist for callers", async () => {
  for (const name of ["add_photo", "version", "nope", "get_council%22"]) expect((await post(`/rest/v1/rpc/${name}`, {})).status).toBe(404);
});
test("malformed requests get an error, not a crash", async () => {
  expect((await post("/rest/v1/rpc/get_council", "{oops")).status).toBe(400);
});
test("staff sign in, act, and renew", async () => {
  expect((await signIn("wrong")).status).toBe(400);
  const { body } = await signIn(LOCAL_PASSWORD);
  expect((await post("/rest/v1/rpc/my_profile", {}, body.access_token)).body.name).toBe("Local Officer");
  const renewed = await post("/auth/v1/token?grant_type=refresh_token", { refresh_token: body.refresh_token });
  expect((await post("/rest/v1/rpc/my_profile", {}, renewed.body.access_token)).status).toBe(200);
  expect((await post("/rest/v1/rpc/my_profile", {}, body.refresh_token)).status).toBe(401);
});
test("a forged sign-in is refused", async () => {
  const fake = Buffer.from(JSON.stringify({ sub: "00000000-0000-4000-8000-000000000001", use: "access", exp: 9e12 })).toString("base64url");
  expect((await post("/rest/v1/rpc/my_profile", {}, `${fake}.AAAA`)).status).toBe(401);
  expect((await post("/rest/v1/rpc/my_profile", {})).status).toBe(400);
});
