// Lets the site open without a connection. It keeps the page and the files already used, and nothing about any report.
const KEEP = "civicconnect-1", MOST = 60;
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(KEEP).then((c) => c.add("/"))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("civicconnect-") && k !== KEEP) await caches.delete(k);
  await self.clients.claim();
})()));
// The files of the first visit arrived before this did, so the page sends their names.
self.addEventListener("message", (e) => e.waitUntil((async () => {
  const c = await caches.open(KEEP);
  for (const u of Array.isArray(e.data) ? e.data : []) if (ours(new URL(u, location.href)) && !(await c.match(u, { ignoreVary: true }))) await c.add(u).catch(() => {});
})()));
const ours = (u) => u.origin === location.origin && (u.pathname.startsWith("/assets/") || u.pathname === "/icon.svg");

async function page(request) {
  const c = await caches.open(KEEP);
  try {
    const res = await fetch(request);
    if (res.ok && (res.headers.get("content-type") ?? "").includes("text/html")) await c.put("/", res.clone());
    return res;
  } catch { return (await c.match("/", { ignoreVary: true })) ?? Response.error(); }
}
// These names change whenever their content does, so a kept copy is always right.
async function file(request) {
  const c = await caches.open(KEEP), kept = await c.match(request, { ignoreVary: true });
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok) { await c.put(request, res.clone()); const all = await c.keys(); for (const old of all.filter((r) => new URL(r.url).pathname !== "/").slice(0, Math.max(0, all.length - MOST))) await c.delete(old); }
  return res;
}
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (e.request.mode === "navigate" && u.origin === location.origin && u.pathname === "/") e.respondWith(page(e.request));
  else if (ours(u)) e.respondWith(file(e.request));
});
// An alert sent while the site is closed. It carries nothing, so no company in between learns anything from it.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  let say = { title: "News about your report", body: "Open CivicConnect to see it." };
  try { say = await (await (await caches.open("phone-words")).match("/phone-words")).json(); } catch { /* the words above */ }
  await self.registration.showNotification(say.title, { body: say.body, tag: "civicconnect", icon: "/icon.svg", data: "#/account" });
})()));
// Pressing an alert opens the page it is about.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const to = String(e.notification.data ?? "");
  e.waitUntil(clients.matchAll({ type: "window" }).then(async (all) => { const url = `/${to.startsWith("#/") ? to : ""}`; if (all[0]) { await all[0].focus(); await all[0].navigate(url).catch(() => {}); } else await clients.openWindow(url); }));
});
