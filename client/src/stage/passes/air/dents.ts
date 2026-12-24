/// <reference types="@webgpu/types" />
import type { Gpu } from "../../gpu/device";
import { bind, compute, layout, seldom, STORED, texture, type Seldom } from "../../gpu/make";
import type { Vec3 } from "../../gpu/math";
import { viewBlock } from "../../geo/layout";
import { DENTS, DENT_MAP, FURROW_ROW, FURROW_S, FURROWS } from "../../wgsl/air/dents";
import { HAND, Stroke, type Stretch } from "../../wgsl/touch";
import type { FrameContext } from "../frame";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Half the width of a hand over the sea, metres: as on everything else, but never so small that the cloud's own lumps hide it. */
export const furrowWide = (far: number) => clamp(far * HAND, 7, 62);

/** One stretch of the pointer's way over the sea as the card reads it (struct Furrow). */
export function furrowRow(r: Stretch): number[] {
  const mid = r.from.map((v, i) => (v + r.to[i]) / 2 - r.eye[i]);
  const far = Math.hypot(...mid);
  const flat = Math.hypot(mid[0], mid[2]) || 1;
  const wide = furrowWide(far);
  return [r.from[0], r.from[2], r.to[0], r.to[2], r.since, r.second, wide, clamp(wide * 0.75, 9, 34), mid[0] / flat, mid[2] / flat, clamp((0.6 * far) / Math.max(-mid[1], 1), 1, 3), 0];
}

/** The hand's marks in the sea of cloud, laid out as a map while there are any. */
export class Dents {
  readonly map: GPUTexture;
  private way = new Stroke(FURROWS, FURROW_S);
  private data = new Float32Array(4 + FURROWS * FURROW_ROW);
  private job: GPUBuffer;
  private pipe!: Seldom<GPUComputePipeline>;
  private group!: GPUBindGroup;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer) {
    this.map = texture(gpu, "dents in the cloud", ...DENT_MAP.size, "rgba16float", STORED);
    this.job = gpu.device.createBuffer({ label: "dents", size: this.data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }
  async prepare() {
    const l = layout(this.gpu, { 0: "uniform", 1: "uniform", 2: "uniform", 3: "store:rgba16float" }, GPUShaderStage.COMPUTE, "dents");
    this.pipe = seldom(this.gpu, () => compute(this.gpu, DENTS, [l], "dents"));
    this.group = bind(this.gpu, l, { 0: { buffer: this.views, size: viewBlock().size }, 1: this.env, 2: this.job, 3: this.map });
    await this.pipe.ready;
  }

  /** The pointer is over this place of the sea, seen from `eye`. */
  draw(at: Vec3, eye: Vec3, second: number) {
    const wide = furrowWide(Math.hypot(...at.map((v, i) => v - eye[i])));
    this.way.add(at, second, eye, wide * 0.4, wide * 14);
  }
  /** How high the sea lies where the newest of it is, or null when all of it is over. Call once a picture, before `encode`. */
  settle(second: number): number | null {
    return this.way.settle(second).at(-1)?.to[1] ?? null;
  }
  encode({ enc, timers }: FrameContext) {
    const pipe = this.pipe.get();
    if (!pipe) return;
    const { rows } = this.way;
    this.data[0] = rows.length;
    rows.forEach((r, i) => this.data.set(furrowRow(r), 4 + i * FURROW_ROW));
    this.gpu.queue.writeBuffer(this.job, 0, this.data);
    const p = enc.beginComputePass({ label: "dents", timestampWrites: timers.pass("dents") });
    p.setPipeline(pipe);
    p.setBindGroup(0, this.group);
    p.dispatchWorkgroups(DENT_MAP.size[0] / 8, DENT_MAP.size[1] / 8);
    p.end();
  }
  dispose() {
    this.map.destroy();
    this.job.destroy();
  }
}
