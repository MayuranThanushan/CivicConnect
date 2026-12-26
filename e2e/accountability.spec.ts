import { expect, test, type Page } from "@playwright/test";
import { fillReport, noTiles, signIn } from "./helpers.ts";

const at = async (page: Page, latitude: number, longitude: number) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude, longitude });
};

test("a neighbour joins the first report and both follow one job", async ({ page, browser }) => {
  await at(page, 6.864, 79.861);
  await fillReport(page, "Private words here");
  await page.getByRole("button", { name: "Use my location" }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^WEL-\d+$/).textContent())!;

  const next = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await noTiles(next);
  await at(next, 6.8641, 79.861);
  await next.goto("/#/report");
  await next.getByRole("button", { name: "Use my location" }).click();
  await expect(next.getByText("Already reported close by. Is it the same problem?")).toBeVisible();
  await next.getByRole("button", { name: "Yes, add me" }).click();
  await expect(next.getByText(ref)).toBeVisible();
  await expect(next.getByText("People reporting this: 2")).toBeVisible();
  await expect(next.getByText("Private words here")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("People reporting this: 2")).toBeVisible();
  await next.goto("/#/");
  await expect(next.getByRole("link", { name: new RegExp(ref) })).toBeVisible();
});

test("if the nearby check fails, the report can still be sent", async ({ page }) => {
  await page.route("**/rpc/nearby_issues", (r) => r.abort());
  await fillReport(page, "Weak signal lane");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/^WEL-\d+$/)).toBeVisible();
});

test("an officer sees late work with its reason, and opens the job", async ({ page }) => {
  await signIn(page, "officer@example.test");
  await page.getByRole("link", { name: "Results" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  const card = page.locator(".card", { hasText: "WEL-900" });
  await expect(card).toContainText("Disposal site is closed");
  await expect(card).toContainText("head of department");
  await expect(card).toContainText("Team B");
  const share = await page.getByRole("link", { name: "Share the late list on WhatsApp" }).getAttribute("href");
  expect(share).toContain("https://wa.me/?text=");
  expect(decodeURIComponent(share!)).toContain("WEL-900");
  expect(decodeURIComponent(share!)).not.toContain("Old late job");
  await expect(page.getByRole("row", { name: /Team B/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await card.getByRole("link", { name: "Open the job" }).click();
  await expect(page.getByText("Passed to the head of department.")).toBeVisible();
});

test("a field worker is not offered results and cannot open them", async ({ page }) => {
  await signIn(page, "field.a@example.test");
  await expect(page.getByRole("link", { name: "Results" })).toHaveCount(0);
  await page.goto("/#/staff/results");
  await expect(page.getByRole("alert")).toContainText("do not have access");
});
