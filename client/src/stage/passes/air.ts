/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, compute, fullscreen, layout, seldom, STORED, texture, type Seldom } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { cloudMarch, CLOUD_RESOLVE, COMPOSE, MIST_FILL, MIST_SUM } from "../wgsl/air/march";
import { Atmosphere } from "./air/atmosphere";
import { CloudMaps } from "./air/clouds";
import { Dents } from "./air/dents";
import { Heaps } from "./air/heaps";
import { Pour } from "./air/pour";
import { HEIGHTS } from "./air/standin";
import type { FrameContext, Pass, Targets } from "./frame";

export interface AirQuality {
  /** Cells of the mist grid across, up and deep. */
  mist: [number, number, number];
  /** Cells of the falling cloud along the ridge, up and out. */
  pour: [number, number, number];
  /** Picture pixels per cloud pixel. */
  div: number;
  /** Most steps of a ray through the far cloud, and how fast they grow with distance. */
  steps: number;
  grain: number;
  /** Cells of the ring of heaped clouds round the horizon and up, and in how many slices it is drawn. */
  heaps: [number, number, number];
  /** Width of the sky map that mirrors read. */
  sky: number;
  /** Cells a side of the map of the cloud sea. It is laid out anew in small steps while the flight climbs, all of it at once. */
  land: number;
}
export const AIR: Record<"high" | "medium" | "low", AirQuality> = {
  high: { mist: [160, 90, 96], pour: [128, 112, 112], div: 2, steps: 96, grain: 0.011, heaps: [4096, 256, 64], sky: 256, land: 1536 },
  medium: { mist: [128, 72, 72], pour: [96, 84, 80], div: 2, steps: 64, grain: 0.018, heaps: [3072, 192, 64], sky: 128, land: 1024 },
  low: { mist: [80, 45, 48], pour: [64, 56, 64], div: 2, steps: 44, grain: 0.028, heaps: [2048, 128, 64], sky: 128, land: 768 },
};

/**
 * The mist grid for a picture of this shape: as many cells as on a wide one, but as wide as they are high. Stretched over an
 * upright phone the wide grid's cells were six pixels by thirty, and the cloud near by stood in stripes like a curtain.
 */
export function mistCells([x, y, z]: AirQuality["mist"], width: number, height: number): [number, number, number] {
  if (width >= height) return [x, y, z];
  const up = Math.sqrt((x * y * height) / width);
  const even = (n: number) => Math.max(8, Math.round(n / 4) * 4);
  return [even((x * y) / up), even(up), z];
}

const TURNS = [[0, 0], [1, 1], [1, 0], [0, 1]];

/** Sky, high cloud, moon, the cloud sea, the mist and its shafts of light. */
export class Air implements Pass {
  /** Octahedral sky with blurred mips. */
  readonly sky: GPUTexture;
  /** How high one must stand to see the sun, over rock (r) and over cloud (g). Read it with SUN_LOOKUP. */
  readonly cloudShade: GPUTexture;
  /** The stage's sun shadows. Set before the first resize. */
  shadow!: GPUTexture;
  /** The lamps the lighting pass reads, nearest first. Set before the first resize. */
  lamps!: GPUBuffer;
  /** The pointer's breath on what floats (passes/breath.ts). Set before the first resize. */
  breath!: GPUTexture;
  /** Folder of the scene, for the rock's height map. Set before `prepare`. */
  base = "/sect/stage/";
  moonUrl = "/sect/fx/moon.webp";

