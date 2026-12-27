import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { noTiles, signIn } from "./helpers.ts";

/** Checks the open page against the WCAG 2.2 A and AA rules that a program can judge. */
async function clean(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => `${n.target} ${n.failureSummary?.split("\n")[1]?.trim()}`).join(" | ")}`), where).toEqual([]);
}
// In two parts, so that each stays well inside the time limit on a slow computer.
const OPEN = [["/", "/report", "/report/garbage_missed", "/track", "/track/CMB-902", "/map", "/results"], ["/results/cmb", "/street", "/ask", "/news", "/login", "/register", "/reset", "/privacy"]];

for (const [lang, scheme, width] of [["en", "light", 1280], ["en", "dark", 390], ["si", "light", 390], ["ta", "dark", 1280]] as const) for (const [part, paths] of OPEN.entries()) {
  test(`public pages can be used by everyone: ${lang}, ${scheme}, part ${part + 1}`, async ({ page }) => {
    await noTiles(page);
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((l) => localStorage.setItem("civicconnect.lang", l), lang);
    for (const path of paths) {
      await page.goto(`/#${path}`);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator(".skel")).toHaveCount(0);
      await clean(page, path);
    }
    if (part === 0) return;
    await page.evaluate(() => localStorage.setItem("civicconnect.street", JSON.stringify({ name: "Kirulapone Avenue", council: "cmb", lat: 6.88, lng: 79.875, radius: 2000, area: "Kirulapone" })));
    await page.goto("/#/street"); await page.reload();
    await expect(page.locator(".street-top")).toBeVisible();
    await clean(page, "a chosen street");
  });
}
test("a citizen's own pages can be used by everyone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, "citizen");
  for (const path of ["/account", "/account/details", "/t/CMB-901", "/t/CMB-903", "/t/CMB-904"]) {
    await page.goto(`/#${path}`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".skel")).toHaveCount(0);
    await clean(page, path);
  }
});
for (const scheme of ["light", "dark"] as const) test(`staff pages can be used by everyone: ${scheme}`, async ({ page }) => {
  await noTiles(page);
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await signIn(page, "manager");
  for (const path of ["/staff", "/staff/list", "/staff/new", "/staff/people", "/staff/notices", "/staff/notes"]) {
    await page.goto(`/#${path}`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".skel")).toHaveCount(0);
    await clean(page, path);
  }
  await page.goto("/#/staff/list");
  await page.locator(".queue a").first().click();
  await expect(page.locator("h1")).toBeVisible();
  await clean(page, "one complaint");
});
