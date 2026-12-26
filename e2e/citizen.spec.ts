import { expect, test, type Page } from "@playwright/test";
import { fillReport, fits, noTiles, PHOTO, sendIt, signIn } from "./helpers.ts";

const at = async (page: Page, latitude: number, longitude: number) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude, longitude });
};

test("from the front page: choose a problem, file it as a guest, then track the number", async ({ page }) => {
  await noTiles(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Report it");
  await page.getByRole("link", { name: "Pothole or damaged road" }).click();
  await expect(page.getByRole("radio", { name: "Pothole or damaged road" })).toBeChecked();
  await fillReport(page, "Near the bakery <b>x</b>", { x: 200, y: 40 }, "Pothole or damaged road");
  await expect(page.getByText("Goes to:")).toContainText("Colombo, Roads and drains");
  const ref = await sendIt(page);
  await expect(page.getByText("Near the bakery <b>x</b>")).toBeVisible();
  await expect(page.getByAltText("Before")).toBeVisible();
  await page.goto("/#/");
  await page.getByLabel("Reference number").fill(ref.toLowerCase());
  await page.getByRole("button", { name: "Track" }).click();
  await expect(page.getByRole("heading", { name: "Pothole or damaged road" })).toBeVisible();
  await expect(page.getByText("This is progress only.")).toBeVisible();
  await expect(page.getByText("Near the bakery")).toHaveCount(0);
  await page.goto("/#/track/CMB-1");
  await expect(page.getByRole("alert")).toContainText("No complaint has this number");
});

test("someone files as a guest, makes an account, and brings the complaint along", async ({ page, browser }) => {
  await fillReport(page, "Guest first lane", { x: 80, y: 40 });
  const ref = await sendIt(page);
  await page.goto("/#/register");
  await page.getByLabel("Name").fill("Nimal Perera");
  await page.getByLabel("Email").fill("nimal@example.test");
  await page.getByLabel("Password").fill("a long password");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Add them to my account" }).click();
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toBeVisible();
  await page.getByLabel("Phone number").fill("12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toContainText("missing");
  await page.getByLabel("Phone number").fill("077 123 4567");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  // The same account on another phone.
  const other = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await signIn(other, "nimal", "a long password");
  await other.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(other.getByText("Guest first lane")).toBeVisible();
  await expect(other.getByAltText("Before")).toBeVisible();
  await other.getByRole("button", { name: "Menu" }).or(other.locator(".small-nav summary")).first().click();
  await other.getByRole("button", { name: "Sign out" }).click();
  await other.goto("/#/account");
  await expect(other.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("the pin finds the council, and a wrong pair is caught before sending", async ({ page }) => {
  await noTiles(page);
  await at(page, 9.664, 80.018);
  await page.goto("/#/report");
  await page.getByText("Blocked drain or canal").click();
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator("#council")).toHaveValue("jaf");
  await expect(page.getByText("We chose the council from the pin.")).toBeVisible();
  await page.getByLabel("Street or landmark").fill("Somewhere");
  await page.locator("#district").selectOption("galle");
  await page.locator("#council").selectOption("gal");
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByRole("alert")).toContainText("too far from the chosen council");
  await page.locator("#district").selectOption("jaffna");
  await page.locator("#council").selectOption({ label: "Rest of Jaffna District" });
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByText(/^JAFD-\d+$/)).toBeVisible();
});

test("a lost connection keeps the form, and sending again makes one complaint", async ({ page }) => {
  await fillReport(page, "Retry corner", { x: 120, y: 40 });
  let tries = 0;
  // The first try reaches the server, but the answer is lost.
  await page.route("**/rpc/create_report", async (r) => { if (tries++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByRole("alert")).toContainText("No connection");
  await expect(page.getByLabel("Street or landmark")).toHaveValue("Retry corner");
  await sendIt(page);
  expect(tries).toBe(2);
});

test("missing details, a refused location and a file that is not a photo", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/other");
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByRole("alert")).toContainText("Please choose");
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_ok, bad) => bad!({ code: 1 } as GeolocationPositionError); });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("We could not get your location. Tap the map instead.")).toBeVisible();
  await page.locator("#photo").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByRole("alert")).toContainText("photo");
  await fillReport(page, "Needs words", { x: 160, y: 40 }, "Something else");
  await page.getByRole("button", { name: "Send complaint" }).click();
  await expect(page.getByRole("alert")).toContainText("Please describe the problem");
  await page.getByLabel("Describe the problem").fill("A sign has fallen down");
  await page.locator("#photo").setInputFiles(PHOTO);
  await sendIt(page);
});

