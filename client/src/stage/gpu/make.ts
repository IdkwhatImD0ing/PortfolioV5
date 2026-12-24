/// <reference types="@webgpu/types" />
import type { Gpu } from "./device";
import { trim } from "./trim";

/** Small builders that keep the passes readable. */
type Kind =
  | "uniform"
  | "uniform+offset"
  | "read"
  /** For the vertex shader alone, whatever the others are for: the fragment stage has no buffer to spare on the least of cards. */
  | "read:vertex"
  | "write"
  | "depth"
  | "depth-array"
  | "tex"
  | "tex-array"
  | "tex-3d"
  | "tex-raw"
  | "sampler"
  | "compare"
  | "point"
  | `store:${GPUTextureFormat}`
  | `store3:${GPUTextureFormat}`;

function entry(binding: number, kind: Kind, visibility: number): GPUBindGroupLayoutEntry {
  const e: GPUBindGroupLayoutEntry = { binding, visibility };
  if (kind === "uniform") e.buffer = { type: "uniform" };
  else if (kind === "uniform+offset") e.buffer = { type: "uniform", hasDynamicOffset: true };
  else if (kind === "read") e.buffer = { type: "read-only-storage" };
  else if (kind === "read:vertex") Object.assign(e, { visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } });
  else if (kind === "write") e.buffer = { type: "storage" };
  else if (kind === "depth") e.texture = { sampleType: "depth" };
  else if (kind === "depth-array") e.texture = { sampleType: "depth", viewDimension: "2d-array" };
  else if (kind === "tex") e.texture = {};
  else if (kind === "tex-raw") e.texture = { sampleType: "unfilterable-float" };
  else if (kind === "tex-array") e.texture = { viewDimension: "2d-array" };
  else if (kind === "tex-3d") e.texture = { viewDimension: "3d" };
  else if (kind === "sampler") e.sampler = {};
  else if (kind === "compare") e.sampler = { type: "comparison" };
  else if (kind === "point") e.sampler = { type: "non-filtering" };
  else if (kind.startsWith("store3:")) e.storageTexture = { access: "write-only", format: kind.slice(7) as GPUTextureFormat, viewDimension: "3d" };
  else e.storageTexture = { access: "write-only", format: kind.slice(6) as GPUTextureFormat };
  return e;
}

/** A bind group layout from `{ binding: kind }`. */
export function layout(gpu: Gpu, kinds: Record<number, Kind>, visibility: number, label?: string): GPUBindGroupLayout {
  return gpu.device.createBindGroupLayout({ label, entries: Object.entries(kinds).map(([b, k]) => entry(Number(b), k, visibility)) });
}

const takes = new WeakMap<GPUDevice, boolean>();
/**
 * This browser takes a texture itself where a view of it is asked for. Safari keeps a note in a view for every frame that
 * used it, until the view is gone (WebKit bug 329399, mended in November 2026): in a view held for a whole visit they add up.
 */
function takesTextures({ device }: Gpu): boolean {
  let yes = takes.get(device);
  if (yes === undefined) {
    const at = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} }] });
    const t = device.createTexture({ label: "a try", size: [1, 1], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING });
    try {
      device.createBindGroup({ layout: at, entries: [{ binding: 0, resource: t as unknown as GPUBindingResource }] });
      yes = true;
    } catch {
      yes = false;
    }
    t.destroy();
    takes.set(device, yes);
  }
  return yes;
}

/** A bind group from `{ binding: resource }`; textures and buffers are wrapped as needed. */
export function bind(gpu: Gpu, at: GPUBindGroupLayout, items: Record<number, GPUBuffer | GPUTexture | GPUTextureView | GPUSampler | GPUBufferBinding>, label?: string) {
  return gpu.device.createBindGroup({
    label,
    layout: at,
    entries: Object.entries(items).map(([b, r]) => ({
      binding: Number(b),
      resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture && !takesTextures(gpu) ? r.createView() : (r as GPUBindingResource),
    })),
  });
}

