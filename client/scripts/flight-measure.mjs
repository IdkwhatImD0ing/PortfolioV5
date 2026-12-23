// Times a whole visit to the flight the way a visitor has it: a fresh browser profile, the loading
// screen, a click on Enter, a wheel scroll to the end and back. Works on the old and the new scene.
//
//   PLAYWRIGHT_CORE=<folder> node scripts/flight-measure.mjs --base http://127.0.0.1:3150 --label today
//
//   --query Q         extra query, e.g. "scene=new"
//   --mbit N          download speed limit while loading (default 100; 0 turns the limit off)
//   --size WxH        the window in CSS pixels (default 2048x1152: the owner's screen)
//   --dsf N           device pixels per CSS pixel (default 1.25, so 2560 x 1440 are drawn)
//   --steps N         wheel steps each way, 120 ms apart (default 80)
//   --wheel N         pixels per wheel step (default 380)
//   --until F         stop the scroll at this camera frame instead of the end (needs the page's data-sect-frame)
//   --unlocked        no vsync: shows what a frame costs instead of the screen's own pace
//   --hz N            the pace of a screen this computer does not have on right now, e.g. 360
//   --film FILE       also record what the screen showed (mp4, needs ffmpeg); do not trust timings from a filmed run
//   --cold            as if this computer's graphics driver had never seen the page's shaders: a first visit
//   --igpu            ask for the low-power graphics chip
//   --headed          show the window
//   --out DIR         where the JSON goes (default out/measure)
//
// The site is muted before its first script, and nothing leaves this machine: every request that is
// not to --base is dropped.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const flag = (n) => process.argv.includes(`--${n}`);
const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const base = arg("base", "http://127.0.0.1:3150").replace(/\/+$/, "");
const label = arg("label", "run");
const query = arg("query", "");
const mbit = Number(arg("mbit", "100"));
const [width, height] = arg("size", "2048x1152").split("x").map(Number);
const dsf = Number(arg("dsf", "1.25"));
const steps = Number(arg("steps", "80"));
const wheel = Number(arg("wheel", "380"));
const until = Number(arg("until", "0"));
const film = arg("film", "");
const out = arg("out", "out/measure");
fs.mkdirSync(out, { recursive: true });

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const launchArgs = ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"];
if (process.platform === "linux") launchArgs.push("--no-sandbox", "--use-angle=vulkan", "--enable-features=Vulkan", "--disable-dev-shm-usage");
if (flag("igpu")) launchArgs.push("--force_low_power_gpu", "--use-webgpu-power-preference=force-low-power");
const hz = Number(arg("hz", "0"));
if (flag("unlocked") || hz) launchArgs.push("--disable-frame-rate-limit", "--disable-gpu-vsync");
const browser = await chromium.launch({ channel: "chrome", headless: !flag("headed"), args: launchArgs });

const quantiles = (list) => {
  const v = [...list].sort((a, b) => a - b);
  const at = (q) => (v.length ? Number(v[Math.min(v.length - 1, Math.floor(q * v.length))].toFixed(2)) : null);
  return { n: v.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1) };
};

/** Dedicated memory of this browser's GPU process, in MB (Windows counters; null elsewhere). */
function gpuMemory(pid) {
  try {
    const ps = `$s=(Get-Counter '\\GPU Process Memory(pid_${pid}_*)\\Dedicated Usage' -ErrorAction Stop).CounterSamples; ($s | Measure-Object CookedValue -Sum).Sum`;
    const v = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
    return Math.round(Number(v.trim()) / 1048576);
  } catch {
    return null;
  }
}

