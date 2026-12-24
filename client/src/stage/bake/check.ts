/// <reference types="@webgpu/types" />
import type { DecodedPack } from "../pack/pack";
import type { Gpu } from "../gpu/device";
import { bind, compute, layout } from "../gpu/make";
import { defineUniforms } from "../gpu/uniforms";
import { MESH } from "../geo/layout";
import type { Vec3 } from "../gpu/math";
import { Baker, EFFORT } from "./baker";
import { buildScene, packDirection, type Paint } from "./scene";
import { settleProbes, settleSpots } from "./settle";
import { SKY_SIZE } from "./trace.wgsl";
import { atlasOf, gridUniforms, packProbes, PROBE_FIELDS, PROBE_LOOKUP, shadeProbe, unpackProbes, type ProbeGrid } from "./volume";

/**
 * Rooms whose light can be worked out with a pencil. scripts/stage/bake.mjs --check runs them through the
 * real shaders on the card; the tests use the same rooms.
 */
export interface Room {
  positions: number[];
  normals: number[];
  indices: number[];
}
const quad = (r: Room, a: Vec3, u: Vec3, v: Vec3, n: Vec3, cells: number) => {
  const base = r.positions.length / 3;
  for (let j = 0; j <= cells; j++)
    for (let i = 0; i <= cells; i++) {
      r.positions.push(...a.map((x, k) => x + (u[k] * i) / cells + (v[k] * j) / cells));
      r.normals.push(...n);
    }
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const k = base + j * (cells + 1) + i;
      r.indices.push(k, k + 1, k + cells + 1, k + cells + 1, k + 1, k + cells + 2);
    }
};
export const plane = (y: number, half: number, up = 1, cells = 8): Room => {
  const r: Room = { positions: [], normals: [], indices: [] };
  quad(r, [-half, y, -half], [half * 2, 0, 0], [0, 0, half * 2], [0, up, 0], cells);
  return r;
};
/** Six walls facing inwards. */
export const box = (c: Vec3, half: number, cells = 6): Room => {
  const r: Room = { positions: [], normals: [], indices: [] };
  const s = half * 2;
  const [x, y, z] = [c[0] - half, c[1] - half, c[2] - half];
  quad(r, [x, y, z], [s, 0, 0], [0, 0, s], [0, 1, 0], cells);
  quad(r, [x, y + s, z], [s, 0, 0], [0, 0, s], [0, -1, 0], cells);
  quad(r, [x, y, z], [0, s, 0], [0, 0, s], [1, 0, 0], cells);
  quad(r, [x + s, y, z], [0, s, 0], [0, 0, s], [-1, 0, 0], cells);
  quad(r, [x, y, z], [s, 0, 0], [0, s, 0], [0, 0, 1], cells);
  quad(r, [x, y, z + s], [s, 0, 0], [0, s, 0], [0, 0, -1], cells);
  return r;
};
/** A ball seen from inside, open at the top down to `cap` radians from the pole. */
export const bowl = (c: Vec3, radius: number, cap: number, rings = 40): Room => {
  const r: Room = { positions: [], normals: [], indices: [] };
  const around = rings * 2;
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= around; i++) {
      const t = cap + ((Math.PI - cap) * j) / rings;
      const a = (2 * Math.PI * (i % around)) / around;
      const d = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
      r.positions.push(...d.map((x, k) => c[k] + x * radius));
      r.normals.push(...d.map((x) => -x));
    }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < around; i++) {
      const k = j * (around + 1) + i;
      r.indices.push(k, k + 1, k + around + 1, k + around + 1, k + 1, k + around + 2);
    }
  return r;
};

