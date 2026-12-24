/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, compute, layout } from "../gpu/make";
import type { Vec3 } from "../gpu/math";
import { packDirection, type BakeScene } from "./scene";
import { NEIGHBOURS, POINT_WORDS, PROBE_CODE, PROBE_WORDS, SKY_SIZE, SPOT_CODE } from "./trace.wgsl";
import type { ProbeGrid } from "./volume";

export interface Effort {
  /** Rays per spot that keeps its own light, and per probe. */
  samples: number;
  /** Rays per spot that only needs its enclosure. */
  enclosure: number;
  bounces: number;
  /** Milliseconds of card time per piece of work. Short, so that whatever else draws on this machine stays smooth. */
  slice: number;
}
export const EFFORT: Effort = { samples: 512, enclosure: 160, bounces: 4, slice: 14 };

/** Sums per spot: sky rgb, samples that counted, sun rgb, openness. */
export type SpotSums = Float32Array;
export interface ProbeSums {
  /** 32 numbers per probe, as in trace.wgsl.ts. */
  sums: Float32Array;
  sight: Float32Array;
}

/**
 * Samples per spot, also written into the spots. Where vertices stand close together they are smoothed over
 * their neighbours afterwards, so each needs fewer rays of its own.
 */
export function shareOut(scene: BakeScene, effort: Effort): Uint32Array {
  const s = scene.spots;
  const f = new Float32Array(s.buffer, s.byteOffset, s.length);
  const out = new Uint32Array(s.length / POINT_WORDS);
  for (let i = 0; i < out.length; i++) {
    const q = i * POINT_WORDS;
    const n = s[q + 6];
    let gap = 0;
    for (let e = s[q + 5]; e < s[q + 5] + n; e++) {
      const r = scene.pairs[e * 2] * POINT_WORDS;
      gap += Math.hypot(f[q] - f[r], f[q + 1] - f[r + 1], f[q + 2] - f[r + 2]) / n;
    }
    // Three tenths of the reach (0.45 m) is where a vertex stands alone.
    const part = (n ? Math.min(1, Math.max(1 / 8, (gap / (f[q + 8] * 0.3)) ** 2)) : 1) * f[q + 11];
    const all = i < scene.lit ? effort.samples : effort.enclosure;
    out[i] = Math.max(32, Math.ceil((all * part) / 16) * 16);
    s[q + 10] = out[i];
  }
  return out;
}

const C = 4; // GPUShaderStage.COMPUTE
const wait = (gpu: Gpu) => gpu.queue.onSubmittedWorkDone();

/** Rays a millisecond that any card worth baking on manages. */
const SLOWEST = 2500;

/** Runs the tracer on the card, in short pieces. */
export class Baker {
  /** Rays asked for so far, bounces and shadow rays not counted. */
  paths = 0;
  /** Time the card itself spent, milliseconds. */
  cardMs = 0;
  private job: GPUBuffer;
  private jobWords = new Uint32Array(16);
  private common: GPUBuffer[] = [];
  private lScene!: GPUBindGroupLayout;
  private gScene!: GPUBindGroup;
  private lSpots!: GPUBindGroupLayout;
  private lProbes!: GPUBindGroupLayout;
  private pipes!: Record<"gather" | "enclose" | "settle" | "probes" | "look", GPUComputePipeline>;

