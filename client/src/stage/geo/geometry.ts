/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import type { Timers } from "../gpu/timers";
import { bind, compute, layout } from "../gpu/make";
import { MAX_MOVERS } from "../scene/movers";
import { ARGS, CULL_CLUSTERS, CULL_INSTANCES, CULL_REJECTED, CULL_TRIANGLES, HIZ_FIRST, HIZ_NEXT } from "./cull.wgsl";
import { CLUSTER_BYTES, INSTANCE_BYTES, LIGHT_BYTES, MESH_BYTES, VERTEX_BYTES, VIEW_STRIDE, viewBlock } from "./layout";

/** A stretch of GPU memory handed out front to back. The sizes are known from the scene's index before anything loads. */
class Arena {
  used = 0;
  readonly buffer: GPUBuffer;
  constructor(gpu: Gpu, label: string, readonly stride: number, readonly capacity: number, usage = 0) {
    this.buffer = gpu.device.createBuffer({
      label,
      size: Math.max(256, Math.ceil((capacity * stride) / 4) * 4),
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC | usage,
    });
  }
  take(n: number): number {
    if (this.used + n > this.capacity) throw new Error(`${this.buffer.label} is full: ${this.used} + ${n} of ${this.capacity}`);
    const at = this.used;
    this.used += n;
    return at;
  }
}

export interface GeometryCaps {
  vertices: number;
  lights: number;
  tris: number;
  clusters: number;
  meshes: number;
  instances: number;
  /** Room for index values per view (three per triangle), and how much of it is for solid things: the leaves have the rest. */
  indices: number;
  solid: number;
  /** Runs of up to 64 clusters. */
  chunks: number;
  /** Clusters in view, solid and leafy each. The middle of the flight looks over five stops at once and needs 94,000 on High. */
  visible: number;
  /** What last frame's depth hid waits here for the second round. Anything over would be missing from the picture. */
  hidden: number;
}

export interface CullOptions {
  /** Byte offset of the view in the views buffer. */
  view: number;
  label: string;
  /** Two rounds against the depth pyramid (the main camera only). */
  between?: (round: 0 | 1) => void;
}


/** All geometry on the card, and the compute passes that decide what to draw. */
export class Geometry {
  readonly vertices: Arena;
  readonly lights: Arena;
  readonly tris: Arena;
  readonly clusters: Arena;
  readonly meshes: Arena;
  readonly instances: Arena;
  readonly views: GPUBuffer;
  readonly visible: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly args: GPUBuffer;
  /** Read back in the lab: what the culling kept. */
  readonly counters: GPUBuffer;
  /** Where the things that move by themselves are (scene/movers.ts). */
  readonly movers: GPUBuffer;
  hiz!: GPUTexture;
  hizMips = 1;

  private caps: GPUBuffer;
  private chunks: GPUBuffer;
  private rejected: GPUBuffer;
  private spare: GPUBuffer;
  /** How much of every instance is there: it fades in and out (layout.ts FADED). */
  private there: GPUBuffer;
  private p!: Record<"instances" | "clusters" | "rejected" | "solid" | "leaf" | "aChunks" | "aTris" | "aDraws" | "aSecond" | "hiz0" | "hiz", GPUComputePipeline>;
  private l!: Record<"scene" | "instances" | "clusters" | "tris" | "args" | "hiz0" | "hiz", GPUBindGroupLayout>;
  private g!: Record<"scene" | "instances" | "tris" | "args", GPUBindGroup>;
  private gClusters!: GPUBindGroup;
  private gRejected!: GPUBindGroup;
  private gHiz: GPUBindGroup[] = [];

