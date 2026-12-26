import { expect, test } from "@playwright/test";
import { fillReport, PHOTO, signIn } from "./helpers.ts";

test("a job goes from phone to confirmed fix, with one reopening", async ({ page, browser }) => {
  await fillReport(page, "Journey Lane");
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^WEL-\d+$/).textContent())!;

  const open = async (email: string) => {
    const p = await (await browser.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
    await signIn(p, email);
    return p;
  };
  const [officer, field, otherTeam] = await Promise.all([open("officer@example.test"), open("field.a@example.test"), open("field.b@example.test")]);
  const assign = async () => {
    await officer.goto("/#/staff");
    await officer.getByRole("link", { name: new RegExp(ref) }).click();
    await officer.getByLabel("Give this job to").selectOption({ label: "Team A" });
    await officer.getByRole("button", { name: "Assign" }).click();
    await expect(officer.getByText("Assigned", { exact: true }).first()).toBeVisible();
  };
  const fix = async () => {
    await field.goto("/#/staff");
    await field.getByRole("button", { name: "Refresh" }).click();
    await field.getByRole("link", { name: new RegExp(ref) }).click();
    await field.getByRole("button", { name: "Start work" }).click();
    await field.locator("#after").setInputFiles(PHOTO);
    await field.getByRole("button", { name: "Submit as fixed" }).click();
    await expect(field.getByText("Waiting for the resident").first()).toBeVisible();
  };
  await assign();
  await fix();
  await otherTeam.getByRole("button", { name: "Refresh" }).click();
  await expect(otherTeam.getByText(ref)).toHaveCount(0);

  await page.reload();
  await expect(page.getByAltText("After")).toBeVisible();
  await page.getByRole("button", { name: "No, still a problem" }).click();
  await expect(page.getByText("Reopened", { exact: true })).toBeVisible();
  await assign();
  await fix();
  await page.reload();
  await page.getByRole("button", { name: "Yes, it is fixed" }).click();
  await expect(page.getByText("Fixed and confirmed")).toBeVisible();
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.getByText("Thank you for your rating.")).toBeVisible();
});

test("a job changed by someone else shows the latest version", async ({ page, browser }) => {
  await fillReport(page, "Busy Corner");
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^WEL-\d+$/).textContent())!;
  const context = await browser.newContext();
  const one = await context.newPage();
  await signIn(one, "officer@example.test");
  await one.getByRole("link", { name: new RegExp(ref) }).click();
  await expect(one.getByLabel("Give this job to")).toBeVisible();
  const two = await context.newPage();
  await two.goto(one.url());
  await two.getByLabel("Why is it not accepted?").selectOption("not_found");
  await two.getByRole("button", { name: "Do not accept" }).click();
  await expect(two.locator(".tag.rejected")).toBeVisible();
  await one.getByRole("button", { name: "Assign" }).click();
  await expect(one.getByRole("alert")).toContainText("Someone else updated this job");
  await expect(one.locator(".tag.rejected")).toBeVisible();
});

test("wrong password, people who are not staff, and signing out", async ({ page }) => {
  await page.goto("/#/staff");
  await page.getByLabel("Email").fill("officer@example.test");
  await page.getByLabel("Password").fill("nope");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("not correct");
  await page.getByLabel("Email").fill("stranger@example.test");
  await page.getByLabel("Password").fill("local-only");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("not on the staff list");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "officer@example.test");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Password")).toBeVisible();
});
