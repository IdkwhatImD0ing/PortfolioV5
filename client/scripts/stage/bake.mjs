// Bakes the light that has bounced: sky and sun off rock, stone and cloud, over the geometry the page draws.
// The tracer runs on this machine's graphics card in headless Chrome (src/stage/bake/) in short pieces.
//
//   node scripts/stage/bake.mjs --scene public/sect/stage      every pack in place, volume.bin, volume.json, scene.json
//   node scripts/stage/bake.mjs --check                        rooms with known answers, on the card
//
//   --samples 512    rays per lit vertex and per probe      --enclosure 160   rays per other vertex
//   --bounces 4      --reach 1.5   metres of small-scale occlusion      --rounds 2   smoothing between vertices
//   --range 27:217   path positions the light is for        --sky-at 110      the moment whose sky is used
//   --grids JSON     probe grids, finest first              --skip REGEX      leave pack:mesh out of the tracing
//   --slice 14       longest piece of work for the card, milliseconds (smaller is kinder to a running game)
//   --volume-only    probes only, packs stay as they are
//   --only REGEX     light only for these packs           --part FILE   probes go to FILE, for bake-stop.mjs to join
//   --own-occlusion  ignore the occlusion meshes came with (else the darker of the two counts)
//   --lit a,b        packs whose solid meshes get light of their own although they were packed without; the same
//                    as "lit": true in the pack's .meta.json. Every mesh in them must stand in one place.
//
// Run it after any pack changes: a freshly packed lit mesh shows a plain guess until then. Running it twice
// gives the same files.
import { GPU_FLAGS, HEADLESS } from "./box.mjs";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MeshoptEncoder } from "meshoptimizer";
import { lightEntries, readPack, reserveLight, revOf, saveLight, savePack } from "./pack-lib.mjs";

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : d;
};
const has = (n) => process.argv.includes(`--${n}`);
const number = (n) => (arg(n) === undefined ? undefined : Number(arg(n)));
// The browser takes the priority over from this process.
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);

const req = createRequire(import.meta.url);
const vitestDir = fs.realpathSync(path.dirname(req.resolve("vitest/package.json")));
const { createServer } = await import(pathToFileURL(createRequire(path.join(vitestDir, "package.json")).resolve("vite")).href);
const { chromium } = req(process.env.PLAYWRIGHT_CORE || "C:/Users/Bill/AppData/Roaming/npm/node_modules/playwright-core");

const check = has("check");
const scene = arg("scene", "public/sect/stage").replace(/^\/+|\/+$/g, "");
const got = new Map();
const readIndex = () => JSON.parse(fs.readFileSync(path.join(scene, "scene.json"), "utf8"));
const writeIndex = (index) => fs.writeFileSync(path.join(scene, "scene.json"), JSON.stringify(index));
if (!check) {
  const index = readIndex();
  const wanted = arg("lit", "").split(",").filter(Boolean);
  for (const p of index.packs) {
    if (!p.lit && !wanted.includes(p.id)) continue;
    const file = path.join(scene, p.file);
    const { head, sections } = reserveLight(readPack(file));
    if (head.counts.lights === p.counts.lights) continue;
    const e = savePack(file, head, sections);
    Object.assign(p, { bytes: e.bytes, counts: e.counts, rev: revOf(scene, p.file) });
  }
  writeIndex(index);
}
const cacheDir = `node_modules/.vite-bake-${process.pid}`;
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  logLevel: "silent",
  server: { host: "127.0.0.1", hmr: false, watch: null },
  resolve: { alias: { "@": path.resolve("src") } },
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir,
  plugins: [
    {
      name: "take the light",
      configureServer(s) {
        s.middlewares.use("/bake-out/", (r, w) => {
          const parts = [];
          r.on("data", (d) => parts.push(d));
          r.on("end", () => {
            got.set(decodeURIComponent(r.url.replace(/^\//, "")), Buffer.concat(parts));
            w.end("ok");
          });
        });
      },
    },
  ],
});
await server.listen();
const start = Date.now();
const browser = await chromium.launch({ channel: "chrome", headless: HEADLESS, args: [...GPU_FLAGS, "--mute-audio", "--enable-unsafe-webgpu", "--force-high-performance-gpu"] });
let failed = null;
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  let errors = 0;
  page.on("console", (m) => {
    const t = m.text();
    if (t.startsWith("bake:") || (m.type() === "error" && !/favicon|404/.test(t) && errors++ < 4)) console.log(`  ${t.slice(0, 900)}`);
  });
  page.on("pageerror", (e) => console.log("  pageerror:", e.message.slice(0, 600)));
  const [from, to] = arg("range", "27:217").split(":").map(Number);
  const request = {
    scene: `/${scene}/`,
    from,
    to,
    skyAt: Number(arg("sky-at", "110")),
    reach: Number(arg("reach", "1.5")),
    rounds: Number(arg("rounds", "2")),
    grids: arg("grids") ? JSON.parse(arg("grids")) : null,
    skip: arg("skip"),
    only: arg("only"),
    volumeOnly: has("volume-only"),
    ownOnly: has("own-occlusion"),
    samples: number("samples"),
    enclosure: number("enclosure"),
    bounces: number("bounces"),
    slice: number("slice"),
  };
  const url = `http://127.0.0.1:${server.httpServer.address().port}/src/stage/bake/index.html`;
  await page.goto(check ? url : `${url}?q=${encodeURIComponent(JSON.stringify(request))}`);
  await page.waitForSelector("body[data-ready],body[data-failed]", { timeout: Number(arg("timeout", "600")) * 1000, state: "attached" });
  failed = await page.getAttribute("body", "data-failed");
} catch (e) {
  failed = String(e.message ?? e);
} finally {
  await browser.close();
  await server.close();
  fs.rmSync(cacheDir, { recursive: true, force: true });
}
if (failed) {
  console.log("failed:", failed.slice(0, 2500));
  process.exit(1);
}

