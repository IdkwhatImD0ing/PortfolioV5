/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import type { Timers } from "../gpu/timers";
import { bind, compute, layout } from "../gpu/make";
import { defineUniforms } from "../gpu/uniforms";
import type { Vec3 } from "../gpu/math";
import type { DecodedPack } from "../pack/pack";
import { blockOf, CLOTH_ROOM, CLOTHS, gridOf, MAX_CLOTHS, stepsFor, wakesAt, type ClothKind } from "../scene/cloths";
import { MOVERS, moverRows } from "../scene/movers";
import { CLOTH, CLOTH_HEAD, JOB_BYTES, SIM_FIELDS } from "../wgsl/cloth";
import type { Touches } from "../wgsl/touch";

/** Three rows of four. */
type Rows = ArrayLike<number>;

interface Hanging {
  kind: ClothKind;
  number: number;
  wide: number;
  long: number;
  /** Its plan where the pack puts it, and the mover that carries it (-1 for none). */
  rest: Rows;
  mover: number;
  /** How far off its post's middle it is tied, 0 where there is none; and 1, or -1 where it hangs turned round on its arm. */
  post: number;
  turned: number;
  grid: [number, number];
  first: number;
  /** Its plan when it was last worked out. */
  last: Rows | null;
  awake: boolean;
  /** Far off, but the wave of a tap has reached it: it moves until this second. */
  stirred: number;
}

/** A cloth that has never hung gets this much time before it is seen, in this many steps, and so many of them at once. */
const FIRST_S = 2.4;
const FIRST_STEPS = 720;
const FIRST_AT_ONCE = 10;
/** After a jump on the map the ones near get so much time to come into the wind that blows now. */
const JUMP_S = 0.8;
const JUMP_STEPS = 240;
/** A far cloth that a wave has struck gets so long to come to rest again. */
const SETTLE_S = 4;

const carried = (m: Rows, i: Rows): number[] => {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push(m[r * 4] * i[c] + m[r * 4 + 1] * i[4 + c] + m[r * 4 + 2] * i[8 + c] + (c === 3 ? m[r * 4 + 3] : 0));
  return out;
};

export interface ClothLook {
  eye: Vec3;
  seconds: number;
  /** Seconds since the last picture. */
  dt: number;
  /** Direction xz, strength. */
  wind: readonly [number, number, number];
  jump: boolean;
  calm: boolean;
  /** Steps a second, and how far off cloth still moves (1 as far as one sees it). */
  rate: number;
  share: number;
  /** What the visitor does, and the same as rows for the card. */
  touches: Touches;
  touch: ReturnType<Touches["rows"]>;
}

/** Banners, flags and ribbons as cloth: one short run on the card before anything is drawn (wgsl/cloth.ts). */
export class Cloth {
  /** Where every cloth's points are. The surface shaders read it (HUNG). */
  readonly points: GPUBuffer;
  /** How many cloths the last picture moved, for the lab. */
  moved = 0;
  private hanging: Hanging[] = [];
  private fresh: Hanging[] = [];
  private used = CLOTH_HEAD;
  private jobs: GPUBuffer;
  private sim: GPUBuffer;
  private simData = defineUniforms("Sim", SIM_FIELDS);
  private pipe!: GPUComputePipeline;
  private group!: GPUBindGroup;
  private data = new ArrayBuffer(JOB_BYTES * MAX_CLOTHS);
  private f = new Float32Array(this.data);
  private u = new Uint32Array(this.data);

