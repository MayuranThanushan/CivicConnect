// Answers the same web addresses as Supabase, using the local database. Never used in production.
import { readFileSync } from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import QRCode from "qrcode";
import { newSecret, totp } from "./totp.ts";
import { createLocalDb, UnknownFunction, type LocalDb } from "./local-db.ts";

const sign = (text: string) => createHmac("sha256", "local-development-only").update(text).digest("base64url");
type Level = "aal1" | "aal2";
const issue = (sub: string, aal: Level, use: "access" | "refresh", seconds: number) => {
  const text = Buffer.from(JSON.stringify({ sub, aal, use, exp: Date.now() + seconds * 1000 })).toString("base64url");
  return `${text}.${sign(text)}`;
};
const tokens = (sub: string, aal: Level) => ({ access_token: issue(sub, aal, "access", 3600), refresh_token: issue(sub, aal, "refresh", 604800), expires_in: 3600 });
function verify(token: string, use: string): { sub: string; aal: Level } | null {
  const [text = "", mac = ""] = token.split(".");
  const good = Buffer.from(sign(text)), given = Buffer.from(mac);
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  const claims = JSON.parse(Buffer.from(text, "base64url").toString());
  return claims.use === use && claims.exp > Date.now() ? claims : null;
}
async function readJson(req: IncomingMessage) {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) { size += part.length; if (size > 1_000_000) throw new SyntaxError("too large"); parts.push(part); }
  return JSON.parse(Buffer.concat(parts).toString() || "{}");
}

export function localBackend(ready: Promise<LocalDb>) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? "/", "http://local");
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([^/]+)$/)?.[1];
    if (!rpc && !url.pathname.startsWith("/auth/v1/")) return next();
    try {
      const db = await ready, body = await readJson(req);
      const token = req.headers.authorization?.replace(/^Bearer /, "");
      const who = token ? verify(token, "access") : undefined;
      if (rpc) {
        if (who === null) return send(401, { code: "PGRST301", message: "JWT invalid" });
        const result = await db.call(rpc, body, { userId: who?.sub, aal: who?.aal });
        return send(200, result ?? null);
      }
      if (url.pathname === "/auth/v1/logout") { res.writeHead(204); return res.end(); }
      if (url.pathname === "/auth/v1/signup") {
        if (String(body.password).length < 10) return send(422, { error_code: "weak_password" });
        const made = await db.pg.query<{ id: string }>("insert into auth.users (email, password, raw_user_meta_data) values (lower($1), $2, $3) on conflict do nothing returning id", [body.email, body.password, body.data ?? {}]);
        return made.rows[0] ? send(200, tokens(made.rows[0].id, "aal1")) : send(422, { error_code: "user_already_exists" });
      }
      if (url.pathname === "/auth/v1/recover") {
        const id = (await db.pg.query<{ id: string }>("select id from auth.users where email = lower($1)", [body.email])).rows[0]?.id;
        // There is no email on your own computer, so the link appears where the program runs.
        if (id) { const t = tokens(id, "aal1"); console.log(`Password reset link: ${url.searchParams.get("redirect_to")}#access_token=${t.access_token}&refresh_token=${t.refresh_token}&expires_in=3600&type=recovery`); }
        return send(200, {});
      }
      if (url.pathname !== "/auth/v1/token") {
        if (!who) return send(401, {});
        // Two-step sign-in. The person's id doubles as the id of their one authenticator.
        type Row = { totp_secret: string | null; totp_ready: boolean };
        const row = (await db.pg.query<Row>("select totp_secret, totp_ready from auth.users where id = $1", [who.sub])).rows[0]!;
        const step = `${req.method} ${url.pathname.replace("/auth/v1", "").replace(who.sub, ":id")}`;
        if (step === "GET /user") return send(200, { id: who.sub, factors: row.totp_secret ? [{ id: who.sub, factor_type: "totp", status: row.totp_ready ? "verified" : "unverified" }] : [] });
        if (step === "PUT /user") {
          if (row.totp_ready && who.aal !== "aal2") return send(401, { error_code: "insufficient_aal" });
          if (String(body.password).length < 10) return send(422, { error_code: "weak_password" });
          await db.pg.query("update auth.users set password = $2 where id = $1", [who.sub, body.password]);
          return send(200, { id: who.sub });
        }
        if (step === "DELETE /factors/:id" && !row.totp_ready) { await db.pg.query("update auth.users set totp_secret = null where id = $1", [who.sub]); return send(200, {}); }
        if (step === "POST /factors" && !row.totp_secret) {
          const secret = newSecret(), uri = `otpauth://totp/CivicConnect?secret=${secret}&issuer=CivicConnect`;
          await db.pg.query("update auth.users set totp_secret = $2 where id = $1", [who.sub, secret]);
          return send(200, { id: who.sub, type: "totp", totp: { secret, uri, qr_code: await QRCode.toString(uri, { type: "svg" }) } });
        }
        if (step === "POST /factors/:id/challenge") return send(200, { id: "challenge" });
        if (step === "POST /factors/:id/verify" && row.totp_secret) {
          if (![-1, 0, 1].some((n) => totp(row.totp_secret!, n) === body.code)) return send(422, { error_code: "mfa_verification_failed" });
          await db.pg.query("update auth.users set totp_ready = true where id = $1", [who.sub]);
          return send(200, tokens(who.sub, "aal2"));
        }
        return send(404, {});
      }
      if (url.searchParams.get("grant_type") === "refresh_token") {
        const old = verify(String(body.refresh_token), "refresh");
        return old ? send(200, tokens(old.sub, old.aal)) : send(400, { error_code: "refresh_token_not_found" });
      }
      const userId = (await db.pg.query<{ id: string }>("select id from auth.users where email = lower($1) and password = $2", [body.email, body.password])).rows[0]?.id;
      if (!userId) return send(400, { error_code: "invalid_credentials" });
      send(200, tokens(userId, "aal1"));
    } catch (e) {
      if (e instanceof UnknownFunction) return send(404, { code: "PGRST202", message: "Function not found" });
      if (e instanceof SyntaxError) return send(400, { code: "PGRST102", message: "Bad request" });
      const { code = "XX000", message } = e as { code?: string; message: string };
      send(400, { code, message });
    }
  };
}

export const localBackendPlugin = (dataDir?: string): Plugin => ({
  name: "local-backend",
  configureServer(server) {
    const handle = localBackend(createLocalDb({ dataDir, sample: true }));
    server.middlewares.use((req, res, next) => void handle(req, res, next));
  },
  // The browser tests use the finished build, with the same security headers as the live site.
  configurePreviewServer(server) {
    const headers = readFileSync("public/_headers", "utf8").split(/\r?\n/).flatMap((l) => l.match(/^\s+([\w-]+): (.+)$/)?.slice(1, 3) ?? []);
    const handle = localBackend(createLocalDb({ sample: true }));
    server.middlewares.use((req, res, next) => {
      for (let i = 0; i < headers.length; i += 2) res.setHeader(headers[i]!, headers[i + 1]!);
      void handle(req, res, next);
    });
  },
});
