import { readFileSync } from "node:fs";
import { expect, test, type Browser } from "@playwright/test";
import { totp } from "../dev/totp.ts";
import { fillReport, fits, next, noTiles, PHOTO, sendIt, signIn } from "./helpers.ts";

const wide = async (browser: Browser, who: string) => {
  const p = await (await browser.newContext({ viewport: { width: 1200, height: 850 }, locale: "en-GB" })).newPage();
  await signIn(p, who);
  await expect(p.getByRole("navigation", { name: "Staff" })).toBeVisible();
  return p;
};

test("a complaint goes from citizen to officer to field worker and back, with one reopening", async ({ page, browser }) => {
  await signIn(page, "neighbour");
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
  await fillReport(page, "Journey Lane", { x: 40, y: 200 });
  const ref = await sendIt(page);
  const [officer, field, roads] = await Promise.all([wide(browser, "officer"), wide(browser, "field.waste"), wide(browser, "field.roads")]);
  const openIt = async (p: typeof officer, tab: string) => {
    await p.goto("/#/staff/list");
    await p.getByRole("button", { name: new RegExp(`^${tab}`) }).click();
    await p.getByLabel("Search").fill(ref);
    await p.getByRole("link", { name: new RegExp(ref) }).click();
  };
  const assign = async (tab: string) => {
    await openIt(officer, tab);
    await officer.getByLabel("Field worker").selectOption({ label: "Kamal Silva" });
    await officer.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(officer.locator(".tag.assigned")).toBeVisible();
  };
  const fix = async () => {
    await openIt(field, "In progress");
    await field.getByRole("button", { name: "Start work" }).click();
    await field.locator("#after").setInputFiles(PHOTO);
    await field.getByRole("button", { name: "Submit as fixed" }).click();
    await expect(field.locator(".tag.fix_submitted")).toBeVisible();
    await field.goto("/#/staff");
  };
  await openIt(officer, "New");
  await expect(officer.getByText("Ravi Kumar")).toBeVisible();
  await officer.getByRole("group", { name: "Priority" }).getByRole("button", { name: "Urgent" }).click();
  await expect(officer.locator(".tag.urgent")).toBeVisible();
  await officer.getByLabel("The citizen will read this").fill("Is it the green bin?");
  await officer.getByRole("button", { name: "Send reply" }).click();
  await expect(officer.locator(".chat")).toContainText("green bin");
  await officer.getByRole("button", { name: "Internal note" }).click();
  await officer.getByLabel("Note for staff only").fill("Bring the big truck");
  await officer.getByRole("button", { name: "Save note" }).click();
  await expect(officer.locator(".chat .internal")).toBeVisible();

  await page.goto("/#/account");
  await expect(page.getByRole("link", { name: new RegExp(ref) })).toContainText("New reply");
  await page.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(page.getByText("Priority changed")).toBeVisible();
  await expect(page.getByText("Bring the big truck")).toHaveCount(0);
  await page.getByLabel("Write a message").fill("Yes, the green one");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator(".chat .mine")).toContainText("green one");
  await officer.goto("/#/staff/list");
  await expect(officer.getByRole("row", { name: new RegExp(ref) })).toContainText("New message");

  await assign("New");
  await fix();
  await roads.getByRole("button", { name: "Refresh" }).click();
  await expect(roads.getByText(ref)).toHaveCount(0);
  await page.reload();
  await expect(page.getByAltText("After")).toBeVisible();
  await page.getByRole("button", { name: "No, still a problem" }).click();
  await expect(page.locator(".tag.reopened")).toBeVisible();
  await assign("In progress");
  await fix();
  await page.reload();
  await page.getByRole("button", { name: "Yes, it is fixed" }).click();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.getByText("Thank you for your rating.")).toBeVisible();
});