/** A pack in memory, one mesh per room, as the loader would hand it over. */
export function roomPack(rooms: Room[], places: { mesh: number; matrix: number[] }[], flags: number = MESH.lit): DecodedPack {
  const [V, T, K, M, I]: number[][] = [[], [], [], [], []];
  const f = new Float32Array(1);
  const w = new Uint32Array(f.buffer);
  const bits = (x: number) => {
    f[0] = x;
    return w[0];
  };
  for (const r of rooms) {
    const lo = [0, 1, 2].map((k) => r.positions.reduce((m, x, i) => (i % 3 === k ? Math.min(m, x) : m), Infinity));
    const hi = [0, 1, 2].map((k) => r.positions.reduce((m, x, i) => (i % 3 === k ? Math.max(m, x) : m), -Infinity));
    const step = Math.max(...hi.map((x, k) => x - lo[k])) / 65535;
    const mid = lo.map((x, k) => (x + hi[k]) / 2);
    const firstCluster = K.length / 8;
    const firstVertex = V.length / 6;
    for (let t = 0; t < r.indices.length; t += 63) {
      const part = r.indices.slice(t, t + 63);
      K.push(0, 0, 0, 0, 0, V.length / 6, T.length, part.length | ((part.length / 3) << 8));
      part.forEach((i, n) => {
        const q = [0, 1, 2].map((k) => Math.round((r.positions[i * 3 + k] - lo[k]) / step));
        const e = packDirection(r.normals.slice(i * 3, i * 3 + 3));
        const o = [e & 65535, e >>> 16].map((x) => Math.round((x / 65535) * 4095));
        V.push(q[0] | (q[1] << 16), q[2], o[0] | (o[1] << 12), 0, 255, 0x80808080);
        if (n % 3 === 0) T.push(n | ((n + 1) << 8) | ((n + 2) << 16));
      });
    }
    M.push(...lo.map(bits), bits(step), ...mid.map(bits), bits(Math.hypot(...hi.map((x, k) => x - mid[k]))), 0, 0, 0, 0, 1, flags, firstVertex, firstVertex, 0, 0, 0, 0);
    M.push(firstCluster, K.length / 8 - firstCluster, 0, 0, ...new Array(20).fill(0));
  }
  for (const p of places) I.push(...p.matrix.map(bits), p.mesh, 1, 0x80808080, 65535 << 16, 0, bits(1), 0, 0);
  const bytes = (a: number[]) => new Uint8Array(Uint32Array.from(a, (x) => x >>> 0).buffer);
  return { vertices: bytes(V), tris: bytes(T), clusters: bytes(K), light: new Uint8Array(0), meshes: bytes(M), instances: bytes(I) };
}
export const STILL = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const plainPaint = (a: number): Paint => ({ base: [a, a, a], top: [a, a, a], topAmount: 0, through: 0, cover: 0 });

export interface CheckLine {
  name: string;
  want: number;
  got: number;
  slack: number;
}

/**
 * The surface shader's own lookup on a packed and unpacked volume: a fine grid of one light inside a coarse
 * one of another, asked in the middle of the fine one, on its border and outside it.
 */
