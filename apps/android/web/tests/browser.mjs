import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ reducedMotion: "reduce" });
const base = process.env.BASE || "http://127.0.0.1:4173/";
const errors = [];
const apiRequests = [];
// Explicit demo routes must work against a live deployment without touching its API.
await page.route("https://4lk8jc64r2.execute-api.eu-north-1.amazonaws.com/**", async r => { apiRequests.push(r.request().url()); await r.abort(); });
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e);
});
page.setDefaultTimeout(10000);
try {
  for (const [width, height] of process.env.MOBILE
    ? [[360, 800]]
    : [
        [360, 800],
        [390, 844],
        [430, 932],
        [768, 1024],
        [1024, 768],
        [1366, 768],
        [1920, 1080],
        [1440, 900],
      ]) {
    await page.setViewportSize({ width, height });
    for (const name of [
      "",
      "demo",
      "demo/donor",
      "demo/kitchen",
      "demo/admin",
      "demo/volunteer",
      "demo/shelter",
      "demo/recovery",
    ]) {
      await page.goto(base + (name ? name + "/" : ""));
      await page.waitForTimeout(
        ["demo/admin", "demo/volunteer"].includes(name) ? 620 : 150,
      );
      await page.evaluate(() => document.fonts.ready);
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      console.log(name, width, w);
      if (w > width) errors.push(name + " overflow " + w);
      if (process.env.SHOTS)
        await page.screenshot({
          path: process.env.SHOTS + "/" + width + name + ".jpg",
          quality: 70,
          fullPage: !!name,
        });
    }
  }
  const click = async (name) => {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.waitForTimeout(300);
  };
  const role = async (r) => {
    await page.locator('nav a[href="/demo/' + r + '/"]').click();
    await page.waitForURL(base + "demo/" + r + "/");
  };
  const check = async (text) =>
    page.getByText(text, { exact: false }).first().waitFor();
  await page.goto(base);
  for (const [name, target] of [
    ["Donate Food", "donor"],
    ["Request Food", "shelter"],
    ["Launch Interactive Demo", "demo"],
  ]) {
    await page.getByRole("link", { name }).first().click();
    await page.waitForURL("**/" + target + "/");
    if (target !== "demo") {
      await page.getByRole("heading", {name:"Welcome back."}).waitFor();
      await page.goBack();
    }
  }
  await page.getByRole("button", { name: /kitchen/i }).click();
  await click("Estimate demand");
  await check("172 diners");
  await role("donor");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "bad.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    });
  await check("cannot be decoded");
  await click("Use demo QR");
  await click("Submit for review");
  await check("Awaiting authorized review");
  await role("admin");
  await click("Review batch #45");
  await page.getByLabel("Review reason").fill("Evidence reviewed");
  await click("Approve batch");
  await click("Propose route #45");
  await click("Show list");
  await click("Show map");
  await click("Fit trip");
  await check("7 min slack");
  await click("Reserve & assign V1");
  await role("volunteer");
  await click("Accept trip");
  await page.getByLabel("Trip reason").fill("Breakdown");
  await click("Cancel trip");
  await check("Pickup blocked");
  await role("admin");
  await click("Recheck route #45");
  await click("Reserve & assign V2");
  await role("volunteer");
  await page.getByLabel("Demo identity").selectOption("V2");
  await click("Accept trip");
  await click("Online");
  assert(
    await page.getByRole("button", { name: "Confirm pickup" }).isDisabled(),
  );
  await click("Offline");
  await click("Confirm pickup");
  await role("shelter");
  for (const id of ["B", "C"]) {
    await page.getByLabel("Demo identity").selectOption(id);
    await click("Accept match");
    await click("Confirm receipt");
    await check("Receipt P-");
  }
  await role("recovery");
  await click("Declare & schedule");
  await click("Record collection");
  await click("Confirm recovery receipt");
  await click("Confirm processing");
  await role("admin");
  assert.deepEqual(await page.locator(".stats strong").allTextContents(), [
    "45",
    "2",
    "8",
    "0",
  ]);
  assert.deepEqual(errors, []);
  assert.deepEqual(apiRequests, [], "Demo must never call the live API");
  console.log("Browser replay passed");
} finally {
  await browser.close();
}
