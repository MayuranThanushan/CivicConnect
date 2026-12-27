import { expect, test, type Page } from "@playwright/test";
import { fillReport, fits, next, noTiles, photo, PHOTO, sendIt, signIn } from "./helpers.ts";

const at = async (page: Page, latitude: number, longitude: number) => {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude, longitude });
};

test("from the front page: choose a problem, file it as a guest, then track the number", async ({ page }) => {
  await noTiles(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("That pothole won’t report itself.");
  await page.getByRole("link", { name: "Pothole or damaged road", exact: true }).click();
  await expect(page.getByText("Step 2 of 4")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("radio", { name: "Pothole or damaged road" })).toBeChecked();
  await fillReport(page, "Near the bakery <b>x</b>", { x: 200, y: 40 }, "Pothole or damaged road");
  await next(page);
  await expect(page.getByText("Goes to:")).toContainText("Colombo, Roads and drains");
  await page.getByRole("button", { name: "Change: Details" }).click();
  const ref = await sendIt(page);
  await expect(page.getByText(`Sent. Your number is ${ref}.`)).toBeVisible();
  await expect(page.getByText("Near the bakery <b>x</b>")).toBeVisible();
  await expect(page.getByAltText("Before")).toBeVisible();
  await page.goto("/#/");
  await page.getByLabel("Reference number").fill("hello");
  await page.getByRole("button", { name: "Track" }).click();
  await expect(page.getByText("Numbers look like CMB-1024.")).toBeVisible();
  await page.getByLabel("Reference number").fill(ref.toLowerCase().replace("-", " "));
  await page.getByRole("button", { name: "Track" }).click();
  await expect(page.getByRole("heading", { name: "Pothole or damaged road" })).toBeVisible();
  await expect(page.getByText("This page shows progress only.")).toBeVisible();
  await expect(page.getByText("Near the bakery")).toHaveCount(0);
  await page.goto("/#/track/CMB-1");
  await expect(page.getByRole("alert")).toContainText("No report has this number");
});

test("someone files as a guest, makes an account, and brings the complaint along", async ({ page, browser }) => {
  await fillReport(page, "Guest first lane", { x: 80, y: 40 });
  const ref = await sendIt(page);
  await page.goto("/#/register");
  await page.getByLabel("Name").fill("Nimal Perera");
  await page.getByLabel("Email").fill("nimal@example.test");
  await page.getByLabel("Password", { exact: true }).fill("a long password");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Add them to my account" }).click();
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toBeVisible();
  await page.getByRole("link", { name: "My details" }).click();
  await page.getByLabel("Phone number").fill("12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a Sri Lankan number, like 077 123 4567.")).toBeVisible();
  await expect(page.getByLabel("Phone number")).toBeFocused();
  await page.getByLabel("Phone number").fill("+94 77 123 4567");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  // The same account on another phone.
  const other = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await signIn(other, "nimal", "a long password");
  await other.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(other.getByText("Guest first lane")).toBeVisible();
  await expect(other.getByAltText("Before")).toBeVisible();
  await other.goto("/#/account");
  await other.getByRole("button", { name: "Sign out" }).click();
  await other.goto("/#/account");
  await expect(other.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("the account asks about a finished job and takes the answer there, with nothing for developers on show", async ({ page }) => {
  await page.goto("/#/login");
  for (const text of ["example.test", "local-only", "Practice"]) await expect(page.locator("body")).not.toContainText(text);
  await signIn(page, "citizen");
  await expect(page.getByRole("heading", { name: "Waiting for you" })).toBeVisible();
  await expect(page.locator(".asking")).toContainText("CMB-903");
  await page.locator(".asking").getByRole("button", { name: "Yes, it is fixed" }).click();
  await page.getByRole("button", { name: "5", exact: true }).click();
  await expect(page.getByText("Thank you for your rating.")).toBeVisible();
  await page.goto("/#/account");
  await expect(page.getByRole("heading", { name: "Finished" })).toBeVisible();
  await expect(page.locator(".asking")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of ["/account", "/account/details", "/t/CMB-902"]) { await page.goto(`/#${path}`); await expect(page.locator("h1")).toBeVisible(); await fits(page); }
});

test("the pin finds the council, and a wrong pair is caught before sending", async ({ page }) => {
  await noTiles(page);
  await at(page, 9.664, 80.018);
  await page.goto("/#/report");
  await page.getByLabel("Search for a problem").fill("canal");
  await expect(page.getByRole("radio")).toHaveCount(1);
  await page.getByText("Blocked drain or canal").click();
  await next(page);
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator("#council")).toHaveValue("jaf");
  await expect(page.getByText("We chose the council from the pin.")).toBeVisible();
  await page.getByLabel("Street or landmark").fill("Somewhere");
  await page.locator("#district").selectOption("galle");
  await page.locator("#council").selectOption("gal");
  await next(page);
  await expect(page.getByText("too far from this council")).toBeVisible();
  await page.locator("#district").selectOption("jaffna");
  await page.locator("#council").selectOption({ label: "Rest of Jaffna District" });
  await next(page);
  await next(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/^JAFD-\d+$/)).toBeVisible();
});

test("a lost connection keeps the form, and sending again makes one complaint", async ({ page }) => {
  await fillReport(page, "Retry corner", { x: 120, y: 40 });
  let tries = 0;
  // The first try reaches the server, but the answer is lost.
  await page.route("**/rpc/create_report", async (r) => { if (tries++ === 0) { await r.fetch(); await r.abort(); } else await r.continue(); });
  await next(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("No connection");
  await expect(page.locator(".check")).toContainText("Retry corner");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/^CMB-\d+$/)).toBeVisible();
  expect(tries).toBe(2);
});

