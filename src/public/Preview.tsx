import type { Words } from "../i18n.ts";

/** Says that no council receives the reports yet. Take it away with VITE_COUNCILS_READY=yes, once the first council has agreed. */
export const Preview = ({ w }: { w: Words }) => import.meta.env.VITE_COUNCILS_READY === "yes" ? null : <p className="preview">{w.preview}</p>;
