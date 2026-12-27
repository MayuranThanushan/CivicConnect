// Takes what the database lined up and hands it to whoever delivers it. Knows nothing about where it runs, so it can be tested without sending anything.
import { say, STOP, type Said, type Tongue } from "./words.ts";

export type Due = { id: string; channel: "email" | "sms" | "push"; kind: Said; ref: string; lang: Tongue; to: string[] };
export type Rpc = (name: string, args: object) => Promise<any>;
export type Keys = { site: string; emailKey: string; emailFrom: string; smsUrl: string; smsUser: string; smsKey: string; smsSender: string; pushKey: string };
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal; redirect?: "error" }) => Promise<{ ok: boolean; status: number }>;

const linkOf = (site: string, d: Due) => `${site.replace(/\/$/, "")}/#${d.kind === "note_reply" ? "/ask" : d.ref ? `/t/${d.ref}` : "/street"}`;
const code = (b: ArrayBuffer | Uint8Array | string) => btoa(String.fromCharCode(...(typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const plain = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Proves to a browser maker's push service that the alert comes from this site (RFC 8292). The alert itself is empty; the phone knows what to show. */
export async function pushProof(endpoint: string, jwk: JsonWebKey, site: string, now = Date.now()) {
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const text = `${code('{"typ":"JWT","alg":"ES256"}')}.${code(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site }))}`;
  const mac = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(text));
  return `vapid t=${text}.${code(mac)}, k=${code(new Uint8Array([4, ...plain(jwk.x!), ...plain(jwk.y!)]))}`;
}

async function deliver(d: Due, k: Keys, get: Fetch): Promise<{ problem?: string; gone?: string[] }> {
  const words = say(d.kind, d.ref, d.lang), link = linkOf(k.site, d), [to] = d.to, signal = AbortSignal.timeout(15_000);
  if (!to) return { problem: "no address" };
  if (d.channel === "email") {
    if (!k.emailKey || !k.emailFrom) return { problem: "email is not connected" };
    // The id stops a second copy if the answer to the first try was lost.
    const r = await get("https://api.resend.com/emails", { method: "POST", signal, headers: { authorization: `Bearer ${k.emailKey}`, "content-type": "application/json", "idempotency-key": d.id },
      body: JSON.stringify({ from: k.emailFrom, to: [to], subject: words, text: `${words}\n\n${link}\n\n${STOP[d.lang]}\n${k.site.replace(/\/$/, "")}/#/account/details` }) });
    return r.ok ? {} : { problem: `email service said ${r.status}` };
  }
  if (d.channel === "sms") {
    if (!k.smsUrl || !k.smsKey) return { problem: "text messages are not connected" };
    const r = await get(k.smsUrl, { method: "POST", signal, headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ user_id: k.smsUser, api_key: k.smsKey, sender_id: k.smsSender, to: to.replace(/^0/, "94"), message: `${words} ${link}` }).toString() });
    return r.ok ? {} : { problem: `text service said ${r.status}` };
  }
  if (!k.pushKey) return { problem: "phone alerts are not connected" };
  const jwk = JSON.parse(k.pushKey) as JsonWebKey, gone: string[] = [], bad: number[] = [];
  let reached = 0;
  for (const endpoint of d.to) {
    const r = await get(endpoint, { method: "POST", signal: AbortSignal.timeout(15_000), redirect: "error", headers: { authorization: await pushProof(endpoint, jwk, k.site), ttl: "86400", urgency: "normal" } }).catch(() => ({ ok: false, status: 0 }));
    // The person removed the site or took the permission back.
    if (r.status === 404 || r.status === 410) gone.push(endpoint); else if (r.ok) reached++; else bad.push(r.status);
  }
  // One phone reached is enough. Trying again would tell that one twice.
  return { gone, problem: !reached && bad.length ? `phone service said ${bad.join(", ")}` : undefined };
}

/** One round. Returns how many went and how many did not. */
export async function sendAlerts(rpc: Rpc, keys: Keys, get: Fetch = fetch as unknown as Fetch) {
  const due: Due[] = await rpc("take_outbox", { p_limit: 50 });
  let sent = 0, failed = 0;
  for (const d of due) {
    // Only the kind of error is kept: a full message could hold an address or a key.
    const { problem, gone } = await deliver(d, keys, get).catch((e): { problem: string; gone?: string[] } => ({ problem: `no answer (${e instanceof Error ? e.name : "error"})` }));
    await rpc("finish_outbox", { p_id: d.id, p_problem: problem ?? null, p_gone: gone ?? [] });
    if (problem) failed++; else sent++;
  }
  return { sent, failed };
}