test("an officer moves a complaint to the right council, and the administrator still finds it", async ({ page, browser }) => {
  await fillReport(page, "Wrong council road", { x: 80, y: 200 });
  const ref = await sendIt(page);
  const [officer, admin] = await Promise.all([wide(browser, "officer"), wide(browser, "admin")]);
  await officer.goto("/#/staff/list");
  await officer.getByRole("link", { name: new RegExp(ref) }).click();
  await officer.getByText("Wrong council?").click();
  await officer.getByLabel("Move it to").selectOption({ label: "Dehiwala-Mount Lavinia" });
  await officer.getByRole("button", { name: "Move the complaint" }).click();
  await expect(officer.getByRole("heading", { name: "Complaints" })).toBeVisible();
  await expect(officer.getByText(ref)).toHaveCount(0);
  await admin.goto("/#/staff/list");
  await admin.getByLabel("Council").selectOption({ label: "Dehiwala-Mount Lavinia" });
  await expect(admin.getByRole("row", { name: new RegExp(ref) })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Moved to another council")).toBeVisible();
});

test("a complaint changed by someone else shows the latest version", async ({ page, browser }) => {
  await fillReport(page, "Busy Corner", { x: 120, y: 200 });
  const ref = await sendIt(page), one = await wide(browser, "officer");
  await one.goto("/#/staff/list");
  await one.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(one.getByRole("button", { name: "Assign", exact: true })).toBeVisible();
  const two = await one.context().newPage();
  await two.goto(one.url());
  await two.getByText("Do not accept").click();
  await two.getByLabel("Why is it not accepted?").selectOption("duplicate");
  await two.getByRole("button", { name: "Close as not accepted" }).click();
  await expect(two.locator(".tag.rejected")).toBeVisible();
  await one.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(one.getByRole("alert")).toContainText("Someone else updated this complaint");
  await expect(one.locator(".tag.rejected")).toBeVisible();
});

test("each role sees its own pages", async ({ page, browser }) => {
  const links = async (who: string) => (await wide(browser, who)).getByRole("navigation", { name: "Staff" }).getByRole("link").allTextContents();
  expect(await links("field.waste")).toEqual(["My jobs"]);
  expect(await links("officer")).toEqual(["Dashboard", "Complaints", "Take a call", "Messages"]);
  expect(await links("manager")).toEqual(["Dashboard", "Complaints", "Take a call", "Messages", "Staff", "Notices"]);
  expect(await links("admin")).toEqual(["Dashboard", "Complaints", "Take a call", "Messages", "Staff", "Notices", "Settings"]);
  await signIn(page, "citizen");
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
  await page.goto("/#/staff");
  await expect(page.getByRole("alert")).toContainText("not on the staff list");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/#\/$/); // Signing out ends on the front page.
  await page.goto("/#/staff");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("two-step sign-in is set up once, then asks for a code", async ({ page }) => {
  await signIn(page, "kandy");
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
  const picture = page.getByAltText("Code to scan with an authenticator app");
  expect(await picture.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(0);
  // Leaving halfway must not lock the person out.
  await page.reload();
  const secret = (await page.locator("code").textContent())!;
  await page.getByLabel("Six-digit code").fill(String((Number(totp(secret)) + 1) % 1_000_000).padStart(6, "0"));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toContainText("not correct");
  await page.getByLabel("Six-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /^Good / })).toBeVisible();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "kandy");
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
  await page.goto("/#/staff/list");
  await page.getByLabel("Six-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Complaints" })).toBeVisible();
});

test("a manager gives someone a role, and takes it away", async ({ page, browser, request }) => {
  const manager = await wide(browser, "manager");
  await manager.goto("/#/staff/people");
  const save = async () => {
    await manager.getByLabel("Email").fill("kamala@example.test");
    await manager.getByLabel("Name", { exact: true }).fill("Kamala");
    await manager.getByLabel("Role").selectOption("officer");
    await manager.getByLabel("Department").selectOption("health");
    await manager.getByRole("button", { name: "Save person" }).click();
  };
  await save();
  await expect(manager.getByRole("alert")).toContainText("create one on the public site first");
  await request.post("/auth/v1/signup", { data: { email: "kamala@example.test", password: "a long password", data: { name: "Kamala" } } });
  await save();
  await expect(manager.getByText("Kamala is saved.")).toBeVisible();
  // New staff must set up two-step sign-in before they see anything.
  await signIn(page, "kamala", "a long password");
  await expect(page.getByRole("heading", { name: "Protect your account" })).toBeVisible();
  await manager.getByRole("row", { name: /Kamala/ }).getByRole("button", { name: "Turn off" }).click();
  await expect(manager.getByText("Kamala can no longer sign in")).toBeVisible();
  await manager.setViewportSize({ width: 320, height: 700 });
  await fits(manager);
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("not on the staff list");
});

test("the administrator adds a council that citizens can choose", async ({ page, browser }) => {
  const admin = await wide(browser, "admin");
  await admin.goto("/#/staff/settings");
  await admin.getByLabel("Name", { exact: true }).fill("Kesbewa");
  await admin.getByLabel("Type").selectOption("urban");
  await admin.getByLabel("District").selectOption("colombo");
  await admin.getByLabel("Reference letters, 3 or 4").fill("ksb");
  await admin.getByLabel("Centre: latitude, longitude").fill("6.795, 79.940");
  await admin.getByRole("button", { name: "Add council" }).click();
  await expect(admin.getByText("Kesbewa is added.")).toBeVisible();
  await admin.getByLabel("Days to fix: Broken or blocked footpath").fill("0");
  const row = admin.getByRole("row", { name: /Broken or blocked footpath/ });
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Use 1 to 60 days");
  await noTiles(page);
  await page.goto("/#/report/animals");
  await page.locator("#district").selectOption("colombo");
  await page.locator("#council").selectOption({ label: "Kesbewa" });
});

test("the dashboard shows late work, and the spreadsheet has no private words", async ({ browser }) => {
  const manager = await wide(browser, "manager");
  const late = manager.locator(".attention li", { hasText: "CMB-900" });
  await expect(late).toContainText("No vehicle");
  await expect(late).toContainText("With the council manager");
  const share = decodeURIComponent((await manager.getByRole("link", { name: "Share the late list on WhatsApp" }).getAttribute("href"))!);
  expect(share).toContain("CMB-900");
  expect(share).not.toContain("behind the market");
  await manager.getByRole("button", { name: "Numbers" }).click();
  await expect(manager.locator(".trend")).toBeVisible();
  const wait = manager.waitForEvent("download");
  await manager.getByRole("button", { name: "Download spreadsheet" }).click();
  const text = readFileSync(await (await wait).path(), "utf8");
  expect(text).toContain("ref,council,department,category,priority,status");
  expect(text).toContain('"CMB-900"');
  expect(text).not.toContain("behind the market");
  expect(text).not.toContain("KAN-900");
  await manager.getByRole("button", { name: "Today" }).click();
  await late.getByRole("link").click();
  await expect(manager.getByText("Passed to the council manager.")).toBeVisible();
});

test("an officer takes a call and passes on the private link", async ({ browser }) => {
  const officer = await wide(browser, "officer");
  await noTiles(officer);
  await officer.getByRole("link", { name: "Take a call" }).click();
  await officer.getByText("Stray or dead animals").click();
  await next(officer);
  await officer.locator(".leaflet-container").click({ position: { x: 60, y: 60 } });
  await officer.getByLabel("Street or landmark").fill("Phone caller lane");
  await next(officer);
  await next(officer);
  await officer.getByRole("button", { name: "Send report" }).click();
  const link = await officer.getByLabel("Private link").inputValue();
  const caller = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await caller.goto(link);
  await expect(caller.getByText("Phone caller lane")).toBeVisible();
  await expect(caller.getByText("Taken by council staff")).toBeVisible();
});

test("an officer deletes an unsuitable photo", async ({ page, browser }) => {
  await fillReport(page, "Photo lane", { x: 160, y: 200 });
  const ref = await sendIt(page), officer = await wide(browser, "officer");
  await officer.goto("/#/staff/list");
  await officer.getByRole("link", { name: new RegExp(ref) }).click();
  await officer.getByText("Remove a photo").click();
  await officer.getByLabel("Which photo?").selectOption({ index: 1 });
  await officer.getByLabel("Why?").selectOption("person");
  officer.once("dialog", (d) => d.accept());
  await officer.getByRole("button", { name: "Delete the photo" }).click();
  await expect(officer.getByText("Photo removed")).toBeVisible();
  await page.reload();
  await expect(page.getByText("A photo was removed")).toBeVisible();
  await expect(page.getByAltText("Before")).toHaveCount(0);
});

test("staff pages fit a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await signIn(page, "admin");
  for (const [path, ready] of [["", ".todo"], ["/list", ".queue"], ["/notices", ".news li"], ["/people", ".queue tbody tr"], ["/settings", ".rules tbody tr"], ["/new", ".pick label"], ["/notes", ".notes li"]]) {
    await page.goto(`/#/staff${path}`);
    await expect(page.locator(ready!).first()).toBeVisible();
    await fits(page);
  }
  await page.goto("/#/staff/list");
  await page.getByRole("link", { name: /CMB-901/ }).click();
  await expect(page.getByText("Accept and assign")).toBeVisible();
  await fits(page);
});

test("alerts reach the officer and the citizen", async ({ page, browser }) => {
  await signIn(page, "citizen");
  await expect(page.getByRole("heading", { name: "My reports" })).toBeVisible();
  await fillReport(page, "Alert lane", { x: 220, y: 60 }, "Dirty or broken public toilet");
  const ref = await sendIt(page), officer = await wide(browser, "officer");
  await officer.getByRole("button", { name: /Alerts$/ }).click();
  await officer.locator(".alerts").getByRole("link", { name: new RegExp(ref) }).first().click();
  await officer.getByLabel("Use a ready reply").selectOption({ index: 1 });
  await officer.getByRole("button", { name: "Send reply" }).click();
  await expect(officer.locator(".chat")).toContainText("Thank you for telling us");
  await page.goto("/#/account");
  await page.getByRole("button", { name: /^\d+, Alerts$/ }).click();
  await page.locator(".alerts").getByRole("link", { name: new RegExp(`New reply.*${ref}`) }).click();
  await expect(page.locator(".chat")).toContainText("Thank you for telling us");
  // Other journeys use this account at the same time, so only this alert is looked at.
  await page.getByRole("button", { name: /Alerts$/ }).click();
  await expect(page.locator(".alerts").getByRole("link", { name: new RegExp(`New reply.*${ref}`) })).not.toHaveClass(/new/);
});

test("many complaints at once: choose, set priority, assign, then find them on the board", async ({ page, browser }) => {
  const refs = [];
  for (const [i, spot] of [{ x: 60, y: 240 }, { x: 240, y: 240 }].entries()) { await fillReport(page, `Bulk avenue ${i}`, spot, "Unauthorised building work"); refs.push(await sendIt(page)); }
  const officer = await wide(browser, "officer");
  await officer.goto("/#/staff/list");
  await officer.getByLabel("Search").fill("bulk avenue");
  await expect(officer.getByRole("row")).toHaveCount(3);
  await officer.getByLabel("Choose all").check();
  await officer.getByLabel("Set priority").selectOption("low");
  await expect(officer.getByText("2 complaints set to low.")).toBeVisible();
  await officer.getByLabel("Choose all").check();
  await officer.getByLabel("Assign to department").selectOption("planning");
  await expect(officer.getByText("2 complaints assigned.")).toBeVisible();
  await officer.getByRole("button", { name: "Board" }).click();
  const assigned = officer.getByRole("region", { name: "Assigned" });
  for (const r of refs) await expect(assigned.getByRole("link", { name: new RegExp(r) })).toBeVisible();
  await officer.getByRole("button", { name: "Map", exact: true }).click();
  await expect(officer.locator(".leaflet-container")).toBeVisible();
  // Coming back from a complaint keeps the list as it was.
  await officer.getByRole("button", { name: "Board" }).click();
  await assigned.getByRole("link", { name: new RegExp(refs[0]!) }).click();
  await officer.getByRole("link", { name: "All complaints" }).click();
  await expect(assigned.getByRole("link")).toHaveCount(2);
});

test("Ctrl+K finds a complaint", async ({ browser }) => {
  const officer = await wide(browser, "officer");
  await officer.keyboard.press("Control+k");
  await officer.getByRole("combobox", { name: "Find a complaint or page" }).fill("CMB-902");
  await expect(officer.getByRole("option", { name: /CMB-902/ })).toBeVisible();
  await officer.keyboard.press("Enter");
  await expect(officer.getByRole("heading", { name: "Street light not working" })).toBeVisible();
  await expect(officer.getByRole("dialog")).toHaveCount(0);
});

test("a manager's notice appears on the front page until it is deleted", async ({ page, browser }) => {
  const manager = await wide(browser, "manager");
  await manager.goto("/#/staff/notices");
  await manager.getByLabel("Title").fill("Water cut on Hill Street");
  await manager.getByLabel("Message").fill("From 9 am to noon.");
  await manager.getByRole("button", { name: "Publish notice" }).click();
  await expect(manager.getByText("The notice is on the public site.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Water cut on Hill Street" })).toBeVisible();
  manager.once("dialog", (d) => d.accept());
  await manager.getByRole("button", { name: "Delete: Water cut on Hill Street" }).click();
  await expect(manager.getByText("Notice deleted.")).toBeVisible();
});
