// Saves the scene the site really draws, so Blender can open the current sect.
//
// The exported packs (public/sect/full) are only part of it: the browser adds stairs, rock, carving and
// planting when it loads. This opens the site once on High, waits until every stop is held (docs/sect/
// background-fill.md), and writes each mesh as raw arrays. blender/xianxia-sect/sect/import_current.py
// turns the result into a .blend. See docs/scene/cloud-blender.md.
//
//   PLAYWRIGHT_CORE=<folder> node scripts/capture-scene.mjs --out ../blender/xianxia-sect/out/current
//
// Options: --base URL (default https://art3m1s.me), --out DIR, --frame N (default 93), --hold MS (how long to
// wait for all the stops, default 240000), --inventory (list the meshes, write no arrays).
//
// Silent and read-only: the site is muted, and only same-origin static files are fetched.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : dflt;
}
const base = arg("base", "https://art3m1s.me").replace(/\/+$/, "");
const out = path.resolve(arg("out", "../blender/xianxia-sect/out/current"));
const frame = Number(arg("frame", "93"));
const holdMs = Number(arg("hold", "240000"));
const inventoryOnly = process.argv.includes("--inventory");

const at = process.env.PLAYWRIGHT_CORE;
const pw = at ? createRequire(import.meta.url)(at) : await import("playwright-core").then((m) => m.default ?? m);
fs.mkdirSync(out, { recursive: true });

