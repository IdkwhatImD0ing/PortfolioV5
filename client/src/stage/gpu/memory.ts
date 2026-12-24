/// <reference types="@webgpu/types" />

/** What one texel (or one 4 x 4 block) of a format takes on the card. */
const TEXEL: Partial<Record<GPUTextureFormat, number>> = {
  r8unorm: 1,
  rgba8unorm: 4,
  "rgba8unorm-srgb": 4,
  bgra8unorm: 4,
  rgb10a2unorm: 4,
  rg11b10ufloat: 4,
  rgb9e5ufloat: 4,
  r32float: 4,
  depth32float: 4,
  rg32float: 8,
  rgba16float: 8,
  rgba32float: 16,
};
const BLOCK: Partial<Record<GPUTextureFormat, number>> = {
  "bc7-rgba-unorm-srgb": 16,
  "bc5-rg-unorm": 16,
  "astc-4x4-unorm": 16,
  "astc-4x4-unorm-srgb": 16,
};

/** Bytes of a texture with all its layers and mips, as the format says. A card may round up. */
export function textureBytes(t: { format: GPUTextureFormat; size: readonly number[]; mipLevelCount?: number; dimension?: string }): number {
  const [w, h = 1, d = 1] = t.size;
  let sum = 0;
  for (let i = 0; i < (t.mipLevelCount ?? 1); i++) {
    const [x, y] = [Math.max(1, w >> i), Math.max(1, h >> i)];
    const z = t.dimension === "3d" ? Math.max(1, d >> i) : d;
    const block = BLOCK[t.format];
    sum += z * (block ? Math.ceil(x / 4) * Math.ceil(y / 4) * block : x * y * (TEXEL[t.format] ?? 4));
  }
  return sum;
}

/** Everything the stage holds on the card, by label. */
export class MemoryCount {
  private readonly held = new Map<object, { label: string; bytes: number; kind: "buffer" | "texture" }>();

  /** Counts what this device makes from now on. For the lab and ?debug=1. */
  constructor(device: GPUDevice) {
    const keep = <T extends { destroy(): undefined }>(it: T, label: string, bytes: number, kind: "buffer" | "texture"): T => {
      this.held.set(it, { label: label || "unnamed", bytes, kind });
      const destroy = it.destroy.bind(it);
      it.destroy = () => {
        this.held.delete(it);
        return destroy();
      };
      return it;
    };
    const buffer = device.createBuffer.bind(device);
    const texture = device.createTexture.bind(device);
    device.createBuffer = (d) => keep(buffer(d), d.label ?? "", d.size, "buffer");
    device.createTexture = (d) => {
      const size = Symbol.iterator in d.size ? [...d.size] : [d.size.width, d.size.height ?? 1, d.size.depthOrArrayLayers ?? 1];
      return keep(texture(d), d.label ?? "", textureBytes({ ...d, size }), "texture");
    };
  }

  get bytes(): number {
    let n = 0;
    for (const x of this.held.values()) n += x.bytes;
    return n;
  }

  /** Largest first; things of one label together. */
  list(): { label: string; bytes: number; kind: string }[] {
    const by = new Map<string, { label: string; bytes: number; kind: string }>();
    for (const x of this.held.values()) {
      const had = by.get(x.label);
      if (had) had.bytes += x.bytes;
      else by.set(x.label, { ...x });
    }
    return [...by.values()].sort((a, b) => b.bytes - a.bytes);
  }
}
