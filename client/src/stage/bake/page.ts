/// <reference types="@webgpu/types" />
import { MeshoptDecoder } from "meshoptimizer/decoder";
import { openGpu, type Gpu } from "../gpu/device";
import { bind, compute, layout } from "../gpu/make";
import type { Vec3 } from "../gpu/math";
import { MESH } from "../geo/layout";
import { decodePack, rgb9e5, unsqueeze, type VertexDecoder } from "../pack/pack";
import { momentAt } from "../scene/day";
import type { SceneIndex } from "../scene/types";
import { Stage } from "../stage";
import { COMMON } from "../wgsl/common";
import { Baker, EFFORT, type Effort } from "./baker";
import { runChecks } from "./check";
import { cloudSheet, dawnSky, levelSky, sunFor, type PathPoint } from "./light";
import { buildScene, paintsOf, type BakePack } from "./scene";
import { nookLight, settleProbes, settleSpots } from "./settle";
import { SKY_SIZE } from "./trace.wgsl";
import { packProbes, type ProbeGrid } from "./volume";

/**
 * The page behind scripts/stage/bake.mjs: loads a scene's packs, bakes them on the card and hands the light
 * back to the script, which writes the files.
 */
export interface BakeRequest extends Partial<Effort> {
  /** Folder of the scene, with a slash at both ends. */
  scene: string;
  /** Path positions of the stretch. */
  from: number;
  to: number;
  /** The moment whose sky is used. */
  skyAt: number;
  reach: number;
  grids: ProbeGrid[] | null;
  /** Regular expression: the packs that are given light (all, if left out). */
  only?: string;
  /** Rounds of smoothing between neighbours. */
  rounds: number;
  /** Meshes left out of the tracing, as a pattern on pack:mesh. */
  skip?: string;
  volumeOnly?: boolean;
  /** Leave the occlusion that meshes come with aside. */
  ownOnly?: boolean;
}

/** The whole stretch in five-metre cells, and two-metre ones where the camera flies between pillars. */
export const GRIDS: ProbeGrid[] = [
  { min: [-32, 36, -46], size: [64, 34, 106], dim: [32, 17, 53] },
  { min: [-142, 66, -232], size: [94, 28, 94], dim: [47, 14, 47] },
  { min: [-160, 25, -250], size: [230, 85, 320], dim: [46, 17, 64] },
];

const say = (...a: unknown[]) => console.log("bake:", ...a);
const send = async (name: string, data: ArrayBufferView | string) => {
  const r = await fetch(`/bake-out/${name}`, { method: "PUT", body: data as BodyInit });
  if (!r.ok) throw new Error(`could not hand over ${name}`);
};

/** Draws one frame of the empty stage and copies the sky its reflections read. */
async function pageSky(at: number): Promise<Float32Array | null> {
  let stage: Stage | null = null;
  try {
    const index: SceneIndex = { version: 1, packs: [], textures: [], sizes: { tile: 64, scan: 64, leaf: 64 }, materials: [], lamps: [] };
    stage = await Stage.create(document.querySelector("canvas")!, index, "/", {});
    if (!stage) return null;
    const { gpu } = stage;
    stage.resize(320, 180);
    for (let i = 0; i < 3; i++) stage.render({ position: [0, 55, 40], quaternion: [0, 0, 0, 1], fovY: 45 }, momentAt(at), at, i / 60);
    const sky = (stage as unknown as { air: { sky: GPUTexture } }).air.sky;
    const l = layout(gpu, { 0: "tex", 1: "sampler", 2: "write" }, GPUShaderStage.COMPUTE);
    const pipe = await compute(
      gpu,
      `${COMMON}
@group(0) @binding(0) var sky: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
@group(0) @binding(2) var<storage, read_write> out: array<vec4f>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  out[id.y * ${SKY_SIZE}u + id.x] = textureSampleLevel(sky, smooth_, (vec2f(id.xy) + 0.5) / ${SKY_SIZE}.0, 0.0);
}`,
      [l],
      "copy sky",
    );
    const size = SKY_SIZE * SKY_SIZE * 16;
    const store = gpu.device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const back = gpu.device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = gpu.device.createCommandEncoder();
    const p = enc.beginComputePass();
    p.setPipeline(pipe);
    p.setBindGroup(0, bind(gpu, l, { 0: sky, 1: gpu.device.createSampler({ magFilter: "linear", minFilter: "linear" }), 2: store }));
    p.dispatchWorkgroups(SKY_SIZE / 8, SKY_SIZE / 8);
    p.end();
    enc.copyBufferToBuffer(store, 0, back, 0, size);
    gpu.queue.submit([enc.finish()]);
    await back.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(back.getMappedRange().slice(0));
    const ok = out.some((x) => x > 0) && !out.some((x) => !Number.isFinite(x));
    return ok ? out : null;
  } catch (e) {
    say("the page's sky failed:", String(e));
    return null;
  } finally {
    stage?.dispose();
  }
}