test("with no signal the report waits, says so, and sends itself when the signal is back", async ({ page, context }) => {
  await fillReport(page, "Tunnel corner", { x: 90, y: 60 }, "Fallen or dangerous tree");
  await next(page);
  await context.setOffline(true);
  await expect(page.locator(".offline")).toContainText("No connection");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("alert")).toContainText("it sends itself");
  await context.setOffline(false);
  await expect(page.getByText(/^CMB-\d+$/)).toBeVisible();
  await expect(page.locator(".offline")).toBeHidden();
});

test("a closed page keeps the photos, and sending again after a lost answer makes one report", async ({ page }) => {
  await fillReport(page, "Closed tab corner", { x: 60, y: 200 }, "Broken or blocked footpath");
  await next(page);
  await page.route("**/rpc/create_report", async (r) => { await r.fetch(); await r.abort(); });
  const sent = page.waitForRequest("**/rpc/create_report");
  await page.getByRole("button", { name: "Send report" }).click();
  const first = (await sent).postDataJSON();
  await expect(page.getByRole("alert")).toContainText("No connection");
  await page.unroute("**/rpc/create_report");
  await page.reload();
  await expect(page.getByAltText("Your photo 1")).toBeVisible();
  const again = page.waitForRequest("**/rpc/create_report");
  await page.getByRole("button", { name: "Send report" }).click();
  expect((await again).postDataJSON().p_token).toBe(first.p_token);
  await expect(page.getByText(/^CMB-\d+$/)).toBeVisible();
  // Nothing of it stays behind as an unfinished report.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("draft")))).toEqual([]);
});

test("the site opens with no connection, and a report can be started", async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: "allow" }), page = await context.newPage();
  await page.goto("/#/report");
  await expect(page.locator(".pick label").first()).toBeVisible();
  // Wait until the page's own files are kept.
  await page.waitForFunction(async () => { const c = await caches.open("civicconnect-1"), have = (await c.keys()).map((r) => r.url), used = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("/assets/")); return have.length > 1 && used.every((u) => have.includes(u)); });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".offline")).toContainText("No connection");
  await page.locator(".pick").getByText("Blocked drain or canal", { exact: true }).click();
  await next(page);
  // The map was never opened here, so it cannot load. The rest of the form still works.
  await expect(page.locator(".broken")).toContainText("This part did not load");
  await page.getByLabel("Street or landmark").fill("Temple Road");
  await context.close();
});

test("the menu can be skipped, and each page has its own name", async ({ page }) => {
  await page.goto("/#/results");
  await expect(page).toHaveTitle("Who fixes it, and how fast · CivicConnect");
  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); });
  await page.getByRole("button", { name: "Skip the menu" }).press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.goto("/#/privacy");
  await expect(page).toHaveTitle("Your privacy · CivicConnect");
});

test("missing details, a refused location and a file that is not a photo", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report");
  await next(page);
  await expect(page.getByText("Choose what is wrong.")).toBeVisible();
  await page.goto("/#/report/other");
  await next(page);
  for (const text of ["Put the pin on the map.", "Choose the council.", "Name the street or a landmark, in words."]) await expect(page.getByText(text)).toBeVisible();
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_ok, bad) => bad!({ code: 1 } as GeolocationPositionError); });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("We could not get your location. Tap the map instead.")).toBeVisible();
  // Abroad, the map stays where it is.
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 51.5, longitude: -0.1, accuracy: 10 } } as GeolocationPosition); });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("Your phone says you are outside Sri Lanka.")).toBeVisible();
  await expect(page.locator(".pin")).toHaveCount(0);
  await page.getByLabel("Street or landmark").fill("www.spam.example");
  await expect(page.getByText("Leave out web links.")).toBeVisible();
  // A report begun from a link is kept as well.
  await page.goto("/#/report");
  await expect(page.getByLabel("Street or landmark")).toHaveValue("www.spam.example");
  await page.getByRole("button", { name: "Start again" }).click();
  await fillReport(page, "Needs words", { x: 160, y: 40 }, "Something else");
  await page.locator("#photo").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") });
  await expect(page.getByRole("alert")).toContainText("photo");
  await next(page);
  await expect(page.getByText("Tell the team what is wrong, in at least 10 letters.")).toBeVisible();
  await page.getByLabel("What should the team know?").fill("A sign has fallen down");
  await sendIt(page);
});

