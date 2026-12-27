import type { ReactNode } from "react";
import type { Category } from "./api.ts";
import { words } from "./i18n.ts";

/** A report as a Sri Lankan name board: the same thing in Sinhala, Tamil and English, whichever language the page is in. */
export function Board({ c, top, foot, children }: { c: Category | null; top: ReactNode; foot?: ReactNode; children?: ReactNode }) {
  return <div className={`sign${c ? "" : " bare"}`}><div>
    <div className="sign-top">{top}</div>
    {(["si", "ta", "en"] as const).map((l) => <p key={l} lang={l} className={`sign-${l}`}>{words[l][c ?? "type"]}</p>)}
    {foot && <div className="sign-foot">{foot}</div>}{children}</div></div>;
}
