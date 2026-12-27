import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { fits, noTiles, signIn } from "./helpers.ts";

// Runs after every other journey: a storm changes the front page for everyone.
test("a manager turns storm mode on, citizens see what to do, and it is turned off again", async ({ page, browser }) => {
  await signIn(page, "manager");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Storm mode is on", { exact: true })).toBeVisible();
  await fits(page);
  const guest = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: "reduce" }), out = await guest.newPage();
  await noTiles(out);
  await out.goto("/#/");
  const strip = out.locator(".storm");
  await expect(strip).toContainText("Colombo · Until");
  await expect(strip.getByRole("link", { name: "117" })).toHaveAttribute("href", "tel:117");
  await fits(out);
  expect((await new AxeBuilder({ page: out }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => v.id)).toEqual([]);
  await strip.getByRole("link", { name: "Fallen or dangerous tree" }).click();
  await expect(out.getByText("Step 2 of 4")).toBeVisible();
  await out.goto("/#/report");
  await expect(out.locator(".storm.in-card")).toBeVisible();
  await fits(out);
  await page.getByRole("button", { name: "Turn it off" }).click();
  await expect(page.getByText("Heavy rain coming?")).toBeVisible();
  await out.reload();
  await expect(out.locator(".pick").first()).toBeVisible();
  await expect(out.locator(".storm")).toHaveCount(0);
  await guest.close();
});
