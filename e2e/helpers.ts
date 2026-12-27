import { expect, type Page } from "@playwright/test";
import { deflateSync, crc32 } from "node:zlib";

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
/** A 1600 x 1200 picture that is darker on one side, larger than we send, so shrinking is exercised. */
const png = (shade: number) => {
  const w = 1600, h = 1200, head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((w * 3 + 1) * h, shade);
  for (let y = 0; y < h; y++) { rows[y * (w * 3 + 1)] = 0; if (y < 500) rows.fill(shade - 50, y * (w * 3 + 1) + 1, (y + 1) * (w * 3 + 1)); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
};
export const photo = (shade: number) => ({ name: "bin.png", mimeType: "image/png", buffer: png(shade) });
export const PHOTO = photo(120);

/** Map pictures come from the internet; tests do not need them. */
export const noTiles = (page: Page) => page.route("https://tile.openstreetmap.org/**", (r) => r.abort());

export const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();
/** Fills the first three steps for Colombo. Each caller gives its own spot on the map, so reports do not look like the same problem. */
export async function fillReport(page: Page, place: string, spot = { x: 150, y: 120 }, category = "Garbage not collected") {
  await noTiles(page);
  await page.goto("/#/report");
  await page.locator(".pick").getByText(category, { exact: true }).click();
  await next(page);
  await page.locator("#district").selectOption("colombo");
  await page.locator("#council").selectOption("cmb");
  await page.locator(".leaflet-container").click({ position: spot });
  await page.getByLabel("Street or landmark").fill(place);
  await next(page);
  await page.locator("#photo").setInputFiles(PHOTO);
  await expect(page.getByAltText("Your photo")).toBeVisible();
}
export const sendIt = async (page: Page) => {
  await next(page);
  await page.getByRole("button", { name: "Send report" }).click();
  return (await page.getByText(/^CMB-\d+$/).textContent())!;
};
export async function signIn(page: Page, who: string, password = "local-only") {
  await page.goto("/#/login");
  await page.getByLabel("Email").fill(`${who}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
export const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
