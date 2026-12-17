import { chromium } from "playwright-core";
const b = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block",
});
p.on("pageerror", console.error);
const c = await p.context().newCDPSession(p);
await c.send("Network.enable");
await c.send("Network.setCacheDisabled", { cacheDisabled: true });
await c.send("Network.emulateNetworkConditions", {
  offline: false,
  latency: 40,
  downloadThroughput: 1250000,
  uploadThroughput: 500000,
});
await c.send("Emulation.setCPUThrottlingRate", { rate: 2 });
await p.addInitScript(() => {
  window.data = { cls: 0, long: [] };
  for (const type of ["largest-contentful-paint", "layout-shift", "longtask"])
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        if (type === "layout-shift" && !e.hadRecentInput) data.cls += e.value;
        else if (type === "longtask") data.long.push(Math.round(e.duration));
        else if (type === "largest-contentful-paint") data.lcp = e.startTime;
    }).observe({ type, buffered: true });
});
await p.goto("http://127.0.0.1:4173/");
await p.waitForTimeout(5500);
console.log(
  await p.evaluate(() => ({
    ...data,
    js: performance
      .getEntriesByType("resource")
      .filter((x) => x.name.includes(".js"))
      .reduce((a, r) => a + r.encodedBodySize, 0),
    fonts: performance
      .getEntriesByType("resource")
      .filter((x) => x.name.includes("woff")).length,
  })),
);
await p.evaluate(() => {
  window.timings = [];
  new PerformanceObserver((l) => {
    for (const e of l.getEntries())
      if (e.interactionId) timings.push(e.duration);
  }).observe({ type: "event", durationThreshold: 16 });
});
await p.getByRole("button", { name: "Next chapter" }).click();
await p.waitForTimeout(1600);
await p.getByRole("button", { name: /Change weather/ }).click();
await p.waitForTimeout(900);
console.log("Event duration samples (ms)", await p.evaluate(() => timings));
await b.close();
