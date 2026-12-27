import { lazy, StrictMode, Suspense, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { arriveFromEmail } from "./api.ts";
import { firstLanguage, words } from "./i18n.ts";
import { draft } from "./public/saved.ts";
import { applyTheme, Safe, Toasts } from "./ui.tsx";
import { Site } from "./public/Site.tsx";
import "./style.css";

const Staff = lazy(() => import("./staff/Staff.tsx"));
const watch = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };

function App() {
  const path = useSyncExternalStore(watch, () => location.hash.slice(1) || "/");
  return <>{path === "/staff" || path.startsWith("/staff/") ? <Suspense fallback={<main>…</main>}><Staff path={path.slice(6)} /></Suspense> : <Site path={path} />}<Toasts /></>;
}
applyTheme();
const open = arriveFromEmail(location.hash);
// Replaces the address, so the sign-in in the link does not stay in the browser's history.
if (open) history.replaceState(null, "", location.pathname + open);
createRoot(document.getElementById("root")!).render(<StrictMode><Safe w={words[firstLanguage()]}><App /></Safe></StrictMode>);
// Clears an unfinished report that is over a day old.
draft();
// Keeps the page on this phone, so it opens without a connection. Only on the finished site, never while developing.
if (import.meta.env.PROD && "serviceWorker" in navigator) addEventListener("load", () => {
  navigator.serviceWorker.register("/sw.js").then(async () => {
    const { active } = await navigator.serviceWorker.ready;
    await document.fonts.ready;
    // Fetched after the first page has opened, so these also work with no signal.
    await Promise.all([import("./public/Track.tsx"), import("./public/Explore.tsx"), import("./public/Account.tsx"), import("./public/Street.tsx")]);
    active?.postMessage(performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.startsWith(location.origin)));
  }).catch(() => { /* an extra: the site works without it */ });
});
