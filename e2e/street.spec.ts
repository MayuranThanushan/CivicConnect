import { expect, test } from "@playwright/test";
import { fillReport, fits, noTiles, sendIt, signIn } from "./helpers.ts";

const spot = { name: "Kirulapone Avenue", council: "cmb", lat: 6.88, lng: 79.875, radius: 1000, area: null };

test("a guest looks up a street, picks the garbage area, and finds it again on the front page", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/street");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What’s up on your street?");
  await page.getByRole("searchbox").fill("Colom");
  await page.locator(".places-found button").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Colombo");
  await page.getByRole("button", { name: "2 km" }).click();
  await expect(page.getByRole("button", { name: "2 km" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Your collection area").selectOption("Borella");
  // Borella has a truck every day, so it is today or, later in the day, tomorrow.
  await expect(page.locator(".bins .big")).toHaveText(/^(Today|Tomorrow)$/);
  await expect(page.locator(".bins")).toContainText("Every day, from 06:00");
  await expect(page.getByRole("link", { name: "Sign in to follow it" })).toBeVisible();
  await fits(page);
  await page.goto("/#/");
  await expect(page.locator(".my-street")).toContainText("Colombo");
  await expect(page.locator(".my-street")).toContainText("Garbage, from 06:00");
  // Only a rounded spot is kept, and only here.
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("civicconnect.street")!));
  expect(String(kept.lat).split(".")[1]!.length).toBeLessThanOrEqual(3);
  await page.locator(".my-street a").click();
  await page.getByRole("button", { name: "Another street" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What’s up on your street?");
});

test("location finds the street, and a no is explained", async ({ browser }) => {
  const near = await browser.newContext({ geolocation: { latitude: 7.2906, longitude: 80.6337, accuracy: 10 }, permissions: ["geolocation"] }), page = await near.newPage();
  await noTiles(page);
  await page.goto("/#/street");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Near me");
  await expect(page.locator(".head .lead")).toHaveText("Kandy");
  await near.close();
  const shut = await browser.newContext(), other = await shut.newPage();
  await other.addInitScript(() => { navigator.geolocation.watchPosition = (_ok, bad) => { setTimeout(() => bad!({ code: 1 } as GeolocationPositionError), 20); return 1; }; });
  await other.goto("/#/street");
  await other.getByRole("button", { name: "Use my location" }).click();
  await expect(other.getByText("Location is turned off for this site.")).toBeVisible();
  await shut.close();
});

test("someone with an account follows a street, and it is there on another phone", async ({ page, browser }) => {
  await noTiles(page);
  await page.addInitScript((s) => { if (!localStorage.getItem("civicconnect.street")) localStorage.setItem("civicconnect.street", JSON.stringify(s)); }, spot);
  await signIn(page, "neighbour");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My reports");
  await page.goto("/#/street");
  await page.getByRole("button", { name: "Follow this street" }).click();
  await expect(page.getByText("You follow this street")).toBeVisible();
  await page.getByLabel("Your collection area").selectOption("Kirulapone");
  await expect(page.locator(".bins")).toContainText("Recycling");
  const phone = await browser.newContext(), two = await phone.newPage();
  await noTiles(two);
  await signIn(two, "neighbour");
  await expect(two.getByRole("heading", { level: 1 })).toHaveText("My reports");
  await two.goto("/#/street");
  await expect(two.getByRole("heading", { level: 1 })).toHaveText("Kirulapone Avenue");
  await expect(two.getByLabel("Your collection area")).toHaveValue("Kirulapone");
  await two.getByRole("button", { name: "Stop following" }).click();
  await expect(two.getByRole("button", { name: "Follow this street" })).toBeVisible();
  // The next person on this phone does not see the street.
  await two.goto("/#/account");
  await two.locator(".me nav").getByRole("button", { name: "Sign out" }).click();
  expect(await two.evaluate(() => localStorage.getItem("civicconnect.street"))).toBeNull();
  await phone.close();
});

test("a manager enters a collection day, citizens see it, and it can be corrected and deleted", async ({ page, browser }) => {
  await signIn(page, "manager");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good");
  await page.goto("/#/staff/notices");
  const box = page.locator(".rounds"), row = box.locator("li", { hasText: "Journey Lane" });
  await box.getByLabel("Area or road").fill("Journey Lane");
  await box.getByRole("button", { name: "Save collection days" }).click();
  await expect(box.getByText("Choose at least one day.")).toBeVisible();
  await box.getByRole("button", { name: "Mon", exact: true }).click();
  await box.getByRole("button", { name: "Save collection days" }).click();
  await expect(row).toContainText("Garbage · Mon");
  await row.getByRole("button", { name: /^Change/ }).click();
  await box.getByRole("button", { name: "Fri", exact: true }).click();
  await box.getByLabel("Usual start time (optional)").fill("07:15");
  await box.getByRole("button", { name: "Save collection days" }).click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Mon, Fri, from 07:15");
  const guest = await browser.newContext(), out = await guest.newPage();
  await noTiles(out);
  await out.addInitScript((s) => localStorage.setItem("civicconnect.street", JSON.stringify(s)), { ...spot, area: "Journey Lane" });
  await out.goto("/#/street");
  await expect(out.locator(".bins")).toContainText("Every Monday, Friday, from 07:15");
  await guest.close();
  page.on("dialog", (d) => d.accept());
  await row.getByRole("button", { name: /^Delete/ }).click();
  await expect(row).toHaveCount(0);
});

test("two reports of one problem become one job, and both people follow it", async ({ page, browser }) => {
  const one = await browser.newContext(), two = await browser.newContext(), a = await one.newPage(), b = await two.newPage(), at = { x: 90, y: 200 };
  await fillReport(a, "Old Cemetery Gate", at, "Neglected cemetery");
  const first = await sendIt(a);
  await fillReport(b, "Cemetery Back Wall", at, "Neglected cemetery");
  const second = await sendIt(b);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page, "officer");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Good");
  await page.goto("/#/staff/list");
  await page.getByRole("link", { name: new RegExp(first) }).click();
  const near = page.locator(".similar");
  await expect(near.getByRole("button", { name: "Choose at least one" })).toBeDisabled();
  await near.getByRole("checkbox", { name: new RegExp(second) }).check();
  await near.getByRole("button", { name: `Make it one job with ${first}` }).click();
  await expect(page.getByText(`Joined to this job: ${second}`)).toBeVisible();
  await expect(near).toHaveCount(0);
  await page.locator(".note").getByRole("link", { name: second }).click();
  await expect(page.getByText(`This is part of ${first}`)).toBeVisible();
  await b.reload();
  await expect(b.getByText(first, { exact: true }).first()).toBeVisible();
  await expect(b.getByText("Reports of the same problem were put together")).toBeVisible();
  // The old number still leads to the job.
  await b.goto(`/#/track/${second}`);
  await expect(b.locator(".state")).toContainText(first);
  await one.close(); await two.close();
});