/** Mean colour (linear) and coverage of each base and top picture, read on the card so alpha stays exact. */
async function pictures(gpu: Gpu, index: SceneIndex, base: string) {
  const out = new Map<string, { color: Vec3; alpha: number }>();
  const S = 64;
  const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  for (const t of index.textures) {
    try {
      const small = (t as { color1k?: string }).color1k ?? t.color;
      const r = await fetch(base + small);
      if (!r.ok) continue;
      const bitmap = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none", resizeWidth: S, resizeHeight: S, resizeQuality: "high" });
      const tex = gpu.device.createTexture({ size: [S, S], format: "rgba8unorm", usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT });
      gpu.queue.copyExternalImageToTexture({ source: bitmap }, { texture: tex, premultipliedAlpha: false }, [S, S]);
      const buf = gpu.device.createBuffer({ size: 256 * S, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = gpu.device.createCommandEncoder();
      enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: 256 }, [S, S]);
      gpu.queue.submit([enc.finish()]);
      await buf.mapAsync(GPUMapMode.READ);
      const px = new Uint8Array(buf.getMappedRange());
      const c = [0, 0, 0];
      let alpha = 0;
      let weight = 0;
      for (let i = 0; i < px.length; i += 4) {
        const w = t.set === "leaf" ? px[i + 3] : 255;
        for (let k = 0; k < 3; k++) c[k] += linear[px[i + k]] * w;
        weight += w;
        alpha += px[i + 3] > 96 ? 1 : 0;
      }
      out.set(t.name, { color: c.map((x) => x / Math.max(1, weight)) as Vec3, alpha: alpha / (S * S) });
      buf.destroy();
      tex.destroy();
    } catch (e) {
      say(`no colour from ${t.name}:`, String(e));
    }
  }
  return out;
}