test("a neighbour joins the first complaint and never sees its words", async ({ page, browser }) => {
  await at(page, 6.905, 79.852);
  await fillReport(page, "Private words here");
  await page.getByRole("button", { name: "Use my location" }).click();
  await page.waitForTimeout(300);
  const ref = await sendIt(page);
  const next = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await noTiles(next);
  await at(next, 6.9051, 79.852);
  await next.goto("/#/report/garbage_missed");
  await next.getByRole("button", { name: "Use my location" }).click();
  await next.getByRole("button", { name: "Yes, add me" }).click();
  await expect(next.getByText(ref)).toBeVisible();
  await expect(next.getByText("Private words here")).toHaveCount(0);
  await expect(next.getByText("People reporting this").locator("..")).toContainText("2");
});

test("poster links place the pin; a bad one still opens the form", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/7.29200,80.63500");
  await expect(page.locator(".pin")).toBeVisible();
  await expect(page.locator("#council")).toHaveValue("kan");
  for (const bad of ["51.5,0.1", "nonsense", "%E0%A4%A"]) {
    await page.goto(`/#/report/${bad}`);
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await expect(page.locator(".pin")).toHaveCount(0);
  }
});

test("the pin can be placed with the keyboard", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report");
  await page.locator(".leaflet-container").press("Enter");
  await expect(page.locator(".pin")).toBeVisible();
});

test("wrong links and unknown pages give plain answers", async ({ page }) => {
  await page.goto(`/#/t/${"A".repeat(43)}`);
  await expect(page.getByRole("alert")).toContainText("could not find");
  await page.goto("/#/nowhere");
  await expect(page.locator("main").getByRole("link", { name: "File a complaint" })).toBeVisible();
});

test("sign-in and password problems are explained", async ({ page }) => {
  await signIn(page, "citizen", "nope");
  await expect(page.getByRole("alert")).toContainText("not correct");
  await page.goto("/#/register");
  await page.getByLabel("Name").fill("X");
  await page.getByLabel("Email").fill("citizen@example.test");
  await page.getByLabel("Password").fill("a long password");
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("alert")).toContainText("already exists");
  await page.goto("/#/reset");
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText("If that address has an account")).toBeVisible();
});

test("the link in a reset email opens the new password page and leaves no key in the address", async ({ page, request }) => {
  await request.post("/auth/v1/signup", { data: { email: "forgetful@example.test", password: "the old password", data: { name: "Forgetful" } } });
  const t = await (await request.post("/auth/v1/token?grant_type=password", { data: { email: "forgetful@example.test", password: "the old password" } })).json();
  await page.goto(`/#access_token=${t.access_token}&refresh_token=${t.refresh_token}&expires_in=3600&type=recovery`);
  await page.getByLabel("Password").fill("the new password");
  expect(page.url()).not.toContain("access_token");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "My complaints" })).toBeVisible();
  await signIn(page, "forgetful", "the new password");
  await expect(page.getByRole("heading", { name: "My complaints" })).toBeVisible();
});

for (const [name, lang] of [["English", "en"], ["සිංහල", "si"], ["தமிழ்", "ta"]] as const)
  test(`${lang} fits a small phone and stays chosen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await noTiles(page);
    await page.goto("/");
    await page.getByRole("button", { name }).click();
    for (const path of ["/", "/report", "/track", "/track/CMB-902", "/login", "/register", "/privacy"]) {
      await page.goto(`/#${path}`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("h1")).toBeVisible();
      await fits(page);
    }
  });