try {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dsf, serviceWorkers: "block" });
  const origin = new URL(base).origin;
  await context.route((u) => u.origin !== origin || /^\/(api|_vercel)\//.test(u.pathname), (r) => r.abort());
  if (hz) {
    // No screen sets the pace, so frames are handed out here, as many a second as asked for.
    await context.addInitScript((step) => {
      const raf = window.requestAnimationFrame.bind(window);
      let waiting = new Map();
      let id = 0;
      let next = 0;
      const beat = (t) => {
        raf(beat);
        if (t < next) return;
        next = Math.max(next + step, t);
        const now = waiting;
        waiting = new Map();
        for (const fn of now.values()) fn(t);
      };
      raf(beat);
      window.requestAnimationFrame = (fn) => (waiting.set(++id, fn), id);
      window.cancelAnimationFrame = (n) => void waiting.delete(n);
    }, 1000 / hz);
  }
  await context.addInitScript(() => {
    try {
      localStorage.setItem("sect.music.muted", "1");
    } catch {}
    // Every frame: its start, its length, and the script time spent inside animation callbacks.
    const log = (window.__measure = { frames: [], uploads: 0 });
    const raf = window.requestAnimationFrame.bind(window);
    let work = 0;
    let stamp = -1;
    let fired = 0;
    window.requestAnimationFrame = (fn) =>
      raf((t) => {
        const a = performance.now();
        if (t !== stamp) {
          // The gap by the clock, and by Chrome's own frame time: the second can jump while frames still come evenly.
          if (stamp >= 0) log.frames.push([stamp, a - fired, work, window.scrollY, t - stamp, a - fired > 40 ? document.body?.dataset.sectFrame : 0]);
          stamp = t;
          fired = a;
          work = 0;
        }
        try {
          fn(t);
        } finally {
          work += performance.now() - a;
        }
      });
    const tick = () => window.requestAnimationFrame(tick);
    window.requestAnimationFrame(tick);
  });

  if (flag("cold")) {
    // The first visit ever: the graphics driver keeps every shader it has once built, for all browser profiles. A hair's breadth
    // of a change in each makes them all new to it. Also notes when shaders and pipelines are asked for and when they are there.
    await context.addInitScript((salt) => {
      const D = window.GPUDevice?.prototype;
      if (!D) return;
      const log = (window.__built = []);
      const module = D.createShaderModule;
      D.createShaderModule = function (d) {
        return module.call(this, { ...d, code: d.code.replace(/\b0\.5\b/g, `0.5000${salt}`) });
      };
      for (const kind of ["createRenderPipelineAsync", "createComputePipelineAsync"]) {
        const make = D[kind];
        D[kind] = function (d) {
          const from = performance.now();
          return make.call(this, d).then((p) => (log.push([d.label ?? "?", Math.round(from), Math.round(performance.now())]), p));
        };
      }
    }, String(1 + Math.floor(Math.random() * 98)).padStart(2, "0") + String(1 + Math.floor(Math.random() * 9)));
  }

  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const browserCdp = await browser.newBrowserCDPSession();
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  if (mbit > 0) {
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 20,
      downloadThroughput: (mbit * 1e6) / 8,
      uploadThroughput: (mbit * 1e6) / 8,
    });
  }
  let bytes = 0;
  const files = new Map();
  const urls = new Map();
  cdp.on("Network.requestWillBeSent", (e) => urls.set(e.requestId, e.request.url));
  cdp.on("Network.loadingFinished", (e) => {
    bytes += e.encodedDataLength;
    const u = urls.get(e.requestId) ?? "?";
    files.set(u, (files.get(u) ?? 0) + e.encodedDataLength);
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push(m.text().slice(0, 300));
  });
  const metrics = async () => {
    const { metrics: list } = await cdp.send("Performance.getMetrics");
    return Object.fromEntries(list.map((x) => [x.name, x.value]));
  };

  const t0 = Date.now();
  await page.goto(`${base}/${query ? `?${query}` : ""}`, { waitUntil: "domcontentloaded" });
  const enter = page.locator("button[data-sect-enter]:not([disabled])");
  await enter.waitFor({ timeout: 120000 });
  const enterMs = Date.now() - t0;
  const enterBytes = bytes;
  await page.waitForTimeout(1500);

  // The film: what the compositor showed, with its own timestamps.
  const shots = [];
  if (film) {
    fs.rmSync(path.join(out, "film"), { recursive: true, force: true });
    fs.mkdirSync(path.join(out, "film"), { recursive: true });
    cdp.on("Page.screencastFrame", (e) => {
      const name = `f${String(shots.length).padStart(5, "0")}.jpg`;
      fs.writeFileSync(path.join(out, "film", name), Buffer.from(e.data, "base64"));
      shots.push([name, e.metadata.timestamp]);
      cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  }

  await enter.click();
  const clicked = await page.evaluate(() => performance.now());
  await page.waitForTimeout(3000);
  const now = () => page.evaluate(() => performance.now());
  const at = () => page.evaluate(() => Number(document.body.dataset.sectFrame ?? 0));
  const marks = { clicked, start: await now() };
  const m0 = await metrics();
  const legs = [];
  for (const dir of [1, -1]) {
    const a = await now();
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, dir * wheel);
      await page.waitForTimeout(120);
      if (until && dir > 0 && (await at()) >= until) break;
      if (until && dir < 0 && (await page.evaluate(() => scrollY)) < 2) break;
    }
    const b = await now();
    legs.push([a, b]);
    await page.waitForTimeout(3000);
  }
  const m1 = await metrics();
  marks.end = await now();
  if (film) await cdp.send("Page.stopScreencast").catch(() => {});

  const log = await page.evaluate(() => ({
    frames: window.__measure.frames,
    top: scrollY,
    maxY: document.documentElement.scrollHeight - innerHeight,
    muted: localStorage.getItem("sect.music.muted"),
  }));
  const { processInfo } = await browserCdp.send("SystemInfo.getProcessInfo");
  const gpuPid = processInfo.find((p) => p.type === "GPU")?.id;
  const info = await browserCdp.send("SystemInfo.getInfo").catch(() => null);

  const part = (a, b) => {
    const f = log.frames.filter((x) => x[0] >= a && x[0] < b);
    return {
      frameMs: quantiles(f.map((x) => x[1])),
      scriptMs: quantiles(f.map((x) => x[2])),
      over50: f.filter((x) => x[1] > 50).length,
      over50ByFrameTime: f.filter((x) => x[4] > 50).length,
      over100: f.filter((x) => x[1] > 100).length,
      slow: f.filter((x) => x[1] > 50).map((x) => ({ at: Math.round(x[0] - marks.clicked), ms: Math.round(x[1]), script: Math.round(x[2]), y: Math.round(x[3]), frame: x[5] })),
    };
  };
  const total = part(marks.clicked, marks.end);
  const n = log.frames.filter((x) => x[0] >= marks.start && x[0] < marks.end).length;
  const result = {
    label,
    when: new Date().toISOString(),
    url: page.url(),
    chrome: browser.version(),
    gpu: info?.gpu?.devices?.map((d) => d.deviceString).filter(Boolean),
    drawn: [width * dsf, height * dsf],
    unlocked: flag("unlocked"),
    hz,
    filmed: !!film,
    mbit,
    enterMs,
    enterMB: Number((enterBytes / 1e6).toFixed(1)),
    totalMB: Number((bytes / 1e6).toFixed(1)),
    afterEnter: total,
    down: part(...legs[0]),
    up: part(...legs[1]),
    mainThread: {
      taskMsPerFrame: Number((((m1.TaskDuration - m0.TaskDuration) * 1000) / Math.max(1, n)).toFixed(2)),
      scriptMsPerFrame: Number((((m1.ScriptDuration - m0.ScriptDuration) * 1000) / Math.max(1, n)).toFixed(2)),
      busy: Number(((m1.TaskDuration - m0.TaskDuration) / (m1.Timestamp - m0.Timestamp)).toFixed(3)),
    },
    heapMB: Math.round(m1.JSHeapUsedSize / 1048576),
    gpuMemoryMB: gpuPid ? gpuMemory(gpuPid) : null,
    biggest: [...files].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([u, b]) => `${(b / 1e6).toFixed(2)} MB ${u.replace(origin, "").slice(0, 90)}`),
    errors,
    muted: log.muted,
  };
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(result, null, 2));
  if (film && shots.length > 2) {
    const list = shots
      .map(([name, t], i) => `file 'film/${name}'\nduration ${Math.max(0.001, (shots[i + 1]?.[1] ?? t + 0.05) - t).toFixed(5)}`)
      .join("\n");
    fs.writeFileSync(path.join(out, "film.txt"), list);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path.join(out, "film.txt"), "-vf", "fps=60,format=yuv420p", "-c:v", "libx264", "-threads", "4", "-crf", "18", film]);
    fs.rmSync(path.join(out, "film"), { recursive: true, force: true });
    fs.rmSync(path.join(out, "film.txt"));
  }
  const short = { ...result.afterEnter, slow: undefined };
  console.log(JSON.stringify({ ...result, afterEnter: short, down: { ...result.down, slow: undefined }, up: { ...result.up, slow: undefined } }, null, 1));
} finally {
  await browser.close();
}
