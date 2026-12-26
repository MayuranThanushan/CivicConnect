import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { totp } from "../dev/totp.ts";
import { fillReport, noTiles, signIn } from "./helpers.ts";

test("two-step sign-in is set up once, then asks for a code", async ({ page }) => {
  const start = async () => {
    await page.goto("/#/staff");
    await page.getByLabel("Email").fill("other@example.test");
    await page.getByLabel("Password").fill("local-only");
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  await start();
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
  const picture = page.getByAltText("Code to scan with an authenticator app");
  expect(await picture.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(0);
  // Leaving halfway must not lock the person out.
  await page.reload();
  const secret = (await page.locator("code").textContent())!;
  const wrong = String((Number(totp(secret)) + 1) % 1_000_000).padStart(6, "0");
  await page.getByLabel("Six-digit code").fill(wrong);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toContainText("not correct");
  await page.getByLabel("Six-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Garbage jobs" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await start();
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await page.goto("/#/staff/results");
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await page.getByLabel("Six-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("an officer takes a phone report and passes on the private link", async ({ page, browser }) => {
  await noTiles(page);
  await signIn(page, "officer@example.test");
  await page.getByRole("link", { name: "New report by phone" }).click();
  await page.getByLabel("Garbage dumped here").check();
  await page.locator(".leaflet-container").click({ position: { x: 60, y: 60 } });
  await page.getByLabel("Street or landmark").fill("Phone caller lane");
  await page.getByRole("button", { name: "Send report" }).click();
  const link = await page.getByLabel("Private link").inputValue();
  const resident = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await resident.goto(link);
  await expect(resident.getByText("Phone caller lane")).toBeVisible();
  await expect(resident.getByText("Taken by council staff")).toBeVisible();
  await page.goto("/#/");
  await expect(page.getByText("Nothing reported from this phone yet.")).toBeVisible();
});

test("a caller is added to a problem that is already open", async ({ page }) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 6.889, longitude: 79.873 });
  const locate = () => page.getByRole("button", { name: "Use my location" }).click();
  await fillReport(page, "Joined by phone lane");
  await locate();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^WEL-\d+$/).textContent())!;
  await signIn(page, "officer@example.test");
  await page.getByRole("link", { name: "New report by phone" }).click();
  await locate();
  await page.getByRole("button", { name: "Yes, add me" }).click();
  await expect(page.getByText(ref)).toBeVisible();
  await expect(page.getByLabel("Private link")).toBeVisible();
});

test("an officer deletes an unsuitable photo", async ({ page }) => {
  await fillReport(page, "Photo lane");
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^WEL-\d+$/).textContent())!, url = page.url();
  await signIn(page, "officer@example.test");
  await page.getByRole("link", { name: new RegExp(ref) }).click();
  await page.getByText("Remove a photo").click();
  await page.getByLabel("Which photo?").selectOption({ index: 1 });
  await page.getByLabel("Why?").selectOption("person");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete the photo" }).click();
  await expect(page.getByText("Photo removed")).toBeVisible();
  await page.goto(url);
  await expect(page.getByText("A photo was removed")).toBeVisible();
  await expect(page.getByAltText("Before")).toHaveCount(0);
});

test("the spreadsheet downloads", async ({ page }) => {
  await signIn(page, "manager@example.test");
  await page.getByRole("link", { name: "Results" }).click();
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download spreadsheet" }).click();
  const text = readFileSync(await (await wait).path(), "utf8");
  expect(text).toContain("ref,category,status");
  expect(text).toContain('"WEL-900"');
  expect(text).not.toContain("Old late job");
});

test("a poster code places the pin; a bad one still opens the form", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/6.87470,79.86060");
  await expect(page.locator(".pin")).toBeVisible();
  await page.goto("/#/report/1.0,2.0");
  await expect(page.getByText(/only covers/)).toBeVisible();
  await page.goto("/#/report/nonsense");
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator(".pin")).toHaveCount(0);
});

test("the privacy notice reads well in every language on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/#/privacy");
  for (const name of ["English", "සිංහල", "தமிழ்"]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("link", { name: "contact@example.test" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
