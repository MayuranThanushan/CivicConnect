import { signedIn, staffRpc } from "./api.ts";
import type { Words } from "./i18n.ts";

// Without this key phone alerts are not connected, and the bell only speaks while the site is open.
const KEY: string = import.meta.env.VITE_PUSH_KEY ?? "";
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
/** Lets alerts reach this phone when the site is closed. Call only after the person allowed notifications. */
export async function connectPhone(w: Words) {
  if (!KEY || !signedIn() || !("PushManager" in window)) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return;
  // An alert arrives empty, so what it says is kept here, in the person's language.
  await (await caches.open("phone-words")).put("/phone-words", new Response(JSON.stringify({ title: w.pushTitle, body: w.pushBody })));
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) }));
  await staffRpc("save_push", { p_endpoint: sub.endpoint });
}
