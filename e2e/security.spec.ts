import { expect, test } from "@playwright/test";
import { fillReport } from "./helpers.ts";

test("the security rules are on and block nothing the app needs", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) problems.push(m.text()); });
  page.on("pageerror", (e) => problems.push(e.message));
  const res = await page.goto("/");
  expect(res!.headers()["content-security-policy"]).toContain("default-src 'none'");
  await fillReport(page, "Policy Street");
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByAltText("Before")).toBeVisible();
  expect(problems).toEqual([]);
});
