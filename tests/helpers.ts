import { randomBytes } from "node:crypto";
import type { LocalDb } from "../dev/local-db.ts";

export const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]).toString("base64");
export const newToken = () => randomBytes(32).toString("base64url");
export const report = (over: Record<string, unknown> = {}) => ({
  p_council: "colombo", p_token: newToken(), p_category: "overflowing", p_lat: 6.8747, p_lng: 79.8606,
  p_place: "Beside the market", p_description: "", p_photo: JPEG, ...over,
});
/** Sends a report and returns its token, reference and internal id. */
export async function send(db: LocalDb, over: Record<string, unknown> = {}) {
  const args = report(over);
  const { ref } = await db.call("create_report", args);
  const { rows } = await db.pg.query<{ id: string }>("select id from app.issues where ref = $1", [ref]);
  return { token: args.p_token as string, ref: ref as string, id: rows[0]!.id };
}
