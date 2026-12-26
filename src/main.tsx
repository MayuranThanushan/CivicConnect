import { lazy, StrictMode, Suspense, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { arriveFromEmail } from "./api.ts";
import { applyTheme, Toasts } from "./ui.tsx";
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
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