const browser = await pw.chromium.launch({
  headless: true,
  args: ["--mute-audio", "--ignore-gpu-blocklist", "--enable-gpu", "--js-flags=--max-old-space-size=8192"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => {
  try {
    localStorage.setItem("sect.music.muted", "1");
  } catch {}
  // The page swaps UV and colour arrays for empty ones once they are on the GPU (prepare.ts,
  // releaseAfterGpuUpload), with `new array.constructor(0)`. Handing back the array itself keeps them.
  const upload = WebGL2RenderingContext.prototype.bufferData;
  WebGL2RenderingContext.prototype.bufferData = function (target, data, ...rest) {
    if (ArrayBuffer.isView(data) && !(data instanceof DataView) && !Object.hasOwn(data, "constructor")) {
      const Kind = data.constructor;
      const kept = function (...a) {
        return a.length === 1 && a[0] === 0 ? data : new Kind(...a);
      };
      kept.BYTES_PER_ELEMENT = Kind.BYTES_PER_ELEMENT;
      kept.kind = Kind.name;
      Object.defineProperty(data, "constructor", { value: kept, configurable: true });
    }
    return upload.call(this, target, data, ...rest);
  };
});
await context.routeWebSocket?.(/^(?!wss?:\/\/(?:localhost|127\.0\.0\.1)[:/])/, (socket) => socket.close());

const bin = inventoryOnly ? null : fs.createWriteStream(path.join(out, "scene.bin"));
let written = 0;
const origin = new URL(base).origin;
await context.route("**/*", async (route) => {
  const req = route.request();
  const u = new URL(req.url());
  if (u.pathname === "/__capture") {
    // The page's own arrays, sent in order. Never leaves this process.
    const body = req.postDataBuffer() ?? Buffer.alloc(0);
    const name = u.searchParams.get("file");
    if (name) fs.writeFileSync(path.join(out, path.basename(name)), body);
    else {
      bin.write(body);
      written += body.length;
    }
    return route.fulfill({ status: 200, body: "ok" });
  }
  if (u.origin !== origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/_vercel/")) return route.abort();
  return route.continue();
});

const page = await context.newPage();
page.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 200)));
const t0 = Date.now();
const secs = () => ((Date.now() - t0) / 1000).toFixed(0) + " s";
await page.goto(`${base}/?debug=1&ui=0&tier=high&frame=${frame}`, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector("body[data-sect-ready]", { state: "attached", timeout: 180000 });
await page.waitForFunction(() => !!window.__sect?.gl, null, { timeout: 60000 });
console.log("ready", secs());

let last = "";
const until = Date.now() + holdMs;
for (;;) {
  const s = await page.evaluate(() => {
    window.__sect.store.wakeUntil = performance.now() + 4000;
    return (window.__sect.info().stream?.resident ?? []).map((c) => c.id + (c.ready ? "" : "~"));
  });
  const line = s.join(" ");
  if (line !== last) console.log(secs(), line);
  last = line;
  if (s.length >= 11 && !line.includes("~")) break;
  if (Date.now() > until) {
    console.log("not every stop loaded in time; saving what is here");
    break;
  }
  await page.waitForTimeout(2000);
}
await page.waitForTimeout(3000);

const result = await page.evaluate(async ({ inventoryOnly }) => {
  const S = window.__sect;
  const roots = new Map([[S.scene, "scene"]]);
  const addRoots = (owner, id) => {
    for (const v of Object.values(owner ?? {})) {
      for (const o of Array.isArray(v) ? v : [v]) if (o?.isObject3D && !roots.has(o)) roots.set(o, id);
    }
  };
  for (const c of S.chunks ?? []) addRoots(c, c.id);
  addRoots(S.global, "global");

  let parts = [];
  let size = 0;
  let offset = 0;
  const flush = async () => {
    if (!size) return;
    await fetch("/__capture", { method: "POST", body: new Blob(parts) });
    parts = [];
    size = 0;
  };
  const put = async (view) => {
    const start = offset;
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    for (let i = 0; i < bytes.length; i += 4 << 20) {
      const piece = bytes.slice(i, i + (4 << 20));
      parts.push(piece);
      size += piece.length;
      if (size >= 8 << 20) await flush();
    }
    offset += bytes.length;
    return start;
  };
  const attribute = async (a) => {
    if (!a) return null;
    let array = a.array;
    if (a.isInterleavedBufferAttribute) {
      const src = a.data.array;
      array = new src.constructor.prototype.constructor(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) array[i * a.itemSize + k] = src[i * a.data.stride + a.offset + k];
    }
    const info = { type: Object.prototype.toString.call(array).slice(8, -1), size: a.itemSize, count: a.count, normalized: !!a.normalized, length: array.length };
    if (a.isInstancedBufferAttribute) info.instanced = a.meshPerAttribute;
    if (!inventoryOnly && array.length) info.at = await put(array);
    return info;
  };

  const maps = new Map();
  const texture = (t) => {
    if (!t) return null;
    const src = t.source?.data ?? t.image;
    if (!maps.has(t.source ?? t)) maps.set(t.source ?? t, { name: t.name || src?.currentSrc || src?.src || "", w: src?.width ?? 0, h: src?.height ?? 0, kind: Object.prototype.toString.call(src).slice(8, -1), src, id: maps.size, flipY: t.flipY, srgb: t.colorSpace });
    return maps.get(t.source ?? t).id;
  };
  const materials = new Map();
  const material = (m) => {
    if (!m) return null;
    if (!materials.has(m)) {
      const plain = {};
      for (const [k, v] of Object.entries(m.userData ?? {})) if (["string", "number", "boolean"].includes(typeof v)) plain[k] = v;
      materials.set(m, {
        id: materials.size, name: m.name, type: m.type, color: m.color?.toArray(), map: texture(m.map ?? m.uniforms?.map?.value), alphaMap: texture(m.alphaMap),
        vertexColors: !!m.vertexColors, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, visible: m.visible, side: m.side, blending: m.blending,
        colorWrite: m.colorWrite, depthWrite: m.depthWrite, userData: plain,
      });
    }
    return materials.get(m).id;
  };

  const geometries = new Map();
  const meshes = [];
  const seen = new Set();
  for (const [root, owner] of roots) {
    root.updateWorldMatrix(true, true);
    const all = [];
    root.traverse((o) => all.push(o));
    for (const o of all) {
      if (seen.has(o)) continue;
      seen.add(o);
      if (!(o.isMesh || o.isPoints || o.isLine)) continue;
      const g = o.geometry;
      if (!geometries.has(g)) {
        const e = { id: geometries.size, name: g.name, type: g.type, instanceCount: g.isInstancedBufferGeometry ? g.instanceCount : undefined, attributes: {} };
        geometries.set(g, e);
        for (const [name, a] of Object.entries(g.attributes)) {
          if (name === "normal" || name === "tangent") continue;
          e.attributes[name] = await attribute(a);
        }
        e.index = await attribute(g.index);
        e.groups = g.groups;
        e.range = [g.drawRange.start, Number.isFinite(g.drawRange.count) ? g.drawRange.count : -1];
      }
      const chain = [];
      let shown = true;
      let hidden = false;
      let chunk = owner;
      for (let p = o; p; p = p.parent) {
        chain.push(p.name);
        // A stop out of range is hidden at its root: that is not the same as a part the site never draws.
        if (!p.visible) {
          shown = false;
          if (!roots.has(p) || p === o) hidden = true;
        }
        if (roots.has(p) && roots.get(p) !== "scene") chunk = roots.get(p);
      }
      const e = {
        name: o.name, chain: chain.slice(1).filter(Boolean), chunk, hidden, shown, layers: o.layers.mask, order: o.renderOrder,
        type: o.isBatchedMesh ? "batched" : o.isInstancedMesh ? "instanced" : o.isSkinnedMesh ? "skinned" : o.isPoints ? "points" : o.isLine ? "line" : "mesh",
        matrix: o.matrixWorld.toArray(), geometry: geometries.get(g).id, material: (Array.isArray(o.material) ? o.material : [o.material]).map(material),
      };
      if (o.isInstancedMesh) {
        e.count = o.count;
        e.instances = await attribute(o.instanceMatrix);
        e.instanceColor = await attribute(o.instanceColor);
      }
      if (typeof o.userData?.name === "string") e.label = o.userData.name;
      meshes.push(e);
    }
  }
  await flush();

  const textures = [];
  for (const t of maps.values()) {
    const { src, ...info } = t;
    const drawable = src && t.w && (src instanceof ImageBitmap || src instanceof HTMLImageElement || src instanceof HTMLCanvasElement || src instanceof OffscreenCanvas);
    // A picture made in code (the garden's leaves) is an array rather than a bitmap.
    const texels = src?.data?.length === t.w * t.h * 4 && src.data.BYTES_PER_ELEMENT === 1 ? src.data : null;
    if ((drawable || texels) && !inventoryOnly) {
      try {
        const c = new OffscreenCanvas(t.w, t.h);
        if (texels) c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(texels), t.w, t.h), 0, 0);
        else c.getContext("2d").drawImage(src, 0, 0);
        info.file = `tex_${t.id}.webp`;
        await fetch(`/__capture?file=${info.file}`, { method: "POST", body: await c.convertToBlob({ type: "image/webp", quality: 0.95 }) });
      } catch (e) {
        info.error = String(e).slice(0, 120);
      }
    }
    textures.push(info);
  }
  return { frame: S.store.frame, holds: S.store.camera.holds.map((h) => ({ id: h.id, frame: h.frame })), bytes: offset, meshes, geometries: [...geometries.values()], materials: [...materials.values()], textures };
}, { inventoryOnly });

