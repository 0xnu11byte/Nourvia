import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(
    (process.env.BASE || "http://127.0.0.1:4173/") + "demo/admin/",
  );
  const fleet = page.locator(".nvFleet button");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Pause").waitFor();
  const pos = () => fleet.first().evaluate((b) => b.style.transform);
  const before = await pos();
  await page.waitForTimeout(750);
  assert.notEqual(await pos(), before);
  assert.equal(await fleet.count(), 3);
  const box = page.locator(".mapBox");
  await button("Shanghai · City demo").click();
  await button("Pause").waitFor();
  await page.waitForTimeout(1200);
  if (process.env.CAPTURE) await box.screenshot({ path: "/tmp/gw.png" });
  await button("People’s Park").click();
  await button("Fit route").click();
  await button("Follow").click();
  await button("Following").waitFor();
  await button("All routes").click();
  await button("Follow").waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(700);
  if (process.env.CAPTURE) await box.screenshot({ path: "/tmp/gwm.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await button("River District").click();
  await button("Pause").waitFor();
  await page.setViewportSize({ width: 1440, height: 960 });
  if (process.env.CAPTURE) await box.screenshot({ path: "/tmp/box.png" });
  await button("Pause").click();
  const paused = await pos();
  await page.waitForTimeout(350);
  assert.equal(await pos(), paused);
  await button("1×").click();
  await button("2×").waitFor();
  await button("Track Route replay").click();
  await button("Following").waitFor();
  await button("Fit trip").click();
  await button("Follow").waitFor();
  await button("Show list").click();
  assert.equal(await fleet.count(), 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 812 });
  await button("Show map").click();
  await button("Play").waitFor();
  await page.waitForTimeout(450);
  if (process.env.CAPTURE) await box.screenshot({ path: "/tmp/mobile.png" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByLabel("Map zone").selectOption({ label: "West" });
  await page.locator(".nvFleet button").nth(1).waitFor({ state: "detached" });
  await button("Track West Park").waitFor();
  assert.deepEqual(errors, []);
  console.log("Fleet checks passed");
} finally {
  await browser.close();
}