  constructor(private gpu: Gpu, private scene: BakeScene, private sky: Float32Array, private effort: Effort) {
    this.job = gpu.device.createBuffer({ label: "bake job", size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  private store(label: string, data: ArrayBufferView | number, extra = 0): GPUBuffer {
    const size = typeof data === "number" ? data : data.byteLength;
    const b = this.gpu.device.createBuffer({ label, size: Math.max(64, Math.ceil(size / 4) * 4), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | extra });
    if (typeof data !== "number" && data.byteLength) this.gpu.queue.writeBuffer(b, 0, data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
    return b;
  }

  async prepare() {
    const g = this.gpu;
    this.lScene = layout(g, { 0: "uniform", 1: "read", 2: "read", 3: "read", 4: "read", 5: "read" }, C, "traced scene");
    this.lSpots = layout(g, { 0: "read", 1: "read", 2: "write" }, C, "spots");
    this.lProbes = layout(g, { 0: "write", 1: "write", 2: "write" }, C, "probes");
    const s = [this.lScene, this.lSpots];
    const p = [this.lScene, this.lProbes];
    const [gather, enclose, settle, probes, look] = await Promise.all([
      compute(g, SPOT_CODE, s, "gather light", "gather"),
      compute(g, SPOT_CODE, s, "enclosure", "enclose"),
      compute(g, PROBE_CODE, p, "settle probes", "settle"),
      compute(g, PROBE_CODE, p, "gather probes", "gather"),
      compute(g, PROBE_CODE, p, "probe sight", "look"),
    ]);
    this.pipes = { gather, enclose, settle, probes, look };
    const sc = this.scene;
    if (this.sky.length !== SKY_SIZE * SKY_SIZE * 4) throw new Error("the sky picture has the wrong size");
    this.common = [this.store("tree", sc.nodes), this.store("traced triangles", sc.tris), this.store("places", sc.placed), this.store("paints", sc.paints), this.store("sky light", this.sky)];
    this.gScene = bind(g, this.lScene, { 0: this.job, 1: this.common[0], 2: this.common[1], 3: this.common[2], 4: this.common[3], 5: this.common[4] });
  }

  /**
   * Items `first`..`first + count`, `total` samples each (or as many as `wanted` says), cut into pieces the
   * card does in a few milliseconds. The size follows the card's own clock; waiting for the answer takes far
   * longer when a game is running, so a few pieces are always under way.
   */
  private async run(pipe: GPUComputePipeline, group: GPUBindGroup, first: number, count: number, total: number, more: { dim?: number[]; perItem?: number; wanted?: Uint32Array } = {}) {
    const g = this.gpu;
    const flying: Promise<void>[] = [];
    const each = more.perItem ?? 1;
    // Samples a millisecond. The best seen counts: a busy card only ever makes a piece look slower.
    let rate = 0;
    let samples = Math.min(total, 8);
    for (let done = 0; done < total; ) {
      const now = Math.min(samples, total - done);
      let passCost = 0;
      for (let at = 0; at < count; ) {
        const budget = rate ? rate * this.effort.slice : 1 << 15;
        let items = 0;
        let cost = 0;
        if (more.wanted) {
          while (at + items < count && items < 65535 * 64 && cost < budget) {
            cost += Math.min(now, Math.max(0, more.wanted[at + items] - done)) + 0.02;
            items++;
          }
        } else {
          items = Math.min(count - at, 65535 * 64, Math.max(64, Math.floor(budget / (now * each))));
          cost = items * now * each;
        }
        passCost += cost;
        this.jobWords.set([first + at, items, more.dim ? at : done, now, total, this.effort.bounces, this.scene.world, 0]);
        if (more.dim) this.jobWords.set(more.dim, 8);
        g.queue.writeBuffer(this.job, 0, this.jobWords);
        const clock = this.clocks.pop() ?? this.clock();
        const enc = g.device.createCommandEncoder({ label: "bake" });
        const p = enc.beginComputePass({ timestampWrites: clock && { querySet: clock.set, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } });
        p.setPipeline(pipe);
        p.setBindGroup(0, this.gScene);
        p.setBindGroup(1, group);
        p.dispatchWorkgroups(Math.ceil(items / 64));
        p.end();
        if (clock) {
          enc.resolveQuerySet(clock.set, 0, 2, clock.store, 0);
          enc.copyBufferToBuffer(clock.store, 0, clock.back, 0, 16);
        }
        g.queue.submit([enc.finish()]);
        const sent = performance.now();
        const landed = (clock ? clock.back.mapAsync(GPUMapMode.READ) : wait(g)).then(() => {
          let ms = performance.now() - sent;
          if (clock) {
            const t = new BigUint64Array(clock.back.getMappedRange());
            ms = Number(t[1] - t[0]) / 1e6;
            clock.back.unmap();
            this.clocks.push(clock);
          }
          this.cardMs += ms;
          // Never below SLOWEST: a piece so small that starting it takes longer than its rays only measures the starting, and
          // from there the pieces get smaller and smaller.
          rate = Math.max(SLOWEST, Math.min(rate ? rate * 2 : Infinity, Math.max(rate * 0.98, cost / Math.max(ms, 0.2))));
        });
        flying.push(landed);
        // The first pieces are measured one at a time; after that the card is kept busy.
        if (flying.length >= (rate ? 3 : 1)) await flying.shift();
        at += items;
        if (!more.perItem) this.paths += cost;
      }
      done += now;
      // Few spots leave the card idle between pieces: give each more samples.
      while (samples < 64 && rate * this.effort.slice >= passCost * 2) {
        samples *= 2;
        passCost *= 2;
      }
    }
    await Promise.all(flying);
  }

  private clocks: { set: GPUQuerySet; store: GPUBuffer; back: GPUBuffer }[] = [];
  private clock() {
    if (!this.gpu.has.timestamps) return undefined;
    const d = this.gpu.device;
    return {
      set: d.createQuerySet({ type: "timestamp", count: 2 }),
      store: d.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      back: d.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
    };
  }

  private async read(buffer: GPUBuffer, bytes: number): Promise<Float32Array> {
    const g = this.gpu;
    const out = new Float32Array(bytes / 4);
    const PART = 64 << 20;
    const stage = g.device.createBuffer({ size: Math.min(PART, bytes), usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    for (let o = 0; o < bytes; o += PART) {
      const n = Math.min(PART, bytes - o);
      const enc = g.device.createCommandEncoder();
      enc.copyBufferToBuffer(buffer, o, stage, 0, n);
      g.queue.submit([enc.finish()]);
      await stage.mapAsync(GPUMapMode.READ, 0, n);
      out.set(new Float32Array(stage.getMappedRange(0, n)), o / 4);
      stage.unmap();
    }
    stage.destroy();
    return out;
  }

  async spots(): Promise<SpotSums> {
    const s = this.scene;
    const count = s.spots.length / POINT_WORDS;
    const result = this.store("spot light", count * 32, GPUBufferUsage.COPY_SRC);
    const wanted = shareOut(s, this.effort);
    const spots = this.store("spots", s.spots);
    const pairs = this.store("spot pairs", s.pairs);
    const group = bind(this.gpu, this.lSpots, { 0: spots, 1: pairs, 2: result });
    if (s.lit) await this.run(this.pipes.gather, group, 0, s.lit, this.effort.samples, { wanted: wanted.subarray(0, s.lit) });
    if (count > s.lit) await this.run(this.pipes.enclose, group, s.lit, count - s.lit, this.effort.enclosure, { wanted: wanted.subarray(s.lit) });
    const out = await this.read(result, count * 32);
    for (const b of [result, spots, pairs]) b.destroy();
    return out;
  }

  async probes(grids: ProbeGrid[], sun: (p: ArrayLike<number>) => Vec3): Promise<ProbeSums> {
    const count = grids.reduce((n, g) => n + g.dim[0] * g.dim[1] * g.dim[2], 0);
    const words = new Uint32Array(count * PROBE_WORDS);
    const f = new Float32Array(words.buffer);
    let at = 0;
    grids.forEach((g, i) => {
      const cell = g.size.map((s, k) => s / g.dim[k]);
      for (let z = 0; z < g.dim[2]; z++)
        for (let y = 0; y < g.dim[1]; y++)
          for (let x = 0; x < g.dim[0]; x++, at++) {
            const p = [x, y, z].map((v, k) => g.min[k] + (v + 0.5) * cell[k]);
            f.set(p, at * PROBE_WORDS);
            words[at * PROBE_WORDS + 3] = packDirection(sun(p));
            f[at * PROBE_WORDS + 4] = Math.max(...cell);
            words[at * PROBE_WORDS + 5] = i;
          }
    });
    const probes = this.store("probes", words);
    const sums = this.store("probe light", count * 128, GPUBufferUsage.COPY_SRC);
    const sight = this.store("probe sight", count * NEIGHBOURS * 4, GPUBufferUsage.COPY_SRC);
    const group = bind(this.gpu, this.lProbes, { 0: probes, 1: sums, 2: sight });
    await this.run(this.pipes.settle, group, 0, count, 1, { perItem: 256 });
    let first = 0;
    for (const g of grids) {
      const n = g.dim[0] * g.dim[1] * g.dim[2];
      await this.run(this.pipes.look, group, first, n, 1, { perItem: 26, dim: [...g.dim, 0] });
      first += n;
    }
    await this.run(this.pipes.probes, group, 0, count, this.effort.samples);
    const out = { sums: await this.read(sums, count * 128), sight: await this.read(sight, count * NEIGHBOURS * 4) };
    for (const b of [probes, sums, sight]) b.destroy();
    return out;
  }

  dispose() {
    for (const b of [...this.common, this.job]) b.destroy();
  }
}