if (bin) await new Promise((done) => bin.end(done));
result.base = base;
// The path the visitor sees at 16:9: the film's camera with the stops' framing on top (scene.tsx, the camera's useFrame).
{
  const film = JSON.parse(fs.readFileSync(new URL("../public/sect/full/camera.json", import.meta.url), "utf8"));
  const { sampleCamera } = await import("../src/lib/sect/camera-path.ts");
  const { framingAt, framingFrame, framingSide, framingTable } = await import("../src/lib/sect/framing.ts");
  const { composeLook } = await import("../src/lib/sect/free-look.ts");
  const table = framingTable(1600, 900);
  result.camera = film.frames.map(({ f }) => {
    const s = sampleCamera(film.frames, framingFrame(result.holds, f, table));
    const [x, y, z, w] = s.q;
    const side = framingSide(result.holds, f, table);
    const p = [s.p[0] + (1 - 2 * (y * y + z * z)) * side, s.p[1] + 2 * (x * y + z * w) * side, s.p[2] + 2 * (x * z - y * w) * side];
    return { f, p, q: composeLook(s.q, framingAt(result.holds, f, table)), fovY: s.fovY };
  });
}
result.captured = new Date().toISOString();
fs.writeFileSync(path.join(out, inventoryOnly ? "inventory.json" : "scene.json"), JSON.stringify(result));
console.log(`${result.meshes.length} meshes, ${result.geometries.length} geometries, ${result.materials.length} materials, ${result.textures.length} textures, ${(written / 1e6).toFixed(0)} of ${(result.bytes / 1e6).toFixed(0)} MB, ${secs()}`);
await browser.close();
if (written !== result.bytes && !inventoryOnly) process.exit(1);
