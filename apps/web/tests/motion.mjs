import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({
  viewport: { width: 1366, height: 768 },
  serviceWorkers: "block",
});
const errors = [];
p.on("pageerror", (e) => errors.push(e));
try {
  await p.goto("http://127.0.0.1:4173/");
  await p.waitForSelector(".renderer canvas");
  await p.waitForTimeout(2200);
  await p.mouse.move(1100, 370);
  for (let i = 0; i <= 8; i++) {
    await p.evaluate((n) => scrollTo(0, n * innerHeight), i);
    await p.waitForTimeout(1550);
    if (i === 1) {
      await p.getByRole("button", { name: /Change weather/ }).click();
      await p.getByText(/162 estimated/).waitFor();
    }
    console.log(
      i,
      await p.locator(".storyText small").innerText(),
      await p.locator(".renderer").evaluate((el) => el.style.opacity),
    );
    if (process.env.SHOTS)
      await p.screenshot({ path: process.env.SHOTS + "/motion" + i + ".jpg" });
  }
  await p.getByRole("button", { name: "Check surplus", exact: true }).click();
  await p.getByText(/Missing temperature/).waitFor();
  await p.getByRole("button", { name: "Find shelters", exact: true }).click();
  await p.getByText(/The dispatcher reserves/).waitFor();
  await p.getByRole("button", { name: "Plan portions", exact: true }).click();
  await p.getByText(/28 fewer portions/).waitFor();
  await p.getByRole("button", { name: "WAPE" }).click();
  await p.getByText(/5.08/).waitFor();
  await p.getByRole("button", { name: "\+18" }).click();
  await p.getByText(/1118/).waitFor();
  await p.getByRole("button", { name: "Volunteers", exact: true }).click();
  assert.deepEqual(errors, []);
  console.log("Motion pass");
} finally {
  await b.close();
}
