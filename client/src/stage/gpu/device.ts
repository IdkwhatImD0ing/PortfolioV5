/// <reference types="@webgpu/types" />
/**
 * Opens the graphics card. Everything optional is asked for here, once, so the rest of the stage can
 * read `gpu.has.*` and never ask the browser again.
 */
import type { Thrift } from "../quality";
import { MemoryCount } from "./memory";

export interface Gpu {
  device: GPUDevice;
  queue: GPUQueue;
  adapterName: string;
  has: { bc: boolean; astc: boolean; f16: boolean; timestamps: boolean; rg11: boolean; depthClip: boolean; filter32: boolean };
  /** Turned on in the lab and in tests: labels, scopes and timers cost time a visitor should not pay. */
  debug: boolean;
  /** Memory is short (quality.ts): set before anything is built. */
  thrift?: Thrift;
  /** What is on the card, counted only with `debug`. */
  memory?: MemoryCount;
}

/**
 * What is asked for above the WebGPU defaults: room, for High and Medium, whose vertices are one buffer of 170 MB and
 * more (the default binding ends at 128 MB), and more buffers a shader for the light bake. A card that offers less gets
 * what it has. Low runs on the defaults alone (docs/scene/quality-levels.md): keep it so.
 */
const WANT: Partial<Record<keyof GPUSupportedLimits, number>> = {
  maxStorageBufferBindingSize: 512 * 1048576,
  maxBufferSize: 512 * 1048576,
  maxStorageBuffersPerShaderStage: 10,
};

/** `bare`: no more than every WebGPU browser has, no features and no room above the defaults. For trying Low as the least of phones has it. */
export async function openGpu(debug = false, bare = false): Promise<Gpu | null> {
  if (typeof navigator === "undefined" || !navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) return null;
  const on = (name: string) => adapter.features.has(name as GPUFeatureName);
  const features = [
    "texture-compression-bc",
    "texture-compression-astc",
    "shader-f16",
    "rg11b10ufloat-renderable",
    "depth-clip-control",
    "float32-filterable",
    ...(debug ? ["timestamp-query"] : []),
  ].filter((n) => on(n) && (!bare || n === "timestamp-query")) as GPUFeatureName[];
  const requiredLimits: Record<string, number> = {};
  for (const [name, want] of Object.entries(WANT)) {
    const offered = adapter.limits[name as keyof GPUSupportedLimits] as number | undefined;
    if (offered !== undefined && !bare) requiredLimits[name] = Math.min(want, offered);
  }
  const device = await adapter.requestDevice({ requiredFeatures: features, requiredLimits });
  const got = (n: string) => device.features.has(n as GPUFeatureName);
  return {
    device,
    queue: device.queue,
    adapterName: [adapter.info?.vendor, adapter.info?.architecture].filter(Boolean).join(" "),
    has: {
      bc: got("texture-compression-bc"),
      astc: got("texture-compression-astc"),
      f16: got("shader-f16"),
      timestamps: got("timestamp-query"),
      rg11: got("rg11b10ufloat-renderable"),
      depthClip: got("depth-clip-control"),
      filter32: got("float32-filterable"),
    },
    debug,
    memory: debug ? new MemoryCount(device) : undefined,
  };
}