test("a council's month is a picture that can be saved", async ({ page }) => {
  await page.goto("/#/results/cmb");
  await page.getByRole("button", { name: "This month so far" }).click();
  const card = page.locator(".month canvas");
  await expect(card).toHaveAttribute("aria-label", /^Colombo, \p{L}+ \d{4}: \d+ fixed, \d+ came in\.$/u);
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save the picture" }).click();
  expect((await wait).suggestedFilename()).toMatch(/^civicconnect-cmb-\d{4}-\d{2}\.png$/);
  // It is drawn, not blank: the paper is orange and the board white.
  const [paper, board] = await card.evaluate((c: HTMLCanvasElement) => [[10, 10], [540, 200]].map(([x, y]) => [...c.getContext("2d")!.getImageData(x!, y!, 1, 1).data].slice(0, 3).join()));
  expect(paper).toBe("248,99,8"); expect(board).toBe("255,255,255");
  await fits(page);
});

test("the dashboard names the places that keep breaking", async ({ page }) => {
  await signIn(page, "manager");
  const row = page.locator(".trouble li", { hasText: "Baseline Road, near the bridge" });
  await expect(row).toContainText("4×");
  await row.getByRole("link").click();
  await expect(page.getByText("Reported 4 times at this spot in 12 months.")).toBeVisible();
});