const checked = new WeakSet<GPUShaderModule>();
export function shader(gpu: Gpu, whole: string, label: string, entries?: readonly string[]): GPUShaderModule {
  const code = gpu.thrift ? trim(whole, entries) : whole;
  const m = gpu.device.createShaderModule({ code, label });
  if (gpu.debug && !checked.has(m)) {
    checked.add(m);
    m.getCompilationInfo().then((info) => {
      for (const x of info.messages) {
        if (x.type === "info") continue;
        const line = code.split("\n")[x.lineNum - 1]?.trim() ?? "";
        console.error(`[wgsl ${label}:${x.lineNum}] ${x.type}: ${x.message}\n    ${line}`);
      }
    });
  }
  return m;
}

const shops = new WeakMap<GPUDevice, { running: number; waiting: (() => void)[] }>();
/**
 * Builds a pipeline when its turn has come: all side by side on a computer, a few at a time where memory is short. Make the
 * shader in `build` too, and keep no hold of it: what the browser has made of its text goes with it.
 */
export async function inTurn<T>(gpu: Gpu, build: () => Promise<T>): Promise<T> {
  let shop = shops.get(gpu.device);
  if (!shop) shops.set(gpu.device, (shop = { running: 0, waiting: [] }));
  if (shop.running >= (gpu.thrift?.builds ?? Infinity)) await new Promise<void>((go) => shop.waiting.push(go));
  else shop.running++;
  try {
    return await build();
  } finally {
    // Whoever waits takes over the place.
    const next = shop.waiting.shift();
    if (next) next();
    else shop.running--;
  }
}

/**
 * A pipeline that not every picture needs. On a computer it is built with all the others; where memory is short, when it is
 * first asked for, and until it is there the picture goes without.
 */
export interface Seldom<T> {
  /** To wait for before the first picture. */
  ready: Promise<unknown>;
  /** The pipeline, or undefined while it is not there. */
  get(): T | undefined;
}
export function seldom<T>(gpu: Gpu, build: () => Promise<T>): Seldom<T> {
  let made: T | undefined;
  let begun: Promise<unknown> | null = null;
  const start = () => (begun ??= build().then((x) => (made = x)));
  if (!gpu.thrift) return { ready: start(), get: () => made };
  return {
    ready: Promise.resolve(),
    get() {
      // One that cannot be built is missing from the picture, and that is all.
      if (!begun) start().catch((e) => console.error(e));
      return made;
    },
  };
}

export function compute(gpu: Gpu, code: string, layouts: GPUBindGroupLayout[], label: string, entryPoint = "main", constants?: Record<string, number>) {
  return inTurn(gpu, () =>
    gpu.device.createComputePipelineAsync({
      label,
      layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
      compute: { module: shader(gpu, code, label, [entryPoint]), entryPoint, constants },
    }),
  );
}

/** A pipeline that fills the screen. The module must include FULLSCREEN. */
export function fullscreen(gpu: Gpu, code: string, layouts: GPUBindGroupLayout[], formats: (GPUTextureFormat | GPUColorTargetState)[], label: string, entryPoint = "fs") {
  return inTurn(gpu, () => {
    const program = shader(gpu, code, label, ["screen", entryPoint]);
    return gpu.device.createRenderPipelineAsync({
      label,
      layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
      vertex: { module: program, entryPoint: "screen" },
      fragment: { module: program, entryPoint, targets: formats.map((f) => (typeof f === "string" ? { format: f } : f)) },
      primitive: { topology: "triangle-list" },
    });
  });
}

export function texture(gpu: Gpu, label: string, w: number, h: number, format: GPUTextureFormat, usage: number, more: Partial<GPUTextureDescriptor> = {}) {
  return gpu.device.createTexture({ label, size: [Math.max(1, w), Math.max(1, h)], format, usage, ...more });
}
export const RENDERED = 0x10 | 0x04; // RENDER_ATTACHMENT | TEXTURE_BINDING
export const STORED = 0x08 | 0x04; // STORAGE_BINDING | TEXTURE_BINDING
