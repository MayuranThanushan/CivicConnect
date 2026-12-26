import { expect, type Page } from "@playwright/test";
import { deflateSync, crc32 } from "node:zlib";

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
/** A plain 1600 x 1200 picture, larger than we send, so shrinking is exercised. */
const png = (() => {
  const w = 1600, h = 1200, head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((w * 3 + 1) * h, 120);
  for (let y = 0; y < h; y++) rows[y * (w * 3 + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
})();
export const PHOTO = { name: "bin.png", mimeType: "image/png", buffer: png };

/** Map pictures come from the internet; tests do not need them. */
export const noTiles = (page: Page) => page.route("https://tile.openstreetmap.org/**", (r) => r.abort());

export async function fillReport(page: Page, place: string) {
  await noTiles(page);
  await page.goto("/#/report");
  await page.getByLabel("Bin overflowing").check();
  await page.locator(".leaflet-container").click({ position: { x: 150, y: 120 } });
  await page.getByLabel("Street or landmark").fill(place);
  await page.locator("#photo").setInputFiles(PHOTO);
  await expect(page.getByAltText("Your photo")).toBeVisible();
}
export async function signIn(page: Page, email: string) {
  await page.goto("/#/staff");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("local-only");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Garbage jobs" })).toBeVisible();
}
