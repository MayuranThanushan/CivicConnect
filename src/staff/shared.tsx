import type { Job } from "../api.ts";
import { words } from "../i18n.ts";

export const w = words.en;
export const BLOCKED = [["disposal_closed", "Disposal site is closed"], ["vehicle", "No vehicle"], ["access", "Cannot reach the place"]];
export const status = (j: Pick<Job, "status" | "overdue">) => <><span className={`tag ${j.status}`}>{j.status === "fix_submitted" ? "Waiting for the resident" : w[`s_${j.status}`]}</span>{j.overdue && <> <span className="tag late">Overdue</span></>}</>;
export const date = (iso: string, time = false) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", dateStyle: "medium", ...(time ? { timeStyle: "short" } : {}) }).format(new Date(iso));
