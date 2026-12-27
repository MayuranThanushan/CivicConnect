import { useEffect, useState } from "react";
import { Icon } from "../icons.tsx";
import type { Words } from "../i18n.ts";

/** What the browser says about location: it will ask, it may be used, it is blocked, or it does not tell. */
export type Allowed = "ask" | "yes" | "no" | "unknown";
const SAYS: Record<PermissionState, Allowed> = { prompt: "ask", granted: "yes", denied: "no" };
/** Follows the permission while the page is open, so turning location on in the browser is noticed at once. */
export function useAllowed(): Allowed {
  const [allowed, setAllowed] = useState<Allowed>("unknown");
  useEffect(() => {
    let status: PermissionStatus | undefined, on = true;
    const read = () => { if (on && status) setAllowed(SAYS[status.state]); };
    // Some browsers do not say when it changes, so it is read again when the person comes back from the settings.
    const back = () => { if (!document.hidden) void navigator.permissions?.query({ name: "geolocation" }).then((s) => { status = s; s.onchange = read; read(); }, () => {}); };
    back();
    document.addEventListener("visibilitychange", back);
    return () => { on = false; if (status) status.onchange = null; document.removeEventListener("visibilitychange", back); };
  }, []);
  return allowed;
}

export type Trouble = "" | "blocked" | "off";
/** Asks for location in our own words first, waits with the person while the browser asks, and says how to undo a "no". */
export function LocationHelp({ w, allowed, busy, trouble, pinned, onGo }: { w: Words; allowed: Allowed; busy: boolean; trouble: Trouble; pinned: boolean; onGo: () => void }) {
  if (busy && allowed === "ask") return <div className="where-am" role="status"><Icon name="locate" /><div><b>{w.locWait}</b></div></div>;
  if (busy) return null;
  if (trouble === "blocked") {
    const apple = /iPhone|iPad/.test(navigator.userAgent);
    return <div className="where-am" role="status"><Icon name="locate" /><div><b>{w.locOff}</b><ol>{(apple ? w.locStepsApple : w.locSteps).split("|").map((s) => <li key={s}>{s}</li>)}</ol><button type="button" onClick={onGo}>{w.retry}</button></div></div>;
  }
  if (trouble === "off") return <div className="where-am" role="status"><Icon name="locate" /><div><b>{w.noLocation}</b><p>{w.locPhone}</p><button type="button" onClick={onGo}>{w.retry}</button></div></div>;
  if (allowed === "ask" && !pinned) return <div className="where-am"><Icon name="locate" /><div><b>{w.locAsk_t}</b><p>{w.locAsk_p}</p><button type="button" onClick={onGo}>{w.locOn}</button></div></div>;
  return null;
}