async function bake(q: BakeRequest) {
  const time: Record<string, number> = {};
  let last = performance.now();
  const lap = (name: string) => {
    const now = performance.now();
    time[name] = Math.round(now - last);
    say(`${name} ${(time[name] / 1000).toFixed(1)} s`);
    last = now;
  };
  const effort: Effort = { ...EFFORT, ...Object.fromEntries(Object.entries(q).filter(([k, v]) => k in EFFORT && v !== undefined)) };
  const base = new URL(q.scene, location.href).href;
  const [index, camera] = await Promise.all([
    fetch(`${base}scene.json`).then((r) => r.json() as Promise<SceneIndex>),
    fetch("/public/sect/stage/camera.json").then((r) => r.json() as Promise<{ frames: PathPoint[] }>),
  ]);
  const path = camera.frames.filter((f) => f.f >= q.from && f.f <= q.to && (f.f - q.from) % 4 === 0);
  const zero = { vertices: 0, tris: 0, clusters: 0, lights: 0, meshes: 0, instances: 0 };
  const packs: BakePack[] = await Promise.all(
    index.packs.filter((p) => !p.light).map(async (p) => ({ id: p.id, range: p.range, data: await decodePack(await unsqueeze(await (await fetch(base + p.file)).arrayBuffer()), zero, MeshoptDecoder as unknown as VertexDecoder) })),
  );
  lap("load");
  const moment = momentAt(q.skyAt);
  const own = await pageSky(q.skyAt);
  const sky = own ?? dawnSky(SKY_SIZE, moment.sunDir);
  const ground = levelSky(sky, SKY_SIZE, moment.sunDir);
  lap("sky");
  const gpu = await openGpu(true);
  if (!gpu) throw new Error("no WebGPU");
  gpu.device.onuncapturederror = (e) => console.error(e.error.message);
  const colors = await pictures(gpu, index, base);
  const paints = paintsOf(index.materials, colors, moment.wet[0]);
  lap("colours");
  const nearest = (p: ArrayLike<number>) => {
    let best = Infinity;
    let f = q.from;
    for (const c of path) {
      const d = (c.p[0] - p[0]) ** 2 + (c.p[1] - p[1]) ** 2 + (c.p[2] - p[2]) ** 2;
      if (d < best) {
        best = d;
        f = c.f;
      }
    }
    return { f, distance: Math.sqrt(best) };
  };
  const skip = q.skip ? new RegExp(q.skip) : null;
  const only = q.only ? new RegExp(q.only) : null;
  const scene = buildScene(packs, { reach: q.reach, sun: (p) => sunFor(path, p), care: (p) => Math.max(0.25, Math.min(1, 70 / nearest(p).distance)), frameAt: (p) => nearest(p).f, cloud: cloudSheet(), paints, only: only ? (pack) => only.test(pack) : undefined, skip: skip ? (pack, mesh) => skip.test(`${pack}:${mesh}`) : undefined });
  for (const n of scene.notes) say("note:", n);
  lap("tree");
  const baker = new Baker(gpu, scene, sky, effort);
  await baker.prepare();
  lap("upload");
  const spots = scene.spots.length / 12;

  if (!q.volumeOnly) {
    const sums = await baker.spots();
    lap("spots");
    const light = settleSpots(scene, sums, q.rounds);
    for (const [i, p] of packs.entries()) {
      if (only && !only.test(p.id)) continue;
      const v = new Uint32Array(p.data.vertices.buffer);
      const m = new Uint32Array(p.data.meshes.buffer);
      const own2 = scene.spotOf[i];
      const occlusion = new Uint8Array(own2.length);
      let came = 0;
      let found = 0;
      for (let k = 0; k < own2.length; k++) {
        // The packer keeps the occlusion the mesh came with beside its height, so a bake can always start over.
        // Both answer the same question, so the darker one counts and not their product.
        const given = (q.ownOnly ? 0 : v[k * 6 + 1] >>> 16) || 255;
        const mine = light.open[own2[k]] * 255;
        came += given / 255 / own2.length;
        found += mine / 255 / own2.length;
        occlusion[k] = Math.max(10, Math.min(255, Math.round(Math.min(mine, given) / 8) * 8));
      }
      const words = new Uint32Array(p.data.light.byteLength / 4);
      for (let o = 0; o < m.length; o += 44) {
        if (!(m[o + 13] & MESH.lit)) continue;
        const next = o + 44 < m.length ? m[o + 44 + 14] : own2.length;
        for (let k = m[o + 14]; k < next; k++) {
          const s = own2[k];
          const paint = paints[scene.materialOf[s]];
          // The page dims this light by the occlusion once more, so what it will take away is put on top here.
          const nook = paint.base.map((a) => nookLight(occlusion[k] / 255, a));
          const at = (m[o + 15] + k - m[o + 14]) * 2;
          words[at] = rgb9e5(light.sky[s * 3] / nook[0], light.sky[s * 3 + 1] / nook[1], light.sky[s * 3 + 2] / nook[2]);
          words[at + 1] = rgb9e5(light.sun[s * 3] / nook[0], light.sun[s * 3 + 1] / nook[1], light.sun[s * 3 + 2] / nook[2]);
        }
      }
      say(`${p.id}: open on average ${found.toFixed(2)}, came with ${came.toFixed(2)}`);
      await send(`${p.id}.occlusion`, occlusion);
      if (words.length) await send(`${p.id}.light`, words);
    }
    lap("write spots");
  }
  const grids = q.grids ?? GRIDS;
  const raw = await baker.probes(grids, (p) => sunFor(path, p));
  lap("probes");
  const probes = settleProbes(grids, raw);
  await send("volume", packProbes(probes.sky.level.length / 3, probes.sky, probes.sun));
  lap("write probes");
  await send(
    "report.json",
    JSON.stringify({
      grids,
      time,
      triangles: scene.triangles,
      spots,
      lit: scene.lit,
      probes: probes.sky.level.length / 3,
      buried: probes.buried,
      paths: baker.paths,
      cardMs: Math.round(baker.cardMs),
      sky: own ? "page" : "stand-in",
      ground,
      exposure: moment.exposure,
      skyLight: moment.skyLight,
      card: gpu.adapterName,
    }),
  );
  baker.dispose();
  gpu.device.destroy();
}

async function main() {
  const request = new URLSearchParams(location.search).get("q");
  if (request) await bake(JSON.parse(request) as BakeRequest);
  else {
    const gpu = await openGpu(true);
    if (!gpu) throw new Error("no WebGPU");
    gpu.device.onuncapturederror = (e) => console.error(e.error.message);
    await send("check.json", JSON.stringify(await runChecks(gpu)));
  }
  document.body.dataset.ready = "1";
}
main().catch((e) => {
  console.error(e);
  document.body.dataset.failed = String(e?.stack ?? e);
});
