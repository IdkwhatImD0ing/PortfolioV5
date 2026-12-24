// Takes pictures and timings of the stage without the site around it.
//
//   node scripts/stage/lab.mjs --scene out/spike --shots 60,93,125 [--yaw D --pitch D] [--out out/shots] [--label x]
//   node scripts/stage/lab.mjs --scene out/spike --fly 27:217:400
//
//   --size WxH (1600x900)   --rs N render scale   --settle N frames per picture (48)
//   --moment JSON           overrides of the light, e.g. '{"exposure":0.5}'
//   --air high|medium|low   quality of the sky, clouds and mist
//   --glow id,id            hotspots of the scene's meta.json shown as if the pointer were on them
//   --ahead 50              the sun as it is after the visitor has rested: so many path frames on
//   --creep 1.1              the day goes on during a film or --steady, so many path frames a second
//   --act 1:tap:mission-bell,3:stroke:x:y:z:x:y:z:seconds,5:sweep:.2:.6:.8:.5:seconds,7:click:.5:.7
//                            during a film, seconds from its start: a tap on a hotspot (or NAME:x:y:z of scene/answers.ts), the
//                            pointer going from one point of the world to another, or from one place of the picture to another
//                            (shares of it, from the top left), or a click there. With --cost: what that costs
//   --touch x:z             a touch on the pond, 40 frames before the picture
//   --fov 60                 another vertical field of view, in degrees
//   --count 27:217:200      what the culling counted at each picture
//   --cost 352,516:SWORD     card time of each pass at these places, the lower quartile of 180 frames; with a name of
//                            scene/answers.ts while that answers (tapped where its hotspot is, or where the camera looks)
//   --without qi,column      leaves out effects of these kinds (scene/fx.ts)
//   --part 2/3               only this part of the film; join them with ffmpeg's concat
//   --film 27:217:13[:yaw:pitch]  a film of the flight, 13 seconds long at 30 frames a second (needs ffmpeg)
//   --watch name:x:y:z:yaw:pitch:fov:frame:seconds   a film from anywhere, off the path, of what moves there
//   --leave isle-dawn       without these packs (an upright phone does not load the first island)
//   --low out/lowtest        as Low draws it on the least of cards; the folder is what low-packs.mjs --out wrote
//   --cloth 516:20          how the cloth near there hangs, once a second: wind, lean, fastest point, how far its threads give
//   --keep                  leave the browser and server running (prints the address)
// Several shots may carry their own turn: 93:-40:5 is frame 93, 40 degrees to the right, 5 up.
// --at name:x:y:z:yaw:pitch[:fov[:frame]],...  pictures from anywhere, off the path.
import { GPU_FLAGS, HEADLESS } from "./box.mjs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const req = createRequire(import.meta.url);
const vitestDir = fs.realpathSync(path.dirname(req.resolve("vitest/package.json")));
const { createServer } = await import(pathToFileURL(createRequire(path.join(vitestDir, "package.json")).resolve("vite")).href);
const { chromium } = req(process.env.PLAYWRIGHT_CORE || "C:/Users/Bill/AppData/Roaming/npm/node_modules/playwright-core");

