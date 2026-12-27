import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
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
  expect((await post("/rest/v1/rpc/create_report", report())).body.ref).toMatch(/^CMB-/);
  expect(await post("/rest/v1/rpc/create_report", report({ p_lat: 0 }))).toEqual({ status: 400, body: { code: "P0001", message: "outside_area" } });
});
test("internal and unknown functions do not exist for callers", async () => {
  for (const name of ["add_photo", "version", "nope", "get_places%22"]) expect((await post(`/rest/v1/rpc/${name}`, {})).status).toBe(404);
});
test("malformed requests get an error, not a crash", async () => {
  expect((await post("/rest/v1/rpc/get_places", "{oops")).status).toBe(400);
});
test("staff sign in, act, and renew", async () => {
  expect((await signIn("wrong")).status).toBe(400);
  const { body } = await signIn(LOCAL_PASSWORD);
  expect((await post("/rest/v1/rpc/my_profile", {}, body.access_token)).body.name).toBe("Dilani Fernando");
  const renewed = await post("/auth/v1/token?grant_type=refresh_token", { refresh_token: body.refresh_token });
  expect((await post("/rest/v1/rpc/my_profile", {}, renewed.body.access_token)).status).toBe(200);
  expect((await post("/rest/v1/rpc/my_profile", {}, body.refresh_token)).status).toBe(401);
});
test("a forged sign-in is refused", async () => {
  const fake = Buffer.from(JSON.stringify({ sub: "00000000-0000-4000-8000-000000000001", use: "access", exp: 9e12 })).toString("base64url");
  expect((await post("/rest/v1/rpc/my_profile", {}, `${fake}.AAAA`)).status).toBe(401);
  expect((await post("/rest/v1/rpc/my_profile", {})).status).toBe(400);
});
test("someone signs up, resets the password and signs in with the new one", async () => {
  const email = "new@example.test", password = "a long password";
  expect((await post("/auth/v1/signup", { email, password: "short" })).status).toBe(422);
  const made = await post("/auth/v1/signup", { email, password, data: { name: "New Person" } });
  expect((await post("/rest/v1/rpc/my_account", {}, made.body.access_token)).body).toEqual({ name: "New Person", phone: null, email, staff: null });
  expect((await post("/auth/v1/signup", { email, password })).body.error_code).toBe("user_already_exists");
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await post("/auth/v1/recover?redirect_to=http://x/", { email: "nobody@example.test" });
  expect(log).not.toHaveBeenCalled();
  await post("/auth/v1/recover?redirect_to=http://x/", { email });
  const token = new URLSearchParams(String(log.mock.calls[0]![0]).split("#")[1]).get("access_token")!;
  log.mockRestore();
  const res = await fetch(`${base}/auth/v1/user`, { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ password: "another password" }) });
  expect(res.status).toBe(200);
  expect((await post("/auth/v1/token?grant_type=password", { email, password: "another password" })).status).toBe(200);
});