test("an unfinished complaint is kept, and three photos arrive", async ({ page }) => {
  await fillReport(page, "Kept corner", { x: 200, y: 160 }, "Damaged park or playground");
  await page.reload();
  await expect(page.getByText("We kept the report you had not finished.")).toBeVisible();
  await expect(page.locator(".thumbs img")).toHaveCount(1);
  await page.getByRole("button", { name: "Remove this photo" }).click();
  for (let i = 1; i <= 3; i++) { await page.locator("#photo").setInputFiles(photo(i * 60)); await expect(page.locator(".thumbs img")).toHaveCount(i); }
  await expect(page.locator("#photo")).toHaveCount(0);
  await page.getByRole("button", { name: "Remove this photo" }).last().click();
  await page.locator("#photo").setInputFiles(photo(60));
  await expect(page.getByRole("alert")).toContainText("already added that photo");
  await page.locator("#photo").setInputFiles(photo(200));
  await expect(page.locator(".thumbs img")).toHaveCount(3);
  await page.getByRole("button", { name: "Remove this photo" }).last().click();
  await sendIt(page);
  await expect(page.getByText("Kept corner")).toBeVisible();
  await expect(page.getByAltText("Before 2")).toBeVisible();
  // One more can be added later.
  await page.locator("#extra").setInputFiles(PHOTO);
  await expect(page.getByAltText("Before 3")).toBeVisible();
  await expect(page.locator("#extra")).toHaveCount(0);
  await page.getByAltText("Before", { exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.goto("/#/report");
  await expect(page.getByText("We kept the report")).toHaveCount(0);
});

test("the public map: filter, choose one, join it, and nothing private is shown", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/map");
  await page.getByRole("button", { name: "Being handled" }).click();
  await page.getByLabel("District").selectOption("colombo");
  await page.getByLabel("Problem", { exact: true }).selectOption("street_light");
  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(page.getByText("Market Street")).toHaveCount(0);
  const seen = await page.locator(".issue").count();
  await page.locator(".issue").first().click();
  // The chosen report takes the place of the list. Going back returns to the same line of the list.
  await expect(page.locator(".issue")).toHaveCount(0);
  await expect(page.locator(".spot")).toContainText("Street light not working");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Show the list" }).click();
  expect(seen).toBeGreaterThan(0);
  await page.locator(".issue").first().click();
  await page.getByRole("button", { name: "I have this problem too" }).click();
  await expect(page.getByText("People reporting this").locator("..")).toContainText("2");
  await page.goto("/#/map/mannar");
  await expect(page.getByLabel("District")).toHaveValue("mannar");
});

test("the map joins crowded dots, lists what is in view, and finds what is near", async ({ page, context }) => {
  await noTiles(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 6.915, longitude: 79.86 });
  await page.goto("/#/map");
  const all = await page.locator(".found [role=status]").textContent();
  const circle = page.locator(".bunch").first();
  await expect(circle).toHaveText(/^\d+$/);
  await circle.click();
  await expect(page.locator(".found [role=status]")).toHaveText(/^\d+ of \d+ in view$/);
  await page.getByRole("button", { name: "Near me" }).click();
  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(page.locator(".issue").first()).toContainText("m away");
  // Pressing a dot on a phone shows the report under the map.
  await page.getByRole("button", { name: "Show the map" }).click();
  const dot = await page.waitForFunction(() => {
    for (const p of document.querySelectorAll("path.leaflet-interactive")) { const b = p.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (b.width && document.elementFromPoint(x, y) === p) return { x, y }; }
    return null;
  });
  const at = (await dot.jsonValue())!;
  await page.mouse.click(at.x, at.y);
  await expect(page.locator(".spot").getByRole("link", { name: "See progress" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".spot")).toHaveCount(0);
  // A filter starts again with everything in view.
  await page.getByLabel("District").selectOption("jaffna");
  await expect(page.locator(".found [role=status]")).toHaveText(/^\d+ reports$/);
  expect(await page.locator(".found [role=status]").textContent()).not.toBe(all);
  await context.setGeolocation({ latitude: 13.08, longitude: 80.27 });
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.getByText("Your phone says you are outside Sri Lanka.")).toBeVisible();
});