const scene = arg("scene", "out/spike").replace(/^\/+|\/+$/g, "");
const out = arg("out", "out/shots");
const label = arg("label", path.basename(scene));
const [w, h] = arg("size", "1600x900").split("x").map(Number);
fs.mkdirSync(out, { recursive: true });

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: "error",
  server: { port: Number(arg("port", "0")) || undefined, host: "127.0.0.1", hmr: false, watch: null },
  resolve: { alias: { "@": path.resolve("src") } },
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: `node_modules/.vite-lab-${process.pid}`,
});
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({
  channel: "chrome", headless: HEADLESS,
  args: [...GPU_FLAGS, "--mute-audio", "--enable-unsafe-webgpu", "--enable-dawn-features=allow_unsafe_apis,disable_timestamp_query_conversion", "--disable-frame-rate-limit", "--disable-gpu-vsync"],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const seen = new Set();
  page.on("console", (m) => {
    if (m.type() !== "error" && m.type() !== "warning") return;
    const t = m.text().slice(0, 900);
    if (/favicon|404/.test(t) || seen.has(t) || seen.size > 14) return;
    seen.add(t);
    console.log(`  ${m.type()}: ${t}`);
  });
  page.on("pageerror", (e) => console.log("  pageerror:", e.message.slice(0, 600)));
  const url = `http://127.0.0.1:${port}/src/stage/lab/index.html?scene=/${scene}/&w=${w}&h=${h}&rs=${arg("rs", "1")}&air=${arg("air", "high")}&leave=${arg("leave", "")}${arg("low", "") ? `&low=/${arg("low", "")}/` : ""}`;
  await page.goto(url);
  await page.waitForSelector("body[data-ready],body[data-failed]", { timeout: 60000 });
  const failed = await page.getAttribute("body", "data-failed");
  if (failed) throw new Error(failed);
  console.log("loaded", JSON.stringify(await page.evaluate(() => window.lab.timing)));
  // A picture without one of its rocks would tell lies (a rented machine once garbled every other load).
  const lost = await page.evaluate(() => window.lab.stage.loader.errors);
  if (lost.length) throw new Error(`${lost.length} files did not load: ${String(lost[0]).slice(0, 200)}`);
  const moment = JSON.parse(arg("moment", "{}"));
  const settle = Number(arg("settle", "48"));
  const metaFile = path.join(scene, "meta.json");
  const spots = arg("glow", "").split(",").filter(Boolean);
  const glow = spots.length ? JSON.parse(fs.readFileSync(metaFile, "utf8")).hotspots.filter((h) => spots.includes(h.id)).map((h) => ({ center: h.center, size: h.size, amount: 1 })) : [];
  const touch = arg("touch", "") ? arg("touch", "").split(":").map(Number) : undefined;
  const jobs = arg("shots", "").split(",").filter(Boolean).map((s) => {
    const [f, yaw, pitch, up] = s.split(":").map(Number);
    return [`f${s.replace(/:/g, "_")}`, f, { yaw: yaw || Number(arg("yaw", "0")), pitch: pitch || Number(arg("pitch", "0")), up: up || 0, fov: Number(arg("fov", "0")), settle, moment, glow, touch, ahead: Number(arg("ahead", "0")) }];
  });
  for (const s of arg("at", "").split(",").filter(Boolean)) {
    const [name, ...rest] = s.split(":");
    const [x, y, z, yaw = 0, pitch = 0, fovY = 35.1, f = 93] = rest.map(Number);
    const [a, b] = [(yaw * Math.PI) / 360, (pitch * Math.PI) / 360];
    const quaternion = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b)];
    jobs.push([name, f, { pose: { position: [x, y, z], quaternion, fovY }, settle, moment }]);
  }
  const without = arg("without", "").split(",").filter(Boolean);
  if (without.length) await page.evaluate((w) => (window.lab.stage.onlyFx = ["fall", "flame", "column", "blast", "bank", "dome", "bow", "qi"].filter((k) => !w.includes(k))), without);
  const acts = arg("act", "").split(",").filter(Boolean).map((s) => {
    const [t, what, ...rest] = s.split(":");
    const n = rest.map(Number);
    if (what === "stroke") return { at: Number(t), point: n.slice(0, 3), to: n.slice(3, 6), lasts: n[6] ?? 1 };
    if (what === "sweep") return { at: Number(t), picture: true, point: [n[0], n[1], 0], to: [n[2], n[3], 0], lasts: n[4] ?? 1 };
    if (what === "click") return { at: Number(t), picture: true, click: true, point: [n[0], n[1], 0] };
    const spot = JSON.parse(fs.readFileSync(metaFile, "utf8")).hotspots.find((h) => h.id === rest[0]);
    return { at: Number(t), tap: rest[0], point: rest.length > 3 ? n.slice(1, 4) : spot.center };
  });
  if (arg("cost", "") && acts.length) await page.evaluate((l) => window.lab.setActs(l), acts);
  for (const s of arg("cost", "").split(",").filter(Boolean)) {
    const [place, name, id] = s.split(":");
    const spot = id && JSON.parse(fs.readFileSync(metaFile, "utf8")).hotspots.find((h) => h.id === id);
    const ms = await page.evaluate(([f, tap]) => window.lab.cost(f, 300, tap), [Number(place), name ? { name, point: spot ? spot.center : [0, 0, 0] } : undefined]);
    console.log(`cost at ${s}: ${Object.values(ms).reduce((a, b) => a + b, 0).toFixed(2)} ms`, Object.entries(ms).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(" · "));
  }
  // --clock 25: wind, water and clouds as they are that many seconds in.
  if (arg("clock", "")) await page.evaluate((s) => window.lab.setClock(s), Number(arg("clock", "0")));
  if (arg("creep", "")) await page.evaluate((r) => window.lab.setCreep(r), Number(arg("creep", "0")));
  for (const [tag, f, o] of jobs) {
    const r = await page.evaluate(([f, o]) => window.lab.shoot(f, o), [f, o]);
    const name = path.join(out, `${label}-${tag}.png`);
    await page.screenshot({ path: name });
    const total = Object.values(r.ms).reduce((a, b) => a + b, 0);
    console.log(name, `runs ${r.counts[0]} clusters ${r.counts[1]}+${r.counts[2]} hidden ${r.counts[3]} tris ${Math.round(r.counts[4] / 3)}+${Math.round(r.counts[5] / 3)} gpu ${total.toFixed(2)} ms`);
    if (process.argv.includes("--passes")) console.log("  ", Object.entries(r.ms).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · "));
  }
  const film = arg("film", "");
  if (film) {
    const [a, b, seconds, yaw = 0, pitch = 0] = film.split(":").map(Number);
    const n = Math.round(seconds * 30);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "film-"));
    const [part, parts] = arg("part", "1/1").split("/").map(Number);
    const name = path.join(out, parts > 1 ? `${label}.${part}.mp4` : `${label}.mp4`);
    const from = Math.floor(((part - 1) * n) / parts);
    const to = Math.floor((part * n) / parts);
    // Eased at both ends, like the page's own glide.
    const at = (i) => {
      const t = i / (n - 1);
      return a + (b - a) * (t < 0.1 ? 5 * t * t : t > 0.9 ? 0.9 - 5 * (1 - t) ** 2 : t - 0.05) / 0.9;
    };
    // The pictures before a part are flown too, so its smoothing over time has settled where it joins the last one.
    const lead = from ? 24 : 0;
    await page.evaluate((s) => window.lab.setClock(s), 20 + (from - lead) / 30 - 40 / 60);
    await page.evaluate(([a, moment, yaw, pitch]) => window.lab.shoot(a, { settle: 40, moment, yaw, pitch }), [at(from - lead), moment, yaw, pitch]);
    if (acts.length) await page.evaluate((l) => window.lab.setActs(l), acts);
    for (let i = from - lead; i < to; i++) {
      const f = at(i);
      await page.evaluate(([f, moment, yaw, pitch]) => window.lab.step(f, 2, moment, yaw, pitch), [f, moment, yaw, pitch]);
      if (i < from) continue;
      await page.screenshot({ path: path.join(dir, `${String(i - from).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    }
    execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", name]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(name);
  }
  const fly = arg("fly", "");
  if (fly) {
    const [a, b, n] = fly.split(":").map(Number);
    await page.evaluate(([a]) => window.lab.shoot(a, { settle: 20 }), [a]);
    // --profile: also what the page's own thread did, as <out>/<label>.cpuprofile (Chrome's performance panel opens it).
    const cdp = process.argv.includes("--profile") ? await page.context().newCDPSession(page) : null;
    if (cdp) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
      await cdp.send("Profiler.start");
    }
    console.log("fly", fly, JSON.stringify(await page.evaluate(([a, b, n]) => window.lab.fly(a, b, n), [a, b, n])));
    if (cdp) fs.writeFileSync(path.join(out, `${label}.cpuprofile`), JSON.stringify((await cdp.send("Profiler.stop")).profile));
  }
  // --steady 93,125,204: 24 frames one after another at each place, as PNGs in <out>/<label>-steady-<place>/.
  //   --dt 0        the clock stands still (default 1/30, the page's pace at rest); --speed 0.4 path frames a frame
  //   --nojitter    without the sub-pixel shift; --unbelieving  with the smoothing held to each single frame
  //   --truth       beside each frame the same view after it has settled, as t000.png: what it should look like
  const steady = arg("steady", "");
  if (steady) {
    const [dt, speed, n] = [Number(arg("dt", String(1 / 30))), Number(arg("speed", "0")), Number(arg("frames", "24"))];
    if (process.argv.includes("--nojitter")) await page.evaluate(() => (window.lab.stage.tweak.jitter = false));
    if (process.argv.includes("--unbelieving")) await page.evaluate(() => (window.lab.stage.tweak.believe = false));
    for (const place of steady.split(",").map(Number)) {
      const dir = path.join(out, `${label}-steady-${place}`);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      await page.evaluate(([f, moment]) => window.lab.shoot(f, { settle: 60, moment }), [place - speed * 24, moment]);
      for (let i = -24; i < n; i++) {
        await page.evaluate(([f, dt, moment]) => window.lab.tick(f, dt, { moment }), [place + speed * i, dt, moment]);
        if (i >= 0) await page.screenshot({ path: path.join(dir, `${String(i).padStart(3, "0")}.png`) });
      }
      if (process.argv.includes("--truth")) {
        await page.evaluate(() => (window.lab.stage.tweak.believe = true));
        for (let i = 0; i < n; i++) {
          await page.evaluate(([f, moment]) => window.lab.settleAt(f, 40, moment), [place + speed * i, moment]);
          await page.screenshot({ path: path.join(dir, `t${String(i).padStart(3, "0")}.png`) });
        }
        if (process.argv.includes("--unbelieving")) await page.evaluate(() => (window.lab.stage.tweak.believe = false));
      }
      console.log(dir);
    }
  }
  const count = arg("count", "");
  if (count) {
    const [a, b, n] = count.split(":").map(Number);
    await page.evaluate(([a]) => window.lab.shoot(a, { settle: 20 }), [a]);
    const rows = await page.evaluate(([a, b, n]) => window.lab.count(a, b, n), [a, b, n]);
    console.log("frame runs solid leaf hidden solid-tris leaf-tris");
    for (const r of rows) console.log(r.join(" "));
  }
  for (const w of arg("watch", "").split(",").filter(Boolean)) {
    const [name, ...rest] = w.split(":");
    const [x, y, z, yaw, pitch, fovY, f, seconds] = rest.map(Number);
    const [a, b] = [(yaw * Math.PI) / 360, (pitch * Math.PI) / 360];
    const pose = { position: [x, y, z], quaternion: [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b)], fovY };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "watch-"));
    await page.evaluate(([f, pose, moment]) => window.lab.shoot(f, { pose, settle: 40, moment }), [f, pose, moment]);
    for (let i = 0; i < seconds * 30; i++) {
      for (let k = 0; k < 2; k++) await page.evaluate(([f, pose, moment]) => window.lab.tick(f, 1 / 60, { pose, moment }), [f, pose, moment]);
      await page.screenshot({ path: path.join(dir, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    }
    const file = path.join(out, `${label}-${name}.mp4`);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", "30", "-i", path.join(dir, "%05d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", file]);
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(file);
  }
  const cloth = arg("cloth", "");
  if (cloth) {
    const [f, seconds] = cloth.split(":").map(Number);
    await page.evaluate(([f]) => window.lab.shoot(f, { settle: 60 }), [f]);
    for (let s = 0; s < seconds; s++) {
      for (let i = 0; i < 60; i++) await page.evaluate(([f]) => window.lab.tick(f, 1 / 60), [f]);
      const rows = await page.evaluate(() => window.lab.stage.cloth.measure());
      for (const kind of new Set(rows.map((r) => r.name))) {
        const of = rows.filter((r) => r.name === kind);
        const mean = (k) => of.reduce((a, r) => a + r[k], 0) / of.length;
        const most = (k) => Math.max(...of.map((r) => r[k]));
        console.log(`${s + 1} s ${kind.padEnd(11)} ${String(of.length).padStart(2)}: wind ${mean("wind").toFixed(1)} m/s, lean ${Math.min(...of.map((r) => r.lean)).toFixed(0)}..${mean("lean").toFixed(0)}..${most("lean").toFixed(0)} degrees, fastest ${most("fastest").toFixed(1)} m/s, threads ${((mean("mean") - 1) * 100).toFixed(2)}% on average, ${((most("longest") - 1) * 100).toFixed(1)}% at most`);
      }
    }
  }
  const errs = await page.evaluate(() => window.lab.errors);
  if (errs.length) {
    code = 2;
    console.log("GPU errors:", errs.slice(0, 5).map((e) => e.slice(0, 700)).join("\n---\n"));
  }
  if (process.argv.includes("--keep")) {
    console.log(url);
    await new Promise(() => {});
  }
} catch (e) {
  code = 1;
  console.log("failed:", String(e.message ?? e).slice(0, 2500));
} finally {
  await browser.close();
  await server.close();
  fs.rmSync(`node_modules/.vite-lab-${process.pid}`, { recursive: true, force: true });
}
process.exit(code);