async function lookUp(gpu: Gpu): Promise<CheckLine[]> {
  const grids: ProbeGrid[] = [
    { min: [0, 0, 0], size: [16, 16, 16], dim: [8, 8, 8] },
    { min: [-40, -40, -40], size: [100, 100, 100], dim: [20, 20, 20] },
  ];
  const count = 512 + 8000;
  const lights = [
    { level: 0.75, lean: [0, 1 / 6, 0] },
    { level: 0.2, lean: [0.3, 0, -0.1] },
  ];
  const whole = (k: number) => {
    const level = new Float32Array(count * 3);
    const lean = new Float32Array(count * 9);
    for (let i = 0; i < count; i++) {
      const l = lights[i < 512 ? 0 : 1];
      level.fill(l.level * k, i * 3, i * 3 + 3);
      for (let c = 0; c < 3; c++) lean.set(l.lean, i * 9 + c * 3);
    }
    return { level, lean };
  };
  const data = unpackProbes(packProbes(count, whole(1), whole(0.5)), grids);
  const a = atlasOf(grids);
  const volume = (d: Uint16Array<ArrayBuffer>) => {
    const t = gpu.device.createTexture({ size: [a.width, a.height, a.depth], dimension: "3d", format: "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    gpu.queue.writeTexture({ texture: t }, d, { bytesPerRow: a.width * 8, rowsPerImage: a.height }, [a.width, a.height, a.depth]);
    return t;
  };
  const block = defineUniforms("Air", PROBE_FIELDS);
  const u = gridUniforms(grids);
  block.set({ probeMin: u.min, probeScale: u.scale, probeDim: u.dim });
  const buffer = (data: ArrayBuffer | number, usage: number) => {
    const b = gpu.device.createBuffer({ size: typeof data === "number" ? data : data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    if (typeof data !== "number") gpu.queue.writeBuffer(b, 0, data);
    return b;
  };
  const step = u.min[3];
  const asks: { name: string; p: Vec3; n: Vec3; want: number }[] = [
    { name: "inside the fine grid, facing up", p: [8, 8, 8], n: [0, 1, 0], want: 0.75 * (1 + 1 / 3) },
    { name: "inside the fine grid, facing down", p: [8, 8, 8], n: [0, -1, 0], want: 0.75 * (1 - 1 / 3) },
    { name: "outside it, facing +x", p: [-20, 30, 20], n: [1, 0, 0], want: 0.2 * 1.6 },
    { name: "far outside everything, facing +z", p: [500, 0, 0], n: [0, 0, 1], want: 0.2 * 0.8 },
    // 1.5 cells of 2 m inside the border, after the step off the surface: half fine, half coarse.
    { name: "on the border, facing up", p: [3, 8 - step, 8], n: [0, 1, 0], want: 0.5 * 0.75 * (1 + 1 / 3) + 0.5 * 0.2 },
  ];
  const l = layout(gpu, { 0: "uniform", 1: "tex-3d", 2: "tex-3d", 3: "sampler", 4: "read", 5: "write" }, GPUShaderStage.COMPUTE);
  const pipe = await compute(
    gpu,
    `${block.wgsl}
@group(0) @binding(0) var<uniform> air: Air;
@group(0) @binding(1) var volumeSky: texture_3d<f32>;
@group(0) @binding(2) var volumeSun: texture_3d<f32>;
@group(0) @binding(3) var smooth3: sampler;
@group(0) @binding(4) var<storage, read> asks: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> answers: array<vec4f>;
${PROBE_LOOKUP}
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let b = probe(asks[id.x * 2u].xyz, asks[id.x * 2u + 1u].xyz);
  answers[id.x] = vec4f(b.sky.g, b.sun.g, b.sky.r, 1.0);
}`,
    [l],
    "probe lookup",
  );
  const answers = buffer(asks.length * 16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
  const back = buffer(asks.length * 16, GPUBufferUsage.MAP_READ);
  const enc = gpu.device.createCommandEncoder();
  const p = enc.beginComputePass();
  p.setPipeline(pipe);
  p.setBindGroup(
    0,
    bind(gpu, l, {
      0: buffer(block.data, GPUBufferUsage.UNIFORM),
      1: volume(data.sky),
      2: volume(data.sun),
      3: gpu.device.createSampler({ magFilter: "linear", minFilter: "linear" }),
      4: buffer(Float32Array.from(asks.flatMap((q) => [...q.p, 0, ...q.n, 0])).buffer, GPUBufferUsage.STORAGE),
      5: answers,
    }),
  );
  p.dispatchWorkgroups(asks.length);
  p.end();
  enc.copyBufferToBuffer(answers, 0, back, 0, asks.length * 16);
  gpu.queue.submit([enc.finish()]);
  await back.mapAsync(GPUMapMode.READ);
  const got = new Float32Array(back.getMappedRange());
  return asks.flatMap((q, i) => [
    { name: `shader lookup, ${q.name}, sky`, want: q.want, got: got[i * 4], slack: 0.012 },
    { name: `shader lookup, ${q.name}, sun`, want: q.want / 2, got: got[i * 4 + 1], slack: 0.008 },
  ]);
}

/** Runs every room on the card. */
export async function runChecks(gpu: Gpu): Promise<CheckLine[]> {
  const out: CheckLine[] = [];
  const even = new Float32Array(SKY_SIZE * SKY_SIZE * 4).fill(1);
  const effort = { ...EFFORT, samples: 1024, bounces: 4 };
  const spots = async (rooms: Room[], albedo: number, sun: Vec3, o: { flags?: number; places?: { mesh: number; matrix: number[] }[]; reach?: number; grid?: ProbeGrid } = {}) => {
    const scene = buildScene([{ id: "room", data: roomPack(rooms, o.places ?? rooms.map((_, mesh) => ({ mesh, matrix: STILL })), o.flags) }], { reach: o.reach ?? 1.5, sun: () => sun, paints: [plainPaint(albedo)] });
    const b = new Baker(gpu, scene, even, effort);
    await b.prepare();
    const s = settleSpots(scene, await b.spots(), 0);
    const p = o.grid ? settleProbes([o.grid], await b.probes([o.grid], () => sun)) : null;
    b.dispose();
    return { scene, s, p };
  };
  const mean = (a: Float32Array, stride: number, from = 0, to = a.length / stride) => {
    let t = 0;
    for (let i = from; i < to; i++) t += a[i * stride];
    return t / Math.max(1, to - from);
  };
  const worst = (a: Float32Array, stride: number, want: number) => {
    let d = 0;
    for (let i = 0; i < a.length; i += stride) if (Math.abs(a[i] - want) > Math.abs(d)) d = a[i] - want;
    return want + d;
  };
  const height = 0.3;
  const sun: Vec3 = [0, height, -Math.sqrt(1 - height * height)];

  // Open ground, and a probe grid over it.
  const a = 0.5;
  const grid: ProbeGrid = { min: [-4, 100, -4], size: [8, 8, 8], dim: [4, 4, 4] };
  let r = await spots([plane(100, 3000)], a, sun, { grid });
  out.push({ name: "open ground, sky", want: 1, got: worst(r.s.sky, 3, 1), slack: 0.01 });
  out.push({ name: "open ground, sun bounce", want: 0, got: worst(r.s.sun, 3, 0), slack: 1e-6 });
  out.push({ name: "open ground, openness", want: 1, got: worst(r.s.open, 1, 1), slack: 1e-6 });
  const probe = (l: { level: Float32Array; lean: Float32Array }, n: Vec3) => {
    let t = 0;
    const c = l.level.length / 3;
    for (let i = 0; i < c; i++) t += shadeProbe(l.level[i * 3], l.lean.subarray(i * 9, i * 9 + 3), n) / c;
    return t;
  };
  out.push({ name: "probe over ground, facing up, sky", want: 1, got: probe(r.p!.sky, [0, 1, 0]), slack: 0.015 });
  out.push({ name: "probe over ground, facing down, sky", want: a, got: probe(r.p!.sky, [0, -1, 0]), slack: 0.015 });
  out.push({ name: "probe over ground, facing sideways, sky", want: 0.5 + a / 2, got: probe(r.p!.sky, [1, 0, 0]), slack: 0.015 });
  out.push({ name: "probe over ground, facing down, sun", want: a * height, got: probe(r.p!.sun, [0, -1, 0]), slack: 0.01 });

  // A closed white room: whatever arrives has leaked in. One ray in a million slips through a corner.
  r = await spots([box([0, 100, 0], 5)], 0.8, sun, { grid: { min: [-5, 95, -5], size: [10, 10, 10], dim: [5, 5, 5] } });
  out.push({ name: "closed white box, sky", want: 0, got: worst(r.s.sky, 3, 0), slack: 2e-3 });
  out.push({ name: "closed white box, sun", want: 0, got: worst(r.s.sun, 3, 0), slack: 2e-3 });
  out.push({ name: "closed white box, probes", want: 0, got: worst(r.p!.sky.level, 3, 0), slack: 2e-3 });

  // A white ball with a hole: every patch of a ball lights every other one alike, so the sums are exact.
  const cap = 0.6;
  const hole = (1 - Math.cos(cap)) / 2;
  const back = 0.7 * (1 - hole);
  const series = (n: number) => Array.from({ length: n }, (_, k) => back ** k).reduce((x, y) => x + y, 0);
  r = await spots([bowl([0, 100, 0], 5, cap)], 0.7, [0, 1, 0]);
  out.push({ name: "white ball with a hole, sky", want: hole * series(effort.bounces + 1), got: mean(r.s.sky, 3), slack: 0.006 });
  out.push({ name: "white ball with a hole, sun", want: ((0.7 * Math.sin(cap) ** 2) / 4) * series(effort.bounces), got: mean(r.s.sun, 3), slack: 0.006 });

  // Two sheets, one over the other: each ray's way to the ceiling is known. Repeated, one copy mirrored and one half as big.
  const gap = 0.6;
  const q = (gap / 1.5) ** 2;
  const floor = plane(0, 40, 1, 10);
  const roof = plane(gap, 40, -1, 10);
  const both: Room = { positions: [...floor.positions, ...roof.positions], normals: [...floor.normals, ...roof.normals], indices: [...floor.indices, ...roof.indices.map((i) => i + floor.positions.length / 3)] };
  r = await spots([both], a, sun, {
    flags: 0,
    places: [
      { mesh: 0, matrix: STILL },
      { mesh: 0, matrix: [-1, 0, 0, 300, 0, 1, 0, 0, 0, 0, 1, 0] },
      { mesh: 0, matrix: [0.5, 0, 0, 600, 0, 0.5, 0, 0, 0, 0, 0.5, 0] },
    ],
  });
  let inner = 0;
  let n = 0;
  const f = new Float32Array(r.scene.spots.buffer);
  for (let i = 0; i < r.s.open.length; i++)
    if (Math.max(Math.abs(f[i * 12]), Math.abs(f[i * 12 + 2])) < 30) {
      inner += r.s.open[i];
      n++;
    }
  out.push(...(await lookUp(gpu)));
  out.push({ name: "under a low ceiling, openness", want: q * (1 - Math.log(q)), got: inner / n, slack: 0.015 });
  return out;
}