  private atmosphere: Atmosphere;
  private maps: CloudMaps;
  private pour: Pour;
  private heaps: Heaps;
  /** Furrows and hollows of the visitor's hand in the sea of cloud. */
  readonly dents: Dents;
  private clamp: GPUSampler;
  private wrap: GPUSampler;
  private compare: GPUSampler;
  private moon: GPUTexture;
  private job: GPUBuffer;
  private pipes!: { fill: GPUComputePipeline; sum: GPUComputePipeline; march: GPUComputePipeline; dented: Seldom<GPUComputePipeline>; resolve: GPUComputePipeline; compose: GPURenderPipeline };
  private l!: Record<"fill" | "sum" | "march" | "resolve" | "compose" | "clouds", GPUBindGroupLayout>;
  private mist: GPUTexture[] = [];
  private cells!: [number, number, number];
  private mistSum!: GPUTexture;
  private sized: GPUTexture[] = [];
  private gClouds!: GPUBindGroup;
  private gFill: GPUBindGroup[] = [];
  private gSum: GPUBindGroup[] = [];
  private gMarch!: GPUBindGroup;
  private gResolve: GPUBindGroup[] = [];
  private gCompose: GPUBindGroup[] = [];
  private grid: [number, number] = [1, 1];
  private targets?: Targets;
  private turn = 0;
  /** There are marks of a hand in the cloud: env.touched.z says the same to the shaders. */
  dented = false;
  private lit = "";
  private fresh = true;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, readonly quality: AirQuality = AIR.high) {
    const { device } = gpu;
    this.clamp = device.createSampler({ label: "clamp", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.wrap = device.createSampler({ label: "wrap", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" });
    this.compare = device.createSampler({ compare: "greater-equal", magFilter: "linear", minFilter: "linear" });
    this.atmosphere = new Atmosphere(gpu, env, quality.sky);
    this.maps = new CloudMaps(gpu, env, quality.land);
    this.pour = new Pour(gpu, views, env, quality.pour);
    this.dents = new Dents(gpu, views, env);
    this.heaps = new Heaps(gpu, [quality.heaps[0], quality.heaps[1]], quality.heaps[2]);
    this.sky = this.atmosphere.map;
    this.cloudShade = this.maps.reach;
    this.moon = texture(gpu, "moon", 1, 1, "rgba8unorm-srgb", GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST);
    gpu.queue.writeTexture({ texture: this.moon }, new Uint8Array([170, 166, 160, 255]), {}, [1, 1]);
    this.job = device.createBuffer({ label: "air job", size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.shape(16, 9);
  }

  /** Lays the mist grid out for a picture of this shape. True when it is another one: whoever reads it has to take it anew. */
  shape(width: number, height: number): boolean {
    const cells = mistCells(this.quality.mist, width, height);
    if (this.cells && cells.every((n, i) => n === this.cells[i])) return false;
    for (const t of [...this.mist, ...(this.mistSum ? [this.mistSum] : [])]) t.destroy();
    this.cells = cells;
    const volume = (label: string) => this.gpu.device.createTexture({ label, size: cells, dimension: "3d", format: "rgba16float", usage: STORED });
    this.mist = [volume("mist 0"), volume("mist 1")];
    this.mistSum = volume("mist added up");
    return true;
  }

  async prepare(gpu: Gpu) {
    const C = GPUShaderStage.COMPUTE;
    const F = GPUShaderStage.FRAGMENT;
    const u = "uniform" as const;
    const out = "store:rgba16float" as const;
    const at = "store:rgba32float" as const;
    this.l = {
      clouds: layout(gpu, { 0: "tex", 1: "tex", 2: "tex", 3: "tex-3d", 4: "tex", 5: "tex", 6: "sampler", 7: "sampler", 8: "tex" }, C | F, "clouds"),
      fill: layout(gpu, { 0: u, 1: u, 2: u, 3: "store3:rgba16float", 4: "tex-3d", 5: "depth-array", 6: "compare", 7: "read", 8: "tex" }, C, "mist"),
      sum: layout(gpu, { 0: u, 1: u, 2: "tex-3d", 3: "store3:rgba16float" }, C, "mist sum"),
      march: layout(gpu, { 0: u, 1: u, 2: u, 3: "depth", 4: out, 5: at, 6: "tex-3d", 7: "tex-3d" }, C, "cloud march"),
      resolve: layout(gpu, { 0: u, 1: u, 2: u, 3: "tex", 4: "tex-raw", 5: "tex", 6: "tex-raw", 7: "depth", 8: out, 9: at }, C, "cloud resolve"),
      compose: layout(gpu, { 0: u, 1: u, 2: u, 3: "depth", 4: "tex-3d", 5: "tex", 6: "tex-raw", 7: "tex", 8: "tex", 9: "tex", 10: "tex" }, F, "air"),
    };
    const over: GPUBlendState = { color: { srcFactor: "one", dstFactor: "src-alpha" }, alpha: { srcFactor: "zero", dstFactor: "one" } };
    const dented = seldom(gpu, () => compute(gpu, cloudMarch(true), [this.l.march, this.l.clouds], "cloud march, dented"));
    const [fill, sum, march, resolve, compose] = await Promise.all([
      compute(gpu, MIST_FILL, [this.l.fill, this.l.clouds], "mist"),
      compute(gpu, MIST_SUM, [this.l.sum], "mist sum"),
      compute(gpu, cloudMarch(false), [this.l.march, this.l.clouds], "cloud march"),
      compute(gpu, CLOUD_RESOLVE, [this.l.resolve, this.l.clouds], "cloud resolve"),
      fullscreen(gpu, COMPOSE, [this.l.compose, this.l.clouds], [{ format: "rgba16float", blend: over }], "air"),
      this.atmosphere.prepare(this.clamp),
      this.maps.prepare(this.clamp, this.wrap, this.readHeights()),
      this.pour.prepare(this.maps.rock, this.maps.noise, this.wrap, this.clamp, this.l.clouds),
      this.readMoon(),
      this.dents.prepare(),
      dented.ready,
      this.heaps.prepare(this.maps.noise, this.wrap),
    ]);
    this.pipes = { fill, sum, march, dented, resolve, compose };
    this.atmosphere.dress(this.maps.noise, this.moon, this.clamp, this.wrap);
    this.gClouds = bind(gpu, this.l.clouds, { 0: this.maps.top, 1: this.maps.open, 2: this.dents.map, 3: this.maps.noise, 4: this.maps.reach, 5: this.atmosphere.view, 6: this.wrap, 7: this.clamp, 8: this.atmosphere.glow });
  }

  /** The rock's height map if the scene has one: rows of u16 (see HEIGHTS), first the first stretch, then the later flight. */
  private async readHeights(): Promise<Float32Array<ArrayBuffer> | null> {
    try {
      const r = await fetch(new URL("height.bin", new URL(this.base, location.href)));
      let data = r.ok ? await r.arrayBuffer() : null;
      const head = new Uint8Array(data ?? new ArrayBuffer(2), 0, 2);
      if (data && head[0] === 0x1f && head[1] === 0x8b) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      const n = HEIGHTS.size ** 2;
      if (data?.byteLength !== n * 4) return null;
      const words = new Uint16Array(data);
      return Float32Array.from({ length: n * 2 }, (_, i) => words[(i >> 1) + (i & 1) * n] * HEIGHTS.step + HEIGHTS.base);
    } catch {
      return null;
    }
  }

  private async readMoon() {
    try {
      const r = await fetch(this.moonUrl);
      if (!r.ok) return;
      const picture = await createImageBitmap(await r.blob(), this.quality.sky < 256 ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: "high" } : {});
      const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT;
      const moon = texture(this.gpu, "moon", picture.width, picture.height, "rgba8unorm-srgb", usage);
      this.gpu.queue.copyExternalImageToTexture({ source: picture }, { texture: moon }, [picture.width, picture.height]);
      this.moon.destroy();
      this.moon = moon;
    } catch {
      // A plain disc does.
    }
  }

  resize(gpu: Gpu, t: Targets) {
    for (const x of this.sized) x.destroy();
    this.targets = t;
    this.fresh = true;
    const w = Math.ceil(t.width / this.quality.div);
    const h = Math.ceil(t.height / this.quality.div);
    this.grid = [w, h];
    const [tw, th] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const traced = texture(gpu, "cloud traced", tw, th, "rgba16float", STORED);
    const tracedAt = texture(gpu, "cloud traced at", tw, th, "rgba32float", STORED);
    const cloud = [0, 1].map((i) => texture(gpu, `cloud ${i}`, w, h, "rgba16float", STORED));
    const cloudAt = [0, 1].map((i) => texture(gpu, `cloud at ${i}`, w, h, "rgba32float", STORED));
    this.sized = [traced, tracedAt, ...cloud, ...cloudAt];
    const view = { buffer: this.views, size: viewBlock().size };
    const head = { 0: view, 1: this.env };
    const flip = [0, 1];
    this.gFill = flip.map((i) => bind(gpu, this.l.fill, { ...head, 2: this.job, 3: this.mist[i], 4: this.mist[1 - i], 5: this.shadow.createView({ dimension: "2d-array" }), 6: this.compare, 7: this.lamps, 8: this.breath }));
    this.gSum = flip.map((i) => bind(gpu, this.l.sum, { ...head, 2: this.mist[i], 3: this.mistSum }));
    this.gMarch = bind(gpu, this.l.march, { ...head, 2: this.job, 3: t.depth, 4: traced, 5: tracedAt, 6: this.pour.cloud, 7: this.pour.light });
    this.gResolve = flip.map((i) => bind(gpu, this.l.resolve, { ...head, 2: this.job, 3: traced, 4: tracedAt, 5: cloud[1 - i], 6: cloudAt[1 - i], 7: t.depth, 8: cloud[i], 9: cloudAt[i] }));
    this.gCompose = flip.flatMap((i) =>
      this.heaps.pairs().map(([a, b]) => bind(gpu, this.l.compose, { ...head, 2: this.job, 3: t.depth, 4: this.mistSum, 5: cloud[i], 6: cloudAt[i], 7: this.atmosphere.through, 8: this.moon, 9: a, 10: b })),
    );
  }

  /** Before lighting: the sky picture that reflections read and how far down the sun reaches. Skipped while the sun stands still. */
  encodeSky(ctx: FrameContext) {
    const m = ctx.moment;
    const key = [...m.sunDir, m.exposure, ...m.sunLight, ...m.skyLight, ...m.air, ...m.moonAir, ...m.dayDir, ...m.moonDir, m.moonPart].map((v) => v.toPrecision(6)).join();
    const p = ctx.enc.beginComputePass({ label: "sky", timestampWrites: ctx.timers.pass("sky") });
    const { laid, rock } = this.maps.settle(p, ctx.at);
    if (rock) this.pour.settle(p);
    if (laid || key !== this.lit) {
      this.atmosphere.encode(p);
      this.maps.light(p);
      this.lit = key;
    }
    p.end();
  }

  /** After lighting: sky behind, cloud and mist in front. */
  encode(ctx: FrameContext) {
    const { enc, timers, gpu, index } = ctx;
    const q = this.quality;
    const i = (this.turn = 1 - this.turn);
    const keep = this.fresh || ctx.cut ? 0 : 0.9;
    this.fresh = false;
    this.heaps.encode(ctx);
    const { height, outHeight } = this.targets!;
    gpu.queue.writeBuffer(this.job, 0, new Float32Array([...TURNS[index % 4], q.div, keep, q.steps, q.grain, ...this.heaps.shown(ctx.seconds), height / outHeight]));
    const run = (name: string, jobs: [GPUComputePipeline, GPUBindGroup, number, number, number][]) => {
      const p = enc.beginComputePass({ label: name, timestampWrites: timers.pass(name) });
      p.setBindGroup(1, this.gClouds);
      for (const [pipe, group, x, y, z] of jobs) {
        p.setPipeline(pipe);
        p.setBindGroup(0, group);
        p.dispatchWorkgroups(x, y, z);
      }
      p.end();
    };
    const [mx, my, mz] = this.cells;
    const [w, h] = this.grid;
    if (this.dented) this.dents.encode(ctx);
    const p0 = enc.beginComputePass({ label: "pour", timestampWrites: timers.pass("pour") });
    p0.setBindGroup(1, this.gClouds);
    this.pour.encode(p0);
    p0.end();
    run("mist", [
      [this.pipes.fill, this.gFill[i], Math.ceil(mx / 8), Math.ceil(my / 8), Math.ceil(mz / 4)],
      [this.pipes.sum, this.gSum[i], Math.ceil(mx / 8), Math.ceil(my / 8), 1],
    ]);
    run("cloud march", [[(this.dented && this.pipes.dented.get()) || this.pipes.march, this.gMarch, Math.ceil(w / 16), Math.ceil(h / 16), 1]]);
    run("cloud resolve", [[this.pipes.resolve, this.gResolve[i], Math.ceil(w / 8), Math.ceil(h / 8), 1]]);
    const p = enc.beginRenderPass({ label: "air", colorAttachments: [{ view: this.targets!.hdr.createView(), loadOp: "load", storeOp: "store" }], timestampWrites: timers.pass("air") });
    p.setPipeline(this.pipes.compose);
    p.setBindGroup(0, this.gCompose[i * 3 + this.heaps.turn]);
    p.setBindGroup(1, this.gClouds);
    p.draw(3);
    p.end();
  }

  dispose() {
    this.atmosphere.dispose();
    this.maps.dispose();
    this.pour.dispose();
    this.dents.dispose();
    this.heaps.dispose();
    for (const t of [...this.sized, ...this.mist, this.mistSum, this.moon]) t.destroy();
    this.job.destroy();
  }
}
