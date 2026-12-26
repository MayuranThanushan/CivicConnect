import { expect, test } from "@playwright/test";
import { fillReport, sendIt } from "./helpers.ts";

test("the security rules are on and block nothing the app needs", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));
  const res = await page.goto("/");
  expect(res!.headers()["content-security-policy"]).toContain("default-src 'none'");
  await fillReport(page, "Policy Street");
  await sendIt(page);
  await page.goto("/#/map");
  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(page.locator(".issue").first()).toBeVisible();
  await page.goto("/#/results");
  await expect(page.locator(".trend")).toBeVisible();
  await page.goBack(); await page.goBack();
  await expect(page.getByAltText("Before")).toBeVisible();
  expect(problems).toEqual([]);
});
