/// <reference types="@webgpu/types" />
import type { Gpu } from "../../gpu/device";
import { bind, compute, layout, STORED, texture } from "../../gpu/make";
import { MULTI, skyBlur, SKY_BUILD, SKY_GLOW, SKY_MAP, TRANSMITTANCE } from "../../wgsl/air/atmosphere";

const LEVELS = 7;
/** Fine in the sun's height: below the horizon the light falls tenfold every two degrees, and between coarse cells the sky swelled and sank. */
const BOUNCED = [256, 32] as const;
const C = 4; // GPUShaderStage.COMPUTE

/** The clear sky: two small tables made once, then the sky picture and the map mirrors read, made when the sun moves. */
export class Atmosphere {
  /** Octahedral picture of the sky with blurred mips. */
  readonly map: GPUTexture;
  readonly view: GPUTexture;
  /** The sky as cloud hands it on: the view, widely blurred. */
  readonly glow: GPUTexture;
  readonly through: GPUTexture;
  private multi: GPUTexture;
  private pipes!: Record<"through" | "multi" | "view" | "glow" | "map" | "blur", GPUComputePipeline>;
  private once: GPUBindGroup[] = [];
  private gView!: GPUBindGroup;
  private gGlow!: GPUBindGroup;
  private gMap!: GPUBindGroup;
  private gBlur: GPUBindGroup[] = [];
  private lMap!: GPUBindGroupLayout;
  private fresh = true;

  constructor(private gpu: Gpu, private env: GPUBuffer, private size = 256) {
    this.map = texture(gpu, "sky", size, size, "rgba16float", STORED, { mipLevelCount: LEVELS });
    this.view = texture(gpu, "sky view", 192, 108, "rgba16float", STORED);
    this.glow = texture(gpu, "sky glow", 64, 32, "rgba16float", STORED);
    this.through = texture(gpu, "sunlight through air", 256, 64, "rgba16float", STORED);
    this.multi = texture(gpu, "light bounced in air", ...BOUNCED, "rgba16float", STORED);
  }

  async prepare(clamp: GPUSampler) {
    const { gpu } = this;
    const out = "store:rgba16float" as const;
    const lThrough = layout(gpu, { 0: out }, C);
    const lMulti = layout(gpu, { 0: out, 1: "tex", 2: "sampler" }, C);
    const lView = layout(gpu, { 0: "uniform", 1: out, 2: "tex", 3: "tex", 4: "sampler" }, C);
    const lGlow = layout(gpu, { 0: "uniform", 1: "tex", 2: "sampler", 3: out }, C);
    this.lMap = layout(gpu, { 0: "uniform", 1: "tex", 2: "tex", 3: "tex-3d", 4: "tex", 5: "sampler", 6: "sampler", 7: out }, C);
    const lBlur = layout(gpu, { 0: "tex", 1: "sampler", 2: out, 3: "uniform" }, C);
    const [through, multi, view, glow, map, blur] = await Promise.all([
      compute(gpu, TRANSMITTANCE, [lThrough], "sunlight through air"),
      compute(gpu, MULTI, [lMulti], "light bounced in air"),
      compute(gpu, SKY_BUILD, [lView], "sky view"),
      compute(gpu, SKY_GLOW, [lGlow], "sky glow"),
      compute(gpu, SKY_MAP, [this.lMap], "sky map"),
      compute(gpu, skyBlur(this.size), [lBlur], "sky blur"),
    ]);
    this.pipes = { through, multi, view, glow, map, blur };
    this.once = [bind(gpu, lThrough, { 0: this.through }), bind(gpu, lMulti, { 0: this.multi, 1: this.through, 2: clamp })];
    this.gView = bind(gpu, lView, { 0: this.env, 1: this.view, 2: this.through, 3: this.multi, 4: clamp });
    this.gGlow = bind(gpu, lGlow, { 0: this.env, 1: this.view, 2: clamp, 3: this.glow });
    const level = (i: number) => this.map.createView({ baseMipLevel: i, mipLevelCount: 1 });
    this.gBlur = Array.from({ length: LEVELS - 1 }, (_, i) => bind(gpu, lBlur, { 0: level(i), 1: clamp, 2: level(i + 1), 3: this.env }));
  }

  /** The moon's picture arrives later than the rest. */
  dress(noise: GPUTexture, moon: GPUTexture, clamp: GPUSampler, wrap: GPUSampler) {
    this.gMap = bind(this.gpu, this.lMap, { 0: this.env, 1: this.view, 2: this.through, 3: noise, 4: moon, 5: clamp, 6: wrap, 7: this.map.createView({ baseMipLevel: 0, mipLevelCount: 1 }) });
  }

  encode(p: GPUComputePassEncoder) {
    const run = (pipe: GPUComputePipeline, g: GPUBindGroup, w: number, h: number) => {
      p.setPipeline(pipe);
      p.setBindGroup(0, g);
      p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
    };
    if (this.fresh) {
      run(this.pipes.through, this.once[0], 256, 64);
      run(this.pipes.multi, this.once[1], ...BOUNCED);
      this.fresh = false;
    }
    run(this.pipes.view, this.gView, 192, 108);
    run(this.pipes.glow, this.gGlow, 64, 32);
    run(this.pipes.map, this.gMap, this.size, this.size);
    this.gBlur.forEach((g, i) => run(this.pipes.blur, g, this.size >> (i + 1), this.size >> (i + 1)));
  }

  dispose() {
    for (const t of [this.map, this.view, this.glow, this.through, this.multi]) t.destroy();
  }
}
