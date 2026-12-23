/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, compute, layout } from "../gpu/make";
import { ASTC, BC5, BC7, MIP } from "./encode.wgsl";

export type TextureKind = "color" | "normal";

/** How pictures lie on this card: squeezed as it can read them (four times smaller), else plain. */
export function textureFormat(has: { bc: boolean; astc: boolean }, kind: TextureKind): GPUTextureFormat {
  if (has.bc) return kind === "color" ? "bc7-rgba-unorm-srgb" : "bc5-rg-unorm";
  if (has.astc) return kind === "color" ? "astc-4x4-unorm-srgb" : "astc-4x4-unorm";
  return kind === "color" ? "rgba8unorm-srgb" : "rgba8unorm";
}
/** The side the pictures are kept at. Plain ones take four times the room, so there they are half as wide. */
export const textureSide = (has: { bc: boolean; astc: boolean }, size: number) => (has.bc || has.astc ? size : Math.max(64, size / 2));

/** One stack of same-sized pictures on the card. Layers fill in as their files arrive. */
export class TextureSet {
  readonly texture: GPUTexture;
  readonly mips: number;
  constructor(private gpu: Gpu, readonly label: string, readonly kind: TextureKind, readonly size: number, readonly layers: number) {
    this.mips = Math.max(1, Math.log2(size) - 1);
    this.texture = gpu.device.createTexture({
      label,
      size: [size, size, Math.max(1, layers)],
      format: textureFormat(gpu.has, kind),
      mipLevelCount: this.mips,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
  }
  get view() {
    return this.texture.createView({ dimension: "2d-array" });
  }
  dispose() {
    this.texture.destroy();
  }
}

/** Turns decoded pictures into compressed layers, a small step at a time. */
export class TextureEncoder {
  private pipes!: Record<"mipColor" | "mipNormal" | TextureKind, GPUComputePipeline>;
  private lMip!: GPUBindGroupLayout;
  private lBlock!: GPUBindGroupLayout;
  private work = new Map<number, { rgba: GPUTexture; blocks: GPUBuffer }>();

  constructor(private gpu: Gpu) {}

  async prepare() {
    const g = this.gpu;
    this.lMip = layout(g, { 0: "tex", 1: "store:rgba8unorm" }, GPUShaderStage.COMPUTE, "mip");
    this.lBlock = layout(g, { 0: "tex", 1: "write", 2: "uniform" }, GPUShaderStage.COMPUTE, "blocks");
    const phone = !g.has.bc && g.has.astc;
    const [mipColor, mipNormal, color, normal] = await Promise.all([
      compute(g, MIP, [this.lMip], "mip colour", "main", { SRGB: 1 }),
      compute(g, MIP, [this.lMip], "mip normal", "main", { NORMAL: 1 }),
      phone ? compute(g, ASTC, [this.lBlock], "astc colour") : compute(g, BC7, [this.lBlock], "bc7"),
      phone ? compute(g, ASTC, [this.lBlock], "astc normal", "main", { NORMAL: 1 }) : compute(g, BC5, [this.lBlock], "bc5"),
    ]);
    this.pipes = { mipColor, mipNormal, color, normal };
  }

  private scratch(size: number) {
    let w = this.work.get(size);
    if (!w) {
      const mips = Math.max(1, Math.log2(size) - 1);
      w = {
        rgba: this.gpu.device.createTexture({
          label: `unpacked ${size}`,
          size: [size, size],
          format: "rgba8unorm",
          mipLevelCount: mips,
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
        }),
        blocks: this.gpu.device.createBuffer({
          label: `blocks ${size}`,
          // All mips, rows padded to 256 bytes.
          size: Array.from({ length: mips }, (_, i) => this.rows(size >> i)).reduce((s, r) => s + r.bytes, 0),
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
        }),
      };
      this.work.set(size, w);
    }
    return w;
  }
  private rows(px: number) {
    const blocks = Math.max(1, px / 4);
    const row = Math.ceil((blocks * 16) / 256) * 256;
    return { blocks, row, bytes: row * blocks };
  }

  /**
   * The steps that put one picture into one layer. Each step is short; the caller runs one or a few per
   * frame. The bitmap is closed after the last band is up.
   */
  steps(bitmap: ImageBitmap, set: TextureSet, layer: number): (() => void)[] {
    const g = this.gpu;
    const size = set.size;
    const s = this.scratch(size);
    const out: (() => void)[] = [];
    const BAND = 512;
    for (let y = 0; y < size; y += BAND) {
      const h = Math.min(BAND, size - y);
      out.push(() => {
        g.queue.copyExternalImageToTexture({ source: bitmap, origin: [0, y] }, { texture: s.rgba, origin: [0, y], premultipliedAlpha: false }, [size, h]);
        if (y + h >= size) bitmap.close();
      });
    }
    out.push(() => {
      const enc = g.device.createCommandEncoder({ label: `encode ${set.label} ${layer}` });
      const mip = (i: number) => s.rgba.createView({ baseMipLevel: i, mipLevelCount: 1 });
      const p = enc.beginComputePass();
      p.setPipeline(set.kind === "color" ? this.pipes.mipColor : this.pipes.mipNormal);
      for (let i = 1; i < set.mips; i++) {
        p.setBindGroup(0, bind(g, this.lMip, { 0: mip(i - 1), 1: mip(i) }));
        p.dispatchWorkgroups(Math.ceil((size >> i) / 8), Math.ceil((size >> i) / 8));
      }
      p.end();
      if (!g.has.bc && !g.has.astc) {
        for (let i = 0; i < set.mips; i++) {
          enc.copyTextureToTexture({ texture: s.rgba, mipLevel: i }, { texture: set.texture, mipLevel: i, origin: [0, 0, layer] }, [size >> i, size >> i]);
        }
        g.queue.submit([enc.finish()]);
        return;
      }
      const b = enc.beginComputePass();
      b.setPipeline(this.pipes[set.kind]);
      let base = 0;
      const jobs: { base: number; row: number; px: number }[] = [];
      const uniforms: GPUBuffer[] = [];
      for (let i = 0; i < set.mips; i++) {
        const px = size >> i;
        const r = this.rows(px);
        const job = g.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM, mappedAtCreation: true });
        new Uint32Array(job.getMappedRange()).set([r.blocks, r.blocks, r.row / 4, base / 4]);
        job.unmap();
        uniforms.push(job);
        b.setBindGroup(0, bind(g, this.lBlock, { 0: mip(i), 1: s.blocks, 2: job }));
        b.dispatchWorkgroups(Math.ceil(r.blocks / 8), Math.ceil(r.blocks / 8));
        jobs.push({ base, row: r.row, px });
        base += r.bytes;
      }
      b.end();
      jobs.forEach((j, i) => {
        enc.copyBufferToTexture({ buffer: s.blocks, offset: j.base, bytesPerRow: j.row }, { texture: set.texture, mipLevel: i, origin: [0, 0, layer] }, [j.px, j.px]);
      });
      g.queue.submit([enc.finish()]);
      for (const u of uniforms) u.destroy();
    });
    return out;
  }

  /** Lets go of the working copies once loading is done. */
  rest() {
    for (const w of this.work.values()) {
      w.rgba.destroy();
      w.blocks.destroy();
    }
    this.work.clear();
  }
}
