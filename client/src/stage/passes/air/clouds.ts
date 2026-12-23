/// <reference types="@webgpu/types" />
import type { Gpu } from "../../gpu/device";
import { bind, compute, layout, STORED, texture } from "../../gpu/make";
import * as Layout from "../../scene/layout";
import { CLOUD_NOISE, CLOUD_PLACE, CLOUD_SURVEY, SUN_REACH } from "../../wgsl/air/clouds";
import { HEIGHTS, standInHeights } from "./standin";

const C = 4; // GPUShaderStage.COMPUTE
const REACH = 768;
const ROUNDS = 11;
const NOISE = 128;
const NOISE_LEVELS = 6;

/** Where the cloud is: maps laid out once from the layout and the rock, and the reach of the sun over them. */
export class CloudMaps {
  /** Tiling detail. */
  readonly noise: GPUTexture;
  /** Height of the cloud's top, its tilt, extinction, rock below. */
  readonly top: GPUTexture;
  /** Sky seen, nearness of rock, heaped or veiled, steepest cloud around. */
  readonly open: GPUTexture;
  /** How high one must stand to see the sun past rock (r) and cloud (g). */
  readonly reach: GPUTexture;
  private raw: GPUTexture;
  private other: GPUTexture;
  readonly rock: GPUTexture;
  private job: GPUBuffer;
  private pipes!: Record<"noise" | "place" | "survey" | "reach", GPUComputePipeline>;
  private gNoise: GPUBindGroup[] = [];
  private gPlace!: GPUBindGroup;
  private gSurvey!: GPUBindGroup;
  private gReach: GPUBindGroup[] = [];
  private noiseDone = false;
  private placed = false;
  /** How far the sea behind the ridge has climbed with the flight, in small steps. */
  private climb = -1;

  constructor(private gpu: Gpu, private env: GPUBuffer, /** Cells a side of the map of the cloud sea. */ private land = 1536) {
    const map = (label: string, size: number, format: GPUTextureFormat = "rgba16float") => texture(gpu, label, size, size, format, STORED);
    this.noise = gpu.device.createTexture({ label: "cloud detail", size: [NOISE, NOISE, NOISE], dimension: "3d", mipLevelCount: NOISE_LEVELS, format: "rgba8unorm", usage: STORED });
    this.raw = map("cloud top, first pass", land);
    this.top = map("cloud top", land);
    this.open = map("cloud surroundings", land, "rgba8unorm");
    this.reach = map("reach of the sun", REACH);
    this.other = map("reach of the sun, other", REACH);
    this.rock = texture(gpu, "rock heights", HEIGHTS.size, HEIGHTS.size, "rg32float", GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST);
    this.job = gpu.device.createBuffer({ label: "sun reach rounds", size: ROUNDS * 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    for (let i = 0; i < ROUNDS; i++) gpu.queue.writeBuffer(this.job, i * 256, new Float32Array([i ? 4 * 2 ** (i - 1) : 0, 0, 0, 0]));
  }

  async prepare(clamp: GPUSampler, wrap: GPUSampler, heights: Promise<Float32Array<ArrayBuffer> | null>) {
    const { gpu } = this;
    const out = "store:rgba16float" as const;
    const lNoise = layout(gpu, { 0: "store3:rgba8unorm" }, C);
    const lPlace = layout(gpu, { 0: "tex-raw", 1: "tex-3d", 2: "sampler", 3: out, 4: "uniform" }, C);
    const lSurvey = layout(gpu, { 0: "tex", 1: out, 2: "store:rgba8unorm" }, C);
    const lReach = layout(gpu, { 0: "uniform", 1: "tex", 2: "sampler", 3: out, 4: "uniform" }, C);
    const [noise, place, survey, reach] = await Promise.all([
      compute(gpu, CLOUD_NOISE, [lNoise], "cloud detail"),
      compute(gpu, CLOUD_PLACE, [lPlace], "cloud top"),
      compute(gpu, CLOUD_SURVEY, [lSurvey], "cloud surroundings"),
      compute(gpu, SUN_REACH, [lReach], "reach of the sun"),
      heights.then((h) => this.setRock(h ?? Float32Array.from({ length: HEIGHTS.size ** 2 * 2 }, ((s) => (_, i) => s[i >> 1])(standInHeights(Layout))))),
    ]);
    this.pipes = { noise, place, survey, reach };
    this.gNoise = Array.from({ length: NOISE_LEVELS }, (_, i) => bind(gpu, lNoise, { 0: this.noise.createView({ baseMipLevel: i, mipLevelCount: 1 }) }));
    this.gPlace = bind(gpu, lPlace, { 0: this.rock, 1: this.noise, 2: wrap, 3: this.raw, 4: this.env });
    this.gSurvey = bind(gpu, lSurvey, { 0: this.raw, 1: this.top, 2: this.open });
    // An odd number of rounds, so the last one lands in `reach`.
    this.gReach = Array.from({ length: ROUNDS }, (_, i) =>
      bind(gpu, lReach, { 0: this.env, 1: i === 0 ? this.top : i % 2 ? this.reach : this.other, 2: clamp, 3: i % 2 ? this.other : this.reach, 4: { buffer: this.job, offset: i * 256, size: 16 } }),
    );
  }

  /** New rock heights in metres, two for each texel: for the first stretch, and for the later flight. The cloud settles around them on the next frame. */
  setRock(h: Float32Array<ArrayBuffer>) {
    this.gpu.queue.writeTexture({ texture: this.rock }, h, { bytesPerRow: HEIGHTS.size * 8 }, [HEIGHTS.size, HEIGHTS.size]);
    this.placed = false;
  }

  /** Lays the cloud out if that is still to do, for this place of the path. Says whether it did, and whether the rock is new. */
  settle(p: GPUComputePassEncoder, at: number): { laid: boolean; rock: boolean } {
    if (!this.noiseDone) {
      p.setPipeline(this.pipes.noise);
      this.gNoise.forEach((g, i) => {
        p.setBindGroup(0, g);
        const n = Math.ceil((NOISE >> i) / 4);
        p.dispatchWorkgroups(n, n, n);
      });
      this.noiseDone = true;
    }
    const climb = Math.round(64 * Math.max(0, Math.min(1, (at - Layout.SEA_CLIMB[0]) / (Layout.SEA_CLIMB[1] - Layout.SEA_CLIMB[0])))) + Math.round(Layout.seaCap(at));
    const rock = !this.placed;
    if (!rock && climb === this.climb) return { laid: false, rock };
    this.placed = true;
    this.climb = climb;
    const run = (pipe: GPUComputePipeline, g: GPUBindGroup, size: number) => {
      p.setPipeline(pipe);
      p.setBindGroup(0, g);
      p.dispatchWorkgroups(size / 8, size / 8);
    };
    run(this.pipes.place, this.gPlace, this.land);
    run(this.pipes.survey, this.gSurvey, this.land);
    return { laid: true, rock };
  }

  /** The sun moved: how far down it reaches now. */
  light(p: GPUComputePassEncoder) {
    p.setPipeline(this.pipes.reach);
    for (const g of this.gReach) {
      p.setBindGroup(0, g);
      p.dispatchWorkgroups(REACH / 8, REACH / 8);
    }
  }

  dispose() {
    for (const t of [this.noise, this.raw, this.top, this.open, this.reach, this.other, this.rock]) t.destroy();
    this.job.destroy();
  }
}
