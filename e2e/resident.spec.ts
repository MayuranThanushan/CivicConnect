import { expect, test } from "@playwright/test";
import { fillReport, noTiles, PHOTO } from "./helpers.ts";

test("report, follow, and find it again later", async ({ page }) => {
  await fillReport(page, "Near the bakery <b>x</b>");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/WEL-\d+/)).toBeVisible();
  await expect(page.getByText("Near the bakery <b>x</b>")).toBeVisible();
  await expect(page.getByAltText("Before")).toBeVisible();
  await page.goto("/#/");
  await page.getByRole("link", { name: /Bin overflowing/ }).click();
  await expect(page.getByText("Report received")).toBeVisible();
});

test("a lost connection keeps the form, and sending again makes one report", async ({ page }) => {
  await fillReport(page, "Retry corner");
  let tries = 0;
  // The first try reaches the council, but the answer is lost.
  await page.route("**/rpc/create_report", async (r) => { if (tries++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("No connection");
  await expect(page.getByLabel("Street or landmark")).toHaveValue("Retry corner");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/WEL-\d+/)).toBeVisible();
  expect(tries).toBe(2);
});

test("missing details, a refused location and a file that is not a photo", async ({ page, context }) => {
  await context.clearPermissions();
  await noTiles(page);
  await page.goto("/#/report");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("Please");
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_ok, bad) => bad!({ code: 1 } as GeolocationPositionError); });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("We could not get your location. Tap the map instead.")).toBeVisible();
  await page.locator("#photo").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByRole("alert")).toContainText("photo");
  await page.locator("#photo").setInputFiles(PHOTO);
  await expect(page.getByAltText("Your photo")).toBeVisible();
});

test("location outside the trial area is explained at once", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 7.29, longitude: 80.63 });
  await noTiles(page);
  await page.goto("/#/report");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText(/only covers/)).toBeVisible();
});

test("the pin can be placed with the keyboard", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report");
  await page.locator(".leaflet-container").press("Enter");
  await expect(page.locator(".pin")).toBeVisible();
  // The map has moved in close, with the pin in the middle.
  await expect.poll(async () => {
    const [pin, map] = await Promise.all([page.locator(".pin").boundingBox(), page.locator(".leaflet-container").boundingBox()]);
    return Math.abs(pin!.x + pin!.width / 2 - (map!.x + map!.width / 2));
  }).toBeLessThan(3);
});

test("a wrong link gives a plain message", async ({ page }) => {
  await page.goto(`/#/t/${"A".repeat(43)}`);
  await expect(page.getByRole("alert")).toContainText("could not find");
  await page.goto("/#/nowhere");
  await expect(page.getByRole("link", { name: "Report a problem" })).toBeVisible();
});

for (const [name, lang] of [["English", "en"], ["සිංහල", "si"], ["தமிழ்", "ta"]] as const)
  test(`${lang} fits a small phone and stays chosen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await noTiles(page);
    await page.goto("/");
    await page.getByRole("button", { name }).click();
    for (const path of ["/#/", "/#/report"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("h1")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