test("results follow the chosen district, and dark mode is remembered", async ({ page }) => {
  await page.goto("/#/results");
  await expect(page.getByRole("rowheader", { name: "Kandy", exact: true })).toBeVisible();
  await page.getByText("Show the numbers").click();
  await expect(page.getByRole("columnheader", { name: "Week from" })).toBeVisible();
  await expect(page.getByText(/^\d+ of \d+ fixed\.$/)).toBeVisible();
  await page.getByRole("button", { name: "Fastest" }).click();
  await expect(page.getByText("Councils with fewer than 5 reports come last.")).toBeVisible();
  await page.getByRole("button", { name: /^Show all \d+ councils$/ }).click();
  expect(await page.locator(".league tbody tr").count()).toBeGreaterThan(10);
  await page.getByRole("combobox", { name: "District" }).selectOption("galle");
  await expect(page.getByRole("rowheader", { name: "Kandy", exact: true })).toHaveCount(0);
  await expect(page.getByRole("rowheader", { name: "Galle", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "See them on the map" })).toHaveAttribute("href", "#/map/galle");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a neighbour joins the first complaint and never sees its words", async ({ page, browser }) => {
  await at(page, 6.905, 79.852);
  await fillReport(page, "Private words here");
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Use my location" }).click();
  await page.waitForTimeout(300);
  await next(page);
  const ref = await sendIt(page);
  const other = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await noTiles(other);
  await at(other, 6.9051, 79.852);
  await other.goto("/#/report/garbage_missed");
  await other.getByRole("button", { name: "Use my location" }).click();
  await other.getByRole("button", { name: "Yes, add me" }).click();
  await expect(other.getByText(ref, { exact: true })).toBeVisible();
  await expect(other.getByText("Private words here")).toHaveCount(0);
  await expect(other.getByText("People reporting this").locator("..")).toContainText("2");
});

test("poster links place the pin; a bad one still opens the form", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/7.29200,80.63500");
  await page.getByText("Flooded road").click();
  await next(page);
  await expect(page.locator(".pin")).toBeVisible();
  await expect(page.locator("#council")).toHaveValue("kan");
  for (const bad of ["51.5,0.1", "nonsense", "%E0%A4%A"]) {
    await page.evaluate(() => localStorage.removeItem("civicconnect.draft"));
    await page.goto(`/#/report/${bad}`);
    await page.getByText("Flooded road").click();
    await next(page);
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await expect(page.locator(".pin")).toHaveCount(0);
  }
});

test("the pin can be placed with the keyboard", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/animals");
  await page.locator(".leaflet-container").press("Enter");
  await expect(page.locator(".pin")).toBeVisible();
});

test("wrong links and unknown pages give plain answers", async ({ page }) => {
  await page.goto(`/#/t/${"A".repeat(43)}`);
  await expect(page.getByRole("alert")).toContainText("could not find");
  await page.goto("/#/nowhere");
  await expect(page.locator("main").getByRole("link", { name: "Report a problem", exact: true })).toBeVisible();
});

test("a pin in the sea is refused, and a pin in another district is pointed out", async ({ page }) => {
  await noTiles(page);
  await page.goto("/#/report/animals");
  await page.locator(".leaflet-container").click({ position: { x: 20, y: 300 } });
  await expect(page.locator(".pin")).toBeVisible();
  await next(page);
  await expect(page.getByText("That spot is not on land in Sri Lanka.")).toBeVisible();
  await at(page, 7.2906, 80.6337);
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator("#council")).toHaveValue("kan");
  await expect(page.getByText("That spot is not on land")).toHaveCount(0);
});

test("sign-in and password problems are explained", async ({ page }) => {
  await signIn(page, "citizen", "nope");
  await expect(page.getByRole("alert")).toContainText("not correct");
  await page.goto("/#/register");
  await page.getByRole("button", { name: "Create an account" }).click();
  for (const text of ["Enter your name in letters.", "Enter an email like name@example.lk.", "Use at least 10 characters."]) await expect(page.getByText(text)).toBeVisible();
  await page.getByLabel("Name").fill("Kamala");
  await page.getByLabel("Email").fill("citizen@example.test");
  await page.getByLabel("Password", { exact: true }).fill("citizen-citizen");
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByLabel("Password", { exact: true }).fill("a long password");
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
  await page.getByLabel("Password", { exact: true }).fill("the new password");
  expect(page.url()).not.toContain("access_token");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
  await signIn(page, "forgetful", "the new password");
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
});

for (const [name, lang] of [["English", "en"], ["සිංහල", "si"], ["தமிழ்", "ta"]] as const)
  test(`${lang} fits a small phone and stays chosen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await noTiles(page);
    await page.goto("/");
    await page.getByRole("button", { name }).click();
    for (const path of ["/", "/report", "/track", "/report/animals", "/map", "/results", "/track/CMB-902", "/login", "/register", "/privacy"]) {
      await page.goto(`/#${path}`);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("h1")).toBeVisible();
      await fits(page);
    }
  });
