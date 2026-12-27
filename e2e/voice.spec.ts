import { expect, test } from "@playwright/test";
import { fillReport, fits, next, signIn } from "./helpers.ts";

// The browser plays a beep into a pretend microphone.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

test("someone says it instead of typing, and only the officer hears it", async ({ page, browser }) => {
  const blocked: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy|Permissions policy/i.test(m.text())) blocked.push(m.text()); });
  await fillReport(page, "Voice Lane", { x: 230, y: 210 }, "Something else");
  await page.getByRole("button", { name: "Record a message" }).click();
  await expect(page.getByText(/seconds left/)).toBeVisible();
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator("audio")).toBeVisible();
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(0);
  await fits(page);
  // No typing needed for "Something else" now.
  await next(page);
  await expect(page.getByText("A voice message was added")).toBeVisible();
  await page.getByRole("button", { name: "Send report" }).click();
  const ref = (await page.getByText(/^CMB-\d+$/).textContent())!;
  await expect(page.getByText("The citizen explained this in a voice message.")).toBeVisible();
  await expect(page.locator("audio")).toBeVisible();
  expect(blocked).toEqual([]);

  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } }), officer = await desk.newPage();
  await signIn(officer, "officer");
  await expect(officer.getByRole("heading", { level: 1 })).toContainText("Good");
  await officer.goto("/#/staff/list");
  await officer.getByRole("link", { name: new RegExp(ref) }).click();
  await officer.getByRole("button", { name: "Listen" }).click();
  await expect(officer.locator("audio")).toBeVisible();
  officer.on("dialog", (d) => d.accept());
  await officer.getByRole("button", { name: "Delete it, if it is unsuitable" }).click();
  await expect(officer.getByText("The citizen left a voice message")).toHaveCount(0);
  await expect(officer.locator(".time")).toContainText("Voice message removed");
  await desk.close();
  await page.reload();
  await expect(page.getByText("The voice message was removed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Record a message" })).toBeVisible();
});

test("a blocked microphone and a lost message are explained", async ({ page }) => {
  await fillReport(page, "Quiet Lane", { x: 200, y: 230 }, "Overgrown or neglected land");
  await page.evaluate(() => { const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); let no = true; navigator.mediaDevices.getUserMedia = (x) => (no ? ((no = false), Promise.reject(new DOMException("", "NotAllowedError"))) : real(x)); });
  await page.getByRole("button", { name: "Record a message" }).click();
  await expect(page.getByText(/The microphone is blocked/)).toBeVisible();
  await page.getByRole("button", { name: "Record a message" }).click();
  await expect(page.getByText(/seconds left/)).toBeVisible();
  await page.waitForTimeout(1600);
  await page.getByRole("button", { name: "Stop" }).click();
  await page.route("**/rpc/add_voice", (r) => r.abort());
  await next(page);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/the voice message did not arrive/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Record a message" })).toBeVisible();
});
