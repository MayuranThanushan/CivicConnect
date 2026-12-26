// Answers the same web addresses as Supabase, using the local database. Never used in production.
import { readFileSync } from "node:fs";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { createLocalDb, UnknownFunction, type LocalDb } from "./local-db.ts";

const sign = (text: string) => createHmac("sha256", "local-development-only").update(text).digest("base64url");
const issue = (sub: string, use: "access" | "refresh", seconds: number) => {
  const text = Buffer.from(JSON.stringify({ sub, use, exp: Date.now() + seconds * 1000 })).toString("base64url");
  return `${text}.${sign(text)}`;
};
function verify(token: string, use: string): string | null {
  const [text = "", mac = ""] = token.split(".");
  const good = Buffer.from(sign(text)), given = Buffer.from(mac);
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  const claims = JSON.parse(Buffer.from(text, "base64url").toString());
  return claims.use === use && claims.exp > Date.now() ? claims.sub : null;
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
    if (req.method !== "POST" || (!rpc && !url.pathname.startsWith("/auth/v1/"))) return next();
    try {
      const db = await ready, body = await readJson(req);
      if (rpc) {
        const token = req.headers.authorization?.replace(/^Bearer /, "");
        const userId = token ? verify(token, "access") : undefined;
        if (userId === null) return send(401, { code: "PGRST301", message: "JWT invalid" });
        const result = await db.call(rpc, body, { userId });
        return send(200, result ?? null);
      }
      if (url.pathname === "/auth/v1/logout") { res.writeHead(204); return res.end(); }
      if (url.pathname !== "/auth/v1/token") return send(404, {});
      let userId: string | null | undefined;
      if (url.searchParams.get("grant_type") === "refresh_token") userId = verify(String(body.refresh_token), "refresh");
      else userId = (await db.pg.query<{ id: string }>("select id from auth.users where email = $1 and password = $2", [body.email, body.password])).rows[0]?.id;
      if (!userId) return send(400, { error_code: "invalid_credentials" });
      send(200, { access_token: issue(userId, "access", 3600), refresh_token: issue(userId, "refresh", 604800), expires_in: 3600 });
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
    const handle = localBackend(createLocalDb({ dataDir }));
    server.middlewares.use((req, res, next) => void handle(req, res, next));
  },
  // The browser tests use the finished build, with the same security headers as the live site.
  configurePreviewServer(server) {
    const headers = readFileSync("public/_headers", "utf8").split("\n").flatMap((l) => l.match(/^\s+([\w-]+): (.+)$/)?.slice(1, 3) ?? []);
    const handle = localBackend(createLocalDb({ sample: true }));
    server.middlewares.use((req, res, next) => {
      for (let i = 0; i < headers.length; i += 2) res.setHeader(headers[i]!, headers[i + 1]!);
      void handle(req, res, next);
    });
  },
});
