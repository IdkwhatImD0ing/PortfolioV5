/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import type { Mat4 } from "../gpu/math";
import type { Timers } from "../gpu/timers";
import { bind, compute, layout, STORED, texture } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { BREATH, BREATH_MAP } from "../wgsl/breath";

/** From the world to that map: the lens's own matrix, a little wider. */
export function handMap(still: Mat4): number[] {
  return Array.from(still, (v, i) => (i % 4 < 2 ? v / BREATH_MAP.larger : v));
}

/** The pointer's breath as a map of the picture (wgsl/breath.ts). Costs nothing while the pointer rests. */
export class Breath {
  /** The swing, now and a picture ago (by turns), and the drift. */
  readonly swing: readonly [GPUTexture, GPUTexture];
  readonly drift: GPUTexture;
  /** Which of the two is the newest. */
  turn: 0 | 1 = 0;
  private pipe!: GPUComputePipeline;
  private groups: GPUBindGroup[] = [];

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer) {
    const map = (label: string) => texture(gpu, label, ...BREATH_MAP.size, "rgba16float", STORED);
    this.swing = [map("breath 0"), map("breath 1")];
    this.drift = map("breath, what floats");
  }
  async prepare() {
    const l = layout(this.gpu, { 0: "uniform", 1: "uniform", 2: "store:rgba16float", 3: "store:rgba16float" }, GPUShaderStage.COMPUTE, "breath");
    this.pipe = await compute(this.gpu, BREATH, [l], "breath");
    this.groups = this.swing.map((s) => bind(this.gpu, l, { 0: { buffer: this.views, size: viewBlock().size }, 1: this.env, 2: s, 3: this.drift }));
  }
  /** Lays it out anew, over the older of the two. */
  encode(enc: GPUCommandEncoder, timers: Timers) {
    this.turn = this.turn ? 0 : 1;
    const p = enc.beginComputePass({ label: "breath", timestampWrites: timers.pass("breath") });
    p.setPipeline(this.pipe);
    p.setBindGroup(0, this.groups[this.turn]);
    p.dispatchWorkgroups(BREATH_MAP.size[0] / 8, BREATH_MAP.size[1] / 8);
    p.end();
  }
  dispose() {
    for (const t of [...this.swing, this.drift]) t.destroy();
  }
}
