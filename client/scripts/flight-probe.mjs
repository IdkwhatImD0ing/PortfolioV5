// Usage from client: node scripts/flight-probe.mjs [local port] [high|mid|low|auto]
// Run against next start. Requires Chrome and playwright-core, as in render-probe.mjs.
// No screenshots or debug overlay during the timed section. Measures rAF cadence
// as seen by the page, including browser scheduling and the pauses at the ends.
import { createRequire } from "node:module";
import { strict as assert } from "node:assert";

const [port = "3150", tier = "high"] = process.argv.slice(2);
assert(/^[0-9]+$/.test(port) && ["high", "mid", "low", "auto"].includes(tier));
const base = "http://127.0.0.1:" + port;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])],
});

function stats(ticks) {
  const ms = ticks.map(t => t[1]).sort((a, b) => a - b);
  const at = q => Number(ms[Math.min(ms.length - 1, Math.floor(q * ms.length))].toFixed(1));
  return {
    samples: ms.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1),
    over50: ms.filter(t => t > 50).length, over100: ms.filter(t => t > 100).length,
  };
}

try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, serviceWorkers: "block" });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || /^\/(api|_vercel)\//.test(url.pathname)) return route.abort();
    return route.continue();
  });
  await context.addInitScript(() => {
    localStorage.setItem("sect.music.muted", "1");
    window.intervals = [];
    let last;
    function sample(t) {
      if (last) window.intervals.push([t, t - last, scrollY]);
      last = t;
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + (tier === "auto" ? "/" : "/?tier=" + tier), { waitUntil: "domcontentloaded" });
  const enter = page.locator("button[data-sect-enter]");
  await enter.waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  await enter.click();
  await page.waitForTimeout(12000);
  const stamp = () => page.evaluate(() => performance.now());
  const start = await stamp();
  let turn;
  const wheelEnd = [];
  for (const direction of [1, -1]) {
    for (let i = 0; i < 80; ++i) {
      await page.mouse.wheel(0, direction * 380);
      await page.waitForTimeout(120);
    }
    wheelEnd.push(await stamp());
    await page.waitForTimeout(10000);
    if (direction > 0) turn = await stamp();
  }
  const { ticks, maxY, top, muted } = await page.evaluate(start => ({
    ticks: window.intervals.filter(t => t[0] > start),
    maxY: document.documentElement.scrollHeight - innerHeight,
    top: scrollY,
    muted: localStorage.getItem("sect.music.muted"),
  }), start);
  assert.equal(muted, "1");
  assert.deepEqual(errors, []);
  assert(maxY > 0 && Math.max(...ticks.map(t => t[2])) >= maxY - 2 && top < 2, "Flight did not complete in both directions");
  console.log("Chrome", browser.version(), tier, "1600 × 900, frame intervals in ms");
  console.table({
    combined: stats(ticks),
    ascentWheel: stats(ticks.filter(t => t[0] < wheelEnd[0])),
    returnWheel: stats(ticks.filter(t => t[0] >= turn && t[0] < wheelEnd[1])),
  });
  console.table(ticks.filter(t => t[1] > 50).map(([t, gap, scrollY]) => ({
    elapsed: Math.round(t - start), gap: Math.round(gap), scrollY,
  })));
} finally {
  await browser.close();
}