  constructor(private gpu: Gpu, readonly limits: GeometryCaps, viewCount: number) {
    const { device } = gpu;
    this.vertices = new Arena(gpu, "vertices", VERTEX_BYTES, limits.vertices);
    this.lights = new Arena(gpu, "baked light", LIGHT_BYTES, limits.lights);
    this.tris = new Arena(gpu, "triangles", 4, limits.tris);
    this.clusters = new Arena(gpu, "clusters", CLUSTER_BYTES, limits.clusters);
    this.meshes = new Arena(gpu, "meshes", MESH_BYTES, limits.meshes);
    this.instances = new Arena(gpu, "instances", INSTANCE_BYTES, limits.instances);
    const store = (label: string, size: number, usage = 0) =>
      device.createBuffer({ label, size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC | usage });
    this.views = device.createBuffer({ label: "views", size: VIEW_STRIDE * viewCount, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.visible = store("visible clusters", limits.visible * 2 * 8);
    this.rejected = store("hidden clusters", limits.hidden * 16);
    this.chunks = store("cluster runs", limits.chunks * 16);
    this.counters = store("counters", 64);
    this.args = store("draw arguments", 128, GPUBufferUsage.INDIRECT);
    this.indices = store("visible triangles", limits.indices * 4, GPUBufferUsage.INDEX);
    this.spare = store("spare", 64);
    this.there = store("how much is there", Math.max(256, limits.instances * 4));
    this.movers = device.createBuffer({ label: "movers", size: MAX_MOVERS * 2 * 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.caps = device.createBuffer({ label: "caps", size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  async prepare() {
    const gpu = this.gpu;
    const C = GPUShaderStage.COMPUTE;
    const l = (this.l = {
      scene: layout(gpu, { 0: "uniform+offset", 1: "read", 2: "read", 3: "read", 4: "uniform", 5: "uniform" }, C, "cull scene"),
      instances: layout(gpu, { 0: "write", 1: "write", 2: "write" }, C, "cull instances"),
      clusters: layout(gpu, { 0: "read", 1: "write", 2: "write", 3: "write", 4: "tex-raw" }, C, "cull clusters"),
      tris: layout(gpu, { 0: "read", 1: "write", 2: "write", 3: "read", 4: "read" }, C, "cull triangles"),
      args: layout(gpu, { 0: "write", 1: "write", 2: "uniform" }, C, "arguments"),
      hiz0: layout(gpu, { 0: "depth", 1: "store:r32float" }, C, "pyramid base"),
      hiz: layout(gpu, { 0: "tex-raw", 1: "store:r32float" }, C, "pyramid"),
    });
    const [instances, clusters, rejected, solid, leaf, aChunks, aTris, aDraws, aSecond, hiz0, hiz] = await Promise.all([
      compute(gpu, CULL_INSTANCES, [l.scene, l.instances], "cull instances"),
      compute(gpu, CULL_CLUSTERS, [l.scene, l.clusters], "cull clusters"),
      compute(gpu, CULL_REJECTED, [l.scene, l.clusters], "cull again"),
      compute(gpu, CULL_TRIANGLES, [l.scene, l.tris], "cull solid triangles", "main", { LEAF: 0 }),
      compute(gpu, CULL_TRIANGLES, [l.scene, l.tris], "gather leaves", "main", { LEAF: 1 }),
      compute(gpu, ARGS, [l.args], "arguments: runs", "chunks"),
      compute(gpu, ARGS, [l.args], "arguments: triangles", "triangles"),
      compute(gpu, ARGS, [l.args], "arguments: draws", "draws"),
      compute(gpu, ARGS, [l.args], "arguments: second round", "second"),
      compute(gpu, HIZ_FIRST, [l.hiz0], "pyramid base"),
      compute(gpu, HIZ_NEXT, [l.hiz], "pyramid"),
    ]);
    this.p = { instances, clusters, rejected, solid, leaf, aChunks, aTris, aDraws, aSecond, hiz0, hiz };
    this.g = {
      scene: bind(gpu, l.scene, {
        0: { buffer: this.views, size: viewBlock().size },
        1: this.meshes.buffer,
        2: this.instances.buffer,
        3: this.clusters.buffer,
        4: this.caps,
        5: this.movers,
      }),
      instances: bind(gpu, l.instances, { 0: this.chunks, 1: this.counters, 2: this.there }),
      tris: bind(gpu, l.tris, { 0: this.visible, 1: this.counters, 2: this.indices, 3: this.vertices.buffer, 4: this.tris.buffer }),
      args: bind(gpu, l.args, { 0: this.counters, 1: this.args, 2: this.caps }),
    };
  }

  /** The depth pyramid follows the drawing size. */
  resize(width: number, height: number, depth: GPUTexture) {
    const gpu = this.gpu;
    this.hiz?.destroy();
    const w = 1 << Math.floor(Math.log2(width));
    const h = 1 << Math.floor(Math.log2(height));
    this.hizMips = Math.floor(Math.log2(Math.max(w, h))) + 1;
    this.hiz = gpu.device.createTexture({
      label: "depth pyramid",
      size: [w, h],
      format: "r32float",
      mipLevelCount: this.hizMips,
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    const mip = (i: number) => this.hiz.createView({ baseMipLevel: i, mipLevelCount: 1 });
    this.gHiz = [bind(gpu, this.l.hiz0, { 0: depth.createView({ aspect: "depth-only" }), 1: mip(0) })];
    for (let i = 1; i < this.hizMips; i++) this.gHiz.push(bind(gpu, this.l.hiz, { 0: mip(i - 1), 1: mip(i) }));
    const all = this.hiz.createView();
    this.gClusters = bind(gpu, this.l.clusters, { 0: this.chunks, 1: this.counters, 2: this.visible, 3: this.rejected, 4: all });
    this.gRejected = bind(gpu, this.l.clusters, { 0: this.rejected, 1: this.counters, 2: this.visible, 3: this.spare, 4: all });
  }

  /** `cut`: the view has jumped, so things are there or not at once. `dt`: seconds since the last frame, for those that fade. `back`: the flight goes backwards. */
  writeCaps(cut: boolean, dt: number, back = false) {
    const caps = new Uint32Array([this.limits.chunks, this.limits.visible, this.limits.indices, this.instances.used, this.limits.hidden, cut ? 1 : 0, 0, back ? 1 : 0, this.limits.solid, 0, 0, 0]);
    new Float32Array(caps.buffer)[6] = dt;
    this.gpu.queue.writeBuffer(this.caps, 0, caps);
  }

  private argsPass(enc: GPUCommandEncoder, pipe: GPUComputePipeline) {
    const p = enc.beginComputePass();
    p.setPipeline(pipe);
    p.setBindGroup(0, this.g.args);
    p.dispatchWorkgroups(1);
    p.end();
  }

  private triangles(enc: GPUCommandEncoder, view: number, label: string, timers: Timers) {
    this.argsPass(enc, this.p.aTris);
    const p = enc.beginComputePass({ label: `${label} triangles`, timestampWrites: timers.pass(`${label} cull tris`) });
    p.setBindGroup(0, this.g.scene, [view]);
    p.setBindGroup(1, this.g.tris);
    p.setPipeline(this.p.solid);
    p.dispatchWorkgroupsIndirect(this.args, 16);
    p.setPipeline(this.p.leaf);
    p.dispatchWorkgroupsIndirect(this.args, 32);
    p.end();
    this.argsPass(enc, this.p.aDraws);
  }

  /** Works out what a view sees, then calls `draw` once (or twice when it checks against the depth pyramid). */
  cull(enc: GPUCommandEncoder, timers: Timers, view: number, label: string, rounds: 1 | 2, draw: (round: 0 | 1) => void) {
    enc.clearBuffer(this.counters);
    let p = enc.beginComputePass({ label: `${label} instances`, timestampWrites: timers.pass(`${label} cull instances`) });
    p.setBindGroup(0, this.g.scene, [view]);
    p.setPipeline(this.p.instances);
    p.setBindGroup(1, this.g.instances);
    p.dispatchWorkgroups(Math.ceil(this.instances.used / 64));
    p.end();
    this.argsPass(enc, this.p.aChunks);
    p = enc.beginComputePass({ label: `${label} clusters`, timestampWrites: timers.pass(`${label} cull clusters`) });
    p.setBindGroup(0, this.g.scene, [view]);
    p.setPipeline(this.p.clusters);
    p.setBindGroup(1, this.gClusters);
    p.dispatchWorkgroupsIndirect(this.args, 0);
    p.end();
    this.triangles(enc, view, label, timers);
    draw(0);
    if (rounds === 1) return;
    p = enc.beginComputePass({ label: "depth pyramid", timestampWrites: timers.pass("depth pyramid") });
    for (let i = 0; i < this.hizMips; i++) {
      p.setPipeline(i ? this.p.hiz : this.p.hiz0);
      p.setBindGroup(0, this.gHiz[i]);
      p.dispatchWorkgroups(Math.ceil(Math.max(1, this.hiz.width >> i) / 8), Math.ceil(Math.max(1, this.hiz.height >> i) / 8));
    }
    p.end();
    this.argsPass(enc, this.p.aSecond);
    p = enc.beginComputePass({ label: `${label} again` });
    p.setBindGroup(0, this.g.scene, [view]);
    p.setPipeline(this.p.rejected);
    p.setBindGroup(1, this.gRejected);
    p.dispatchWorkgroupsIndirect(this.args, 48);
    p.end();
    this.triangles(enc, view, `${label} again`, timers);
    draw(1);
  }

  drawSolid(pass: GPURenderPassEncoder) {
    pass.setIndexBuffer(this.indices, "uint32");
    pass.drawIndexedIndirect(this.args, 64);
  }
  drawLeaves(pass: GPURenderPassEncoder) {
    pass.setIndexBuffer(this.indices, "uint32");
    pass.drawIndexedIndirect(this.args, 96);
  }

  dispose() {
    for (const b of [this.vertices, this.lights, this.tris, this.clusters, this.meshes, this.instances]) b.buffer.destroy();
    for (const b of [this.views, this.visible, this.indices, this.args, this.counters, this.caps, this.chunks, this.rejected, this.spare, this.there, this.movers]) b.destroy();
    this.hiz?.destroy();
  }
}
