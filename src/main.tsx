import { lazy, StrictMode, Suspense, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Resident } from "./resident/Resident.tsx";
import "./style.css";

const Staff = lazy(() => import("./staff/Staff.tsx"));
const watch = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };

function App() {
  const path = useSyncExternalStore(watch, () => location.hash.slice(1) || "/");
  return path === "/staff" || path.startsWith("/staff/")
    ? <Suspense fallback={<main>…</main>}><Staff jobId={path.split("/")[2]} /></Suspense>
    : <Resident path={path} />;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
