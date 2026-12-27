// Runs on Supabase, a few times an hour. See "Email, text and phone alerts" in docs/DEPLOY.md. Not connected to anything until its keys are set there.
import { sendAlerts } from "./core.ts";

const env = (name: string): string => Deno.env.get(name) ?? "";
const same = async (a: string, b: string) => { const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))); return x.every((n, i) => n === y[i]); };

Deno.serve(async (req: Request) => {
  if (!env("ALERTS_SECRET") || !(await same(req.headers.get("x-alerts-secret") ?? "", env("ALERTS_SECRET")))) return new Response(null, { status: 401 });
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const rpc = async (name: string, args: object) => {
    const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.status === 204 ? null : r.json();
  };
  return Response.json(await sendAlerts(rpc, { site: env("SITE_URL"), emailKey: env("EMAIL_KEY"), emailFrom: env("EMAIL_FROM"), smsUrl: env("SMS_URL"), smsUser: env("SMS_USER"), smsKey: env("SMS_KEY"), smsSender: env("SMS_SENDER"), pushKey: env("PUSH_KEY") }));
});