if (check) {
  let bad = 0;
  for (const c of JSON.parse(got.get("check.json").toString())) {
    const ok = Math.abs(c.got - c.want) <= c.slack;
    if (!ok) bad++;
    console.log(`${ok ? "ok " : "BAD"} ${c.name}: ${c.got.toFixed(4)}, should be ${c.want.toFixed(4)}`);
  }
  process.exit(bad ? 1 : 0);
}

const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;
const report = JSON.parse(got.get("report.json").toString());
const index = readIndex();
let light = 0;
let spots = 0;
for (const p of index.packs) {
  const open = got.get(`${p.id}.occlusion`);
  if (!open) continue;
  const file = path.join(scene, p.file);
  const pack = readPack(file);
  const v = pack.words("vertices");
  if (open.length !== v.length / 6) throw new Error(`${p.id} changed while it was being baked; run the bake again`);
  for (let i = 0; i < open.length; i++) v[i * 6 + 4] = ((v[i * 6 + 4] & 0xffffff00) | open[i]) >>> 0;
  const sections = { ...pack.sections, vertices: v };
  const words = got.get(`${p.id}.light`);
  if (words) sections.light = new Uint32Array(words.buffer.slice(words.byteOffset, words.byteOffset + words.length));
  const before = p.bytes;
  p.bytes = savePack(file, { ...pack.head, baked: true }, sections).bytes;
  p.rev = revOf(scene, p.file);
  const packed = readPack(file);
  light += packed.sections.light.blob.length;
  spots += packed.sections.light.count;
  console.log(
    `${p.id}: ${mb(before)} -> ${mb(p.bytes)}, light ${mb(packed.sections.light.blob.length)} for ${pack.head.counts.lights} vertices, occlusion adds ${mb(packed.sections.vertices.blob.length - pack.sections.vertices.blob.length)}`,
  );
}
const raw = got.get("volume");
const count = raw.length / 28;
const packed = arg("part") ? raw : MeshoptEncoder.encodeVertexBufferLevel(new Uint8Array(raw), count, 28, 3, 1);
if (arg("part")) {
  fs.mkdirSync(path.dirname(arg("part")), { recursive: true });
  fs.writeFileSync(arg("part"), raw);
  fs.writeFileSync(`${arg("part")}.json`, JSON.stringify(report.grids));
} else {
  const volume = saveLight(scene, raw, report.grids, { first: report.grids.map((_, i) => i) });
  index.volume = { grids: volume.grids };
  index.packs = [...index.packs.filter((p) => !p.light), ...lightEntries(scene, volume, () => [0, 65535])];
}
writeIndex(index);
if (spots) console.log(`${spots} lit spots, ${(light / spots).toFixed(2)} bytes each`);
console.log(`probes: ${count} (${report.buried} buried), ${mb(packed.length)}; light in all ${mb(light + packed.length)}`);
console.log(`${report.triangles} triangles, ${report.spots} spots (${report.lit} lit), ${(report.paths / 1e6).toFixed(0)} M paths in ${(report.cardMs / 1000).toFixed(1)} s of the ${report.card} card, sky from the ${report.sky}`);
console.log(`the page's sky map gives open ground ${report.ground.map((x) => Math.round(x / report.exposure)).join(" ")} lux; its skyLight there is ${report.skyLight.map((x) => Math.round(x)).join(" ")}`);
console.log(`ms: ${Object.entries(report.time).map(([k, v]) => `${k} ${v}`).join(", ")}; ${((Date.now() - start) / 1000).toFixed(1)} s with the browser`);