  constructor(private gpu: Gpu) {
    const { device } = gpu;
    const store = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    this.points = device.createBuffer({ label: "cloth", size: (CLOTH_HEAD + CLOTH_ROOM) * 16, usage: store | GPUBufferUsage.COPY_SRC });
    this.jobs = device.createBuffer({ label: "cloth jobs", size: this.data.byteLength, usage: store });
    this.sim = device.createBuffer({ label: "cloth wind", size: this.simData.size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  async prepare() {
    const l = layout(this.gpu, { 0: "uniform", 1: "read", 2: "write" }, GPUShaderStage.COMPUTE, "cloth");
    this.pipe = await compute(this.gpu, CLOTH, [l], "cloth");
    this.group = bind(this.gpu, l, { 0: this.sim, 1: this.jobs, 2: this.points });
  }

  /** A pack has arrived: takes in what hangs in it (scripts/stage/cloth.mjs has numbered it). `meshes`: where its meshes begin on the card. */
  hang(pack: DecodedPack, meshes: number) {
    const [m, i] = [pack.meshes, pack.instances].map((x) => new Uint32Array(x.buffer, x.byteOffset, x.byteLength >> 2));
    const [mf, f] = [m, i].map((x) => new Float32Array(x.buffer, x.byteOffset, x.length));
    for (let o = 0; o < i.length; o += 20) {
      const number = (i[o + 13] >>> 8) - 1;
      const mesh = (i[o + 12] - meshes) * 44;
      // What is sewn on a cloth has its number too, but no kind of its own.
      const kind = CLOTHS[mf[mesh + 18] - 1];
      if (number < 0 || number >= MAX_CLOTHS || !kind || this.hanging.some((h) => h.number === number)) continue;
      const [wide, long] = [mf[mesh + 16], mf[mesh + 17]];
      const grid = gridOf(kind, long * f[o + 17]);
      const first = this.used;
      const room = blockOf(grid).size;
      if (first + room > CLOTH_HEAD + CLOTH_ROOM) throw new Error("no room for more cloth (scene/cloths.ts CLOTH_ROOM)");
      this.used += room;
      const h: Hanging = { kind, number, wide, long, rest: Array.from(f.subarray(o, o + 12)), mover: f[o + 19] - 1, post: kind.post ? f[o + 16] : 0, turned: f[o + 16] < 0 ? -1 : 1, grid, first, last: null, awake: false, stirred: -1 };
      this.hanging.push(h);
      this.fresh.push(h);
      this.gpu.queue.writeBuffer(this.points, number * 16, new Float32Array([first, grid[0], grid[1], 0]));
    }
  }

  encode(enc: GPUCommandEncoder, timers: Timers, look: ClothLook) {
    const { eye, seconds, dt, wind, jump, calm, touch } = look;
    let jobs = 0;
    const add = (h: Hanging, how: 0 | 1 | 2, count: number, step: number) => {
      const now = h.mover < 0 ? h.rest : carried(moverRows(MOVERS[h.mover], seconds), h.rest);
      const { f, u } = this;
      const o = (jobs++ * JOB_BYTES) / 4;
      const size = Math.hypot(now[0], now[4], now[8]);
      const { kind } = h;
      const half = (h.wide / 2) * kind.gather;
      f.set(now, o);
      f.set(h.last ?? now, o + 12);
      f.set([h.wide, h.long, size, kind.weight], o + 24);
      u.set([h.grid[0], h.grid[1], h.first, h.number], o + 28);
      f.set([kind.tied, kind.gather, kind.end ?? 1, kind.open], o + 32);
      const pole = h.post ? { x: 0, z: -h.post, thick: h.post, beside: false } : kind.pole;
      f.set([pole ? (pole.beside ? -half - pole.x : pole.x) * h.turned : 0, (pole?.z ?? 0) * h.turned, pole?.thick ?? 0, kind.ground ? now[7] - kind.ground : -1e6], o + 36);
      f.set([seconds - count * step, step, count, how], o + 40);
      h.last = now;
    };
    // New ones first, a few a picture: each is given time to come to hang while nobody has seen it yet.
    const first = this.fresh.splice(0, jump ? MAX_CLOTHS : FIRST_AT_ONCE);
    for (const h of first) add(h, 1, FIRST_STEPS, FIRST_S / FIRST_STEPS);
    const steps = stepsFor(dt, look.rate);
    this.moved = 0;
    for (const h of this.hanging) {
      if (!h.last || first.includes(h)) continue;
      const near = Math.hypot(h.rest[3] - eye[0], h.rest[7] - eye[1], h.rest[11] - eye[2]) < wakesAt(h.long, look.share) || this.struck(h, look);
      if (near) this.moved++;
      if (near && jump) add(h, 2, JUMP_STEPS, JUMP_S / JUMP_STEPS);
      else if (near && steps.count) add(h, h.awake ? 0 : 2, steps.count, steps.step);
      // It stands from now on: once more, so that it has not moved since the last picture either.
      else if (h.awake) add(h, 0, 0, 0);
      h.awake = near && (steps.count > 0 || jump);
    }
    if (!jobs) return;
    const { queue } = this.gpu;
    this.simData.set({ wind: [...wind, seconds], calm: [calm ? 1 : 0, 0, 0, 0], ...touch });
    queue.writeBuffer(this.sim, 0, this.simData.data);
    queue.writeBuffer(this.jobs, 0, this.data, 0, jobs * JOB_BYTES);
    const p = enc.beginComputePass({ label: "cloth", timestampWrites: timers.pass("cloth") });
    p.setPipeline(this.pipe);
    p.setBindGroup(0, this.group);
    p.dispatchWorkgroups(jobs);
    p.end();
  }

  /** The visitor's wind is on it, or has been lately. */
  private struck(h: Hanging, { touch, touches, seconds }: ClothLook): boolean {
    if (touch.touched[0] + touch.touched[1] > 0) {
      const size = Math.hypot(h.rest[0], h.rest[4], h.rest[8]);
      const middle: Vec3 = [h.rest[3], h.rest[7] - (h.long * size) / 2, h.rest[11]];
      if (touches.reaches(middle, (h.long * size) / 2, seconds)) h.stirred = seconds + SETTLE_S;
    }
    return seconds < h.stirred;
  }

  /** For the lab: the places of a cloth's points from its origin, how fast they are, and how much its threads have given (1 = nothing). */
  async measure() {
    const { device, queue } = this.gpu;
    const bytes = this.used * 16;
    const copy = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder();
    enc.copyBufferToBuffer(this.points, 0, copy, 0, bytes);
    queue.submit([enc.finish()]);
    await copy.mapAsync(GPUMapMode.READ);
    const d = new Float32Array(copy.getMappedRange().slice(0));
    copy.destroy();
    return this.hanging
      .filter((h) => h.awake)
      .map((h) => {
        const [nx, ny] = h.grid;
        const size = Math.hypot(h.rest[0], h.rest[4], h.rest[8]);
        const block = blockOf(h.grid);
        const at = (i: number, j: number) => (h.first + (j + 1) * (nx + 2) + i + 1) * 4;
        let longest = 0;
        let sum = 0;
        let fastest = 0;
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const v = (h.first + block.speed + j * nx + i) * 4;
            fastest = Math.max(fastest, Math.hypot(d[v], d[v + 1], d[v + 2]));
            if (j === 0) continue;
            const [a, b] = [at(i, j - 1), at(i, j)];
            const part = Math.hypot(d[a] - d[b], d[a + 1] - d[b + 1], d[a + 2] - d[b + 2]) / ((h.long * size) / (ny - 1));
            longest = Math.max(longest, part);
            sum += part;
          }
        const [top, hem] = [at(nx >> 1, 0), at(nx >> 1, ny - 1)];
        const out = Math.hypot(d[hem] - d[top], d[hem + 2] - d[top + 2]);
        const lean = (Math.atan2(out, d[top + 1] - d[hem + 1]) * 180) / Math.PI;
        const wind = d[(MAX_CLOTHS + h.number) * 4 + 1];
        return { name: h.kind.name, number: h.number, wind, lean, fastest, mean: sum / ((ny - 1) * nx), longest };
      });
  }

  dispose() {
    for (const b of [this.points, this.jobs, this.sim]) b.destroy();
  }
}
