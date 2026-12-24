// How much memory a phone's visit takes, second by second: a phone-sized window on Low, Enter, then a scroll to the end.
// Safari on an iPhone ends a page that takes too much and says "A problem repeatedly occurred".
//
//   PLAYWRIGHT_CORE=<folder> node scripts/phone-memory.mjs --base http://127.0.0.1:3162 --label before
//
//   --query Q     extra query, e.g. "scene=old"
//   --seconds N   how long the scroll takes (default 24)
//   --out DIR     where the JSON goes (default out/measure)
//
// Counted: `page` is the page's own process as Windows sees it, `held` what the page's scripts hold outside of it that this
// computer would hide (pictures unpacked and not yet on the card, decoded packs waiting for it, decoded music), `card`
// what the renderer has made on the graphics card (src/stage/gpu/memory.ts). The site is muted; nothing leaves this machine.
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";

const run = promisify(execFile);
const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const base = arg("base", "http://127.0.0.1:3000");
const label = arg("label", "phone");
const seconds = Number(arg("seconds", "24"));
const out = arg("out", "out/measure");
const query = ["debug=1", arg("query", "")].filter(Boolean).join("&");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE ?? "playwright-core");

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--enable-precise-memory-info"] });
try {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await context.route("**/*", (r) => {
    const u = new URL(r.request().url());
    return u.origin === new URL(base).origin || ["blob:", "data:"].includes(u.protocol) || u.port === "8765" ? r.continue() : r.abort();
  });
  await context.addInitScript(() => {
    localStorage.setItem("sect.music.muted", "1");
    const held = (window.__held = { pictures: 0, packs: 0, music: 0, most: { pictures: 0, packs: 0 }, workers: 0 });
    const size = new WeakMap();
    const close = ImageBitmap.prototype.close;
    ImageBitmap.prototype.close = function () {
      held.pictures -= size.get(this) ?? 0;
      size.delete(this);
      return close.call(this);
    };
    const add = (e) => {
      const { bitmap, pack } = e.data ?? {};
      if (bitmap) {
        const n = bitmap.width * bitmap.height * 4;
        size.set(bitmap, n);
        held.pictures += n;
        held.most.pictures = Math.max(held.most.pictures, held.pictures);
      }
      if (pack) {
        let n = 0;
        for (const part of Object.values(pack)) n += part.byteLength;
        held.packs += n;
        held.most.packs = Math.max(held.most.packs, held.packs);
        gone.register(pack, n);
      }
    };
    const gone = new FinalizationRegistry((n) => (held.packs -= n));
    const W = window.Worker;
    window.Worker = class extends W {
      constructor(...a) {
        super(...a);
        held.workers++;
        this.addEventListener("message", add);
      }
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (...a) {
      return decode.apply(this, a).then((b) => {
        const n = b.length * b.numberOfChannels * 4;
        held.music += n;
        song.register(b, n);
        return b;
      });
    };
    const song = new FinalizationRegistry((n) => (held.music -= n));
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  const cdp = await browser.newBrowserCDPSession();
  const samples = [];
  let stage = "loading";
  let stop = false;
  const from = Date.now();
  const watch = (async () => {
    while (!stop) {
      const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
      const ids = processInfo.filter((p) => p.type === "renderer" || p.type === "GPU");
      const { stdout } = await run("powershell", ["-NoProfile", "-Command", `Get-Process -Id ${ids.map((p) => p.id).join(",")} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $($_.PrivateMemorySize64)" }`]).catch(() => ({ stdout: "" }));
      const bytes = new Map(stdout.trim().split(/\r?\n/).map((l) => l.split(" ").map(Number)));
      const of = (type) => Math.max(0, ...ids.filter((p) => p.type === type).map((p) => bytes.get(p.id) ?? 0));
      const inside = await page
        .evaluate(() => {
          const scene = window.__sect?.scene;
          const memory = typeof scene === "function" ? scene()?.stage?.gpu?.memory : null;
          return { ...window.__held, card: memory?.bytes ?? 0, frame: window.__sect?.store?.frame ?? 0, heap: performance.memory?.usedJSHeapSize ?? 0 };
        })
        .catch(() => null);
      if (inside) samples.push({ t: (Date.now() - from) / 1000, stage, page: of("renderer"), gpuProcess: of("GPU"), ...inside, most: undefined });
      await new Promise((r) => setTimeout(r, 150));
    }
  })();
  await page.goto(`${base}/?${query}`, { waitUntil: "domcontentloaded" });
  const enter = page.locator("button[data-sect-enter]:not([disabled])");
  await enter.waitFor({ timeout: 90000 });
  const enterMs = Date.now() - from;
  stage = "waiting";
  await page.waitForTimeout(1500);
  await enter.click();
  stage = "flight";
  await page.waitForTimeout(1500);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const steps = seconds * 10;
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y) => scrollTo(0, y), (end * i) / steps);
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(3000);
  stop = true;
  await watch;
  const list = await page.evaluate(() => {
    const scene = window.__sect?.scene;
    return typeof scene === "function" ? (scene()?.stage?.gpu?.memory?.list() ?? []) : [];
  });
  const most = await page.evaluate(() => window.__held.most);
  const mb = (n) => Math.round(n / 1e6);
  const top = (stages, key) => mb(Math.max(0, ...samples.filter((s) => stages.includes(s.stage)).map((s) => s[key])));
  const peak = {};
  for (const [name, stages] of [["loading", ["loading", "waiting"]], ["flight", ["flight"]]])
    peak[name] = Object.fromEntries(["page", "gpuProcess", "pictures", "packs", "music", "card", "heap"].map((k) => [k, top(stages, k)]));
  const result = { label, enterMs, peak, most: { pictures: mb(most.pictures), packs: mb(most.packs) }, workers: samples.at(-1)?.workers, frame: samples.at(-1)?.frame, errors, card: list.map((x) => [x.label, mb(x.bytes)]).filter((x) => x[1] >= 1) };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify({ ...result, samples }, null, 1));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
