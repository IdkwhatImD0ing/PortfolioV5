/// <reference types="@webgpu/types" />
import type { Gpu } from "../../gpu/device";
import { bind, compute, layout, STORED, texture } from "../../gpu/make";
import { viewBlock } from "../../geo/layout";
import { POUR_BED, POUR_FILL, POUR_LIGHT, POUR_SHAPE } from "../../wgsl/air/pour";

const C = 4; // GPUShaderStage.COMPUTE
const BED = 128;
const SHAPE: [number, number, number] = [64, 56, 56];

/** The cloud that falls over the ridge, as a volume: how thick it is everywhere in its box, and what light gets there. */
export class Pour {
  /** Metres under the lumpy surface (below 0 outside), extinction at the core. */
  readonly cloud: GPUTexture;
  /** Depth of shade towards the sun, the sky behind and the sky ahead: e to the minus of it is the light that gets there. */
  readonly light: GPUTexture;
  private bed: GPUTexture;
  private shape: GPUTexture;
  private pipes!: Record<"bed" | "shape" | "fill" | "light", GPUComputePipeline>;
  private gBed!: GPUBindGroup;
  private gShape!: GPUBindGroup;
  private gFill!: GPUBindGroup;
  private gLight!: GPUBindGroup;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, readonly cells: [number, number, number]) {
    const volume = (label: string, size: [number, number, number]) => gpu.device.createTexture({ label, size, dimension: "3d", format: "rgba16float", usage: STORED });
    this.cloud = volume("pour", cells);
    this.light = volume("light in the pour", cells);
    this.shape = volume("bed of the pour, distance", SHAPE);
    this.bed = texture(gpu, "bed of the pour", BED, BED, "rgba16float", STORED);
  }

  async prepare(rock: GPUTexture, noise: GPUTexture, wrap: GPUSampler, clamp: GPUSampler, clouds: GPUBindGroupLayout) {
    const { gpu } = this;
    const u = "uniform" as const;
    const out = "store3:rgba16float" as const;
    const lBed = layout(gpu, { 0: "tex-raw", 1: "tex-3d", 2: "sampler", 3: "store:rgba16float" }, C);
    const lShape = layout(gpu, { 0: "tex", 1: "sampler", 2: out }, C);
    const lFill = layout(gpu, { 0: u, 1: u, 2: "tex-3d", 3: out }, C);
    const [bed, shape, fill, light] = await Promise.all([
      compute(gpu, POUR_BED, [lBed], "bed of the pour"),
      compute(gpu, POUR_SHAPE, [lShape], "bed of the pour, distance"),
      compute(gpu, POUR_FILL, [lFill, clouds], "pour"),
      compute(gpu, POUR_LIGHT, [lFill, clouds], "light in the pour"),
    ]);
    this.pipes = { bed, shape, fill, light };
    this.gBed = bind(gpu, lBed, { 0: rock, 1: noise, 2: wrap, 3: this.bed });
    this.gShape = bind(gpu, lShape, { 0: this.bed, 1: clamp, 2: this.shape });
    const head = { 0: { buffer: this.views, size: viewBlock().size }, 1: this.env };
    this.gFill = bind(gpu, lFill, { ...head, 2: this.shape, 3: this.cloud });
    this.gLight = bind(gpu, lFill, { ...head, 2: this.cloud, 3: this.light });
  }

  /** The rock changed (or this is the first time): where the cloud can run. */
  settle(p: GPUComputePassEncoder) {
    p.setPipeline(this.pipes.bed);
    p.setBindGroup(0, this.gBed);
    p.dispatchWorkgroups(BED / 8, BED / 8);
    p.setPipeline(this.pipes.shape);
    p.setBindGroup(0, this.gShape);
    p.dispatchWorkgroups(SHAPE[0] / 4, SHAPE[1] / 4, SHAPE[2] / 4);
  }

  /** Moves the cloud on. Group 1 holds the cloud maps. */
  encode(p: GPUComputePassEncoder) {
    const [x, y, z] = this.cells;
    for (const [pipe, group] of [[this.pipes.fill, this.gFill], [this.pipes.light, this.gLight]] as const) {
      p.setPipeline(pipe);
      p.setBindGroup(0, group);
      p.dispatchWorkgroups(x / 4, y / 4, z / 4);
    }
  }

  dispose() {
    for (const t of [this.cloud, this.light, this.shape, this.bed]) t.destroy();
  }
}
