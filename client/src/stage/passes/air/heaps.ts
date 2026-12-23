/// <reference types="@webgpu/types" />
import type { Gpu } from "../../gpu/device";
import { bind, compute, layout, STORED, texture } from "../../gpu/make";
import { dot, type Vec3 } from "../../gpu/math";
import { HEAP_DRAW } from "../../wgsl/air/heaps";
import type { FrameContext } from "../frame";

/** What one make of the ring is drawn for: it stays the same from its first slice to its last. */
interface Shot {
  sun: Vec3;
  lot: number;
  /** How far they part before the sun, so that one sees it rise and set. */
  parted: number;
  seconds: number;
}
/** Most slices a picture draws while the light goes fast. */
const MOST = 3;

/**
 * Whose turn it is. There are three rings: while one is drawn, a slice at a time, the last two are shown and the older passes
 * into the newer, so nothing ever switches.
 */
export class Round {
  /** Which of the three is the older one shown. The next is the newer, the one after that is in work. */
  turn = 0;
  /** Slices the ring in work has, and the one it began with. */
  drawn = 0;
  private first = 0;
  /**
   * After a jump no ring is good. 0: the newer one is in work and shown alone. 1: it has become the older and is still shown
   * alone, the next is in work. 2: from then on two are shown and the third is in work.
   */
  stage: 0 | 1 | 2 = 0;
  constructor(readonly slices: number) {}

  /** The one in work. */
  get work() {
    return (this.turn + (this.stage === 2 ? 2 : 1)) % 3;
  }
  /** The newer one's part in what is shown, 0 to 1. */
  get share() {
    return [1, 0, this.drawn / this.slices][this.stage];
  }
  /** All anew, from this slice on (it may lie before the first or after the last: they go round). */
  jump(first: number) {
    this.stage = 0;
    this.drawn = 0;
    this.first = ((first % this.slices) + this.slices) % this.slices;
  }
  /** The next slices to draw, and into which ring. */
  take(count: number) {
    const slices = { ring: this.work, from: (this.first + this.drawn) % this.slices, count: Math.min(count, this.slices - this.drawn) };
    this.drawn += slices.count;
    if (this.drawn === this.slices) {
      this.drawn = 0;
      if (this.stage !== 1) this.turn = (this.turn + 1) % 3;
      this.stage = this.stage === 0 ? 1 : 2;
    }
    return slices;
  }
}

/** Where in their drift the clouds are when the page opens, seconds: with the gate's opening clear, seen from the first picture. */
export const HEAPS_FROM = 300;

/**
 * The ring of heaped clouds round the horizon (wgsl/air/heaps.ts), drawn a slice at a time. After a jump what is in sight is
 * drawn at once and the rest of the round in the next pictures.
 */
export class Heaps {
  private rings: GPUTexture[];
  private job: GPUBuffer;
  private pipe!: GPUComputePipeline;
  private groups: GPUBindGroup[] = [];
  private round: Round;
  private shots: Shot[] = [];

  /** `size`: cells round the horizon and up. `slices`: into how many the round is cut. */
  constructor(private gpu: Gpu, private size: readonly [number, number], slices: number) {
    this.round = new Round(slices);
    this.rings = [0, 1, 2].map((i) => texture(gpu, `heaped clouds ${i}`, size[0], size[1], "rgba16float", STORED));
    this.job = gpu.device.createBuffer({ label: "heaped clouds", size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }
  async prepare(noise: GPUTexture, wrap: GPUSampler) {
    const l = layout(this.gpu, { 0: "uniform", 1: "tex-3d", 2: "sampler", 3: "store:rgba16float" }, GPUShaderStage.COMPUTE, "heaped clouds");
    this.pipe = await compute(this.gpu, HEAP_DRAW, [l], "heaped clouds");
    this.groups = this.rings.map((r) => bind(this.gpu, l, { 0: this.job, 1: noise, 2: wrap, 3: r }));
  }

  /** The older and the newer ring for each turn. */
  pairs = () => [0, 1, 2].map((i) => [this.rings[i], this.rings[(i + 1) % 3]] as const);
  /** Which of these pairs is shown. */
  get turn() {
    return this.round.turn;
  }
  /** Seconds since each of the two shown was drawn, and the part of the newer one. */
  shown(seconds: number): [number, number, number] {
    const { turn, share } = this.round;
    return [seconds - this.shots[turn].seconds, seconds - this.shots[(turn + 1) % 3].seconds, share];
  }

  encode({ enc, timers, index, jump, moment, seconds, sight }: FrameContext) {
    const { round } = this;
    const parted = Math.min(1, Math.max(0, 1 + moment.dayDir[1] * 25));
    const now: Shot = { sun: moment.sunDir, lot: moment.heaps, parted, seconds };
    let count = MOST;
    if (jump || !this.shots.length) {
      const slice = (2 * Math.PI) / round.slices;
      this.shots = [now, now, now];
      round.jump(Math.floor((sight.turn - sight.half) / slice) - 1);
      count = Math.ceil((2 * sight.half) / slice) + 3;
    } else {
      if (round.drawn === 0) this.shots[round.work] = now;
      if (round.stage !== 0) {
        // The faster the light goes over them, the sooner they are drawn anew. While it stands nearly still every second picture
        // does: only their drift has to be caught up with.
        const { sun, lot } = this.shots[round.work];
        const behind = Math.acos(Math.min(1, dot(now.sun, sun))) / 0.03 + Math.abs(now.lot - lot) / 0.02;
        if (behind < 0.3 && index % 2) return;
        count = Math.min(1 + Math.floor(behind), MOST);
      }
    }
    const next = round.take(count);
    const shot = this.shots[next.ring];
    const wide = this.size[0] / round.slices;
    this.gpu.queue.writeBuffer(this.job, 0, new Float32Array([...shot.sun, shot.lot, shot.seconds + HEAPS_FROM, next.from * wide, shot.parted, 0]));
    const p = enc.beginComputePass({ label: "heaped clouds", timestampWrites: timers.pass("heaped clouds") });
    p.setPipeline(this.pipe);
    p.setBindGroup(0, this.groups[next.ring]);
    p.dispatchWorkgroups((next.count * wide) / 8, this.size[1] / 8);
    p.end();
  }

  dispose() {
    for (const r of this.rings) r.destroy();
    this.job.destroy();
  }
}
