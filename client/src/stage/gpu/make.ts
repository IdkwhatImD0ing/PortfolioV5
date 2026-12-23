/// <reference types="@webgpu/types" />
import type { Gpu } from "./device";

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

/** A bind group from `{ binding: resource }`; textures and buffers are wrapped as needed. */
export function bind(gpu: Gpu, at: GPUBindGroupLayout, items: Record<number, GPUBuffer | GPUTexture | GPUTextureView | GPUSampler | GPUBufferBinding>, label?: string) {
  return gpu.device.createBindGroup({
    label,
    layout: at,
    entries: Object.entries(items).map(([b, r]) => ({
      binding: Number(b),
      resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : (r as GPUBindingResource),
    })),
  });
}

const checked = new WeakSet<GPUShaderModule>();
export function shader(gpu: Gpu, code: string, label: string): GPUShaderModule {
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

export function compute(gpu: Gpu, code: string, layouts: GPUBindGroupLayout[], label: string, entryPoint = "main", constants?: Record<string, number>) {
  return gpu.device.createComputePipelineAsync({
    label,
    layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
    compute: { module: shader(gpu, code, label), entryPoint, constants },
  });
}

/** A pipeline that fills the screen. The module must include FULLSCREEN. */
export function fullscreen(gpu: Gpu, code: string, layouts: GPUBindGroupLayout[], formats: (GPUTextureFormat | GPUColorTargetState)[], label: string, entryPoint = "fs") {
  const program = shader(gpu, code, label);
  return gpu.device.createRenderPipelineAsync({
    label,
    layout: gpu.device.createPipelineLayout({ bindGroupLayouts: layouts }),
    vertex: { module: program, entryPoint: "screen" },
    fragment: { module: program, entryPoint, targets: formats.map((f) => (typeof f === "string" ? { format: f } : f)) },
    primitive: { topology: "triangle-list" },
  });
}

export function texture(gpu: Gpu, label: string, w: number, h: number, format: GPUTextureFormat, usage: number, more: Partial<GPUTextureDescriptor> = {}) {
  return gpu.device.createTexture({ label, size: [Math.max(1, w), Math.max(1, h)], format, usage, ...more });
}
export const RENDERED = 0x10 | 0x04; // RENDER_ATTACHMENT | TEXTURE_BINDING
export const STORED = 0x08 | 0x04; // STORAGE_BINDING | TEXTURE_BINDING
