// From a body's description to its mesh: runs body.c, joins the faces, keeps what hangs together, thins it and gives it
// its levels of detail. The way of rock/finish.mjs, for one thing in one piece.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MeshoptSimplifier } from "meshoptimizer";
import { materialId } from "../../../src/stage/scene/materials.ts";
import { buildMesh } from "../pack-lib.mjs";
import { BODIES, specOf } from "./bodies.mjs";

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;
const WORK = "out/isles";
const ROCK = materialId("cliff");
const EARTH = materialId("soil");
const ICE = materialId("ice");

let tool;
function body(...args) {
  if (!tool) {
    fs.mkdirSync(WORK, { recursive: true });
    tool = path.join(os.tmpdir(), `isle-body-${process.pid}`);
    execFileSync("gcc", ["-O3", "-march=native", "-ffast-math", "-fopenmp", "-o", tool, "scripts/stage/isles/body.c", "-lm"], { stdio: "inherit" });
    process.on("exit", () => fs.rmSync(tool, { force: true }));
  }
  execFileSync(tool, args, { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, OMP_NUM_THREADS: String(Math.max(2, os.cpus().length - 6)) } });
}

function triangles(P, quads) {
  const I = new Uint32Array((quads.length / 4) * 6);
  const normal = (a, b, c) => {
    const [ux, uy, uz, vx, vy, vz] = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2], P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n) || 1e-9;
    return n.map((v) => v / l);
  };
  const agree = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  let m = 0;
  for (let i = 0; i < quads.length; i += 4) {
    const [a, b, c, d] = quads.subarray(i, i + 4);
    // Split along the diagonal that bends less, so ridges run along edges.
    const t = agree(normal(a, b, c), normal(a, c, d)) >= agree(normal(a, b, d), normal(b, c, d)) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    I.set(t, m);
    m += 6;
  }
  return I;
}
/** The largest piece only: what has come loose by the dice would hang there as crumbs. */
function whole(P, I) {
  const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i);
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = top(I[t]);
    up[top(I[t + 1])] = a;
    up[top(I[t + 2])] = a;
  }
  const count = new Uint32Array(up.length);
  for (const i of I) count[top(i)]++;
  let best = 0;
  count.forEach((c, i) => c > count[best] && (best = i));
  const J = [];
  for (let t = 0; t < I.length; t += 3) if (top(I[t]) === best) J.push(I[t], I[t + 1], I[t + 2]);
  return Uint32Array.from(J);
}
export function compact(P, I) {
  const map = new Int32Array(P.length / 3).fill(-1);
  const from = [];
  const J = Uint32Array.from(I, (v) => {
    if (map[v] < 0) map[v] = from.push(v) - 1;
    return map[v];
  });
  const Q = new Float32Array(from.length * 3);
  from.forEach((v, i) => Q.set(P.subarray(v * 3, v * 3 + 3), i * 3));
  return { P: Q, I: J, from };
}
/** Thins cube by cube to one error. The cubes move from round to round, so no border stays. */
function thin(P, I0, error, size) {
  let I = I0;
  for (let r = 0; r < 3; r++) {
    const cubes = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const key = [0, 1, 2].map((k) => Math.floor((P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3 / size + r * 0.37)).join();
      if (!cubes.has(key)) cubes.set(key, []);
      cubes.get(key).push(I[t], I[t + 1], I[t + 2]);
    }
    const next = [];
    for (const list of cubes.values()) {
      const c = compact(P, list);
      const [idx] = MeshoptSimplifier.simplify(c.I, c.P, 3, 0, error * (r < 2 ? 0.6 : 1), ["LockBorder", "ErrorAbsolute", "Prune"]);
      for (const i of idx) next.push(c.from[i]);
    }
    I = Uint32Array.from(next);
  }
  return I;
}
export function smoothNormals(P, I) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const k of [a, b, c]) for (let j = 0; j < 3; j++) N[k + j] += n[j];
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    for (let j = 0; j < 3; j++) N[i + j] /= l;
  }
  return N;
}
/** The nearest normal whose packed form has only seven bits a side, so the file squeezes it to half. */
function roundNormal(x, y, z) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s;
  let v = y / s;
  if (z <= 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  const q = (t) => (Math.min(127, Math.round(((t * 0.5 + 0.5) * 4095) / 32)) * 64) / 4095 - 1;
  u = q(u);
  v = q(v);
  const w = 1 - Math.abs(u) - Math.abs(v);
  if (w < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  const l = Math.hypot(u, v, w) || 1;
  return [u / l, v / l, w / l];
}
const coarse = (v, step) => Math.min(255, Math.round(v / step) * step);

function weather(name, P, N) {
  const all = new Float32Array(P.length * 2);
  for (let i = 0; i < P.length / 3; i++) {
    all.set(P.subarray(i * 3, i * 3 + 3), i * 6);
    all.set(N.subarray(i * 3, i * 3 + 3), i * 6 + 3);
  }
  const [a, b] = [`${WORK}/${name}.pts`, `${WORK}/${name}.wth`];
  fs.writeFileSync(a, all);
  body("mask", `${WORK}/${name}.txt`, a, b);
  const w = new Uint8Array(fs.readFileSync(b));
  for (const f of [a, b]) fs.rmSync(f);
  return w;
}
/**
 * One body: { mesh (for the pack), top: { P, N, I, weather } (its full surface, for planting) }.
 * o: { levels, coarser: leave out so many of the finest levels, error }
 */
export function stone(name, o = {}, b = BODIES[name]) {
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(`${WORK}/${name}.txt`, specOf(b));
  const file = `${WORK}/${name}.msh`;
  body("mesh", `${WORK}/${name}.txt`, file);
  const raw = fs.readFileSync(file);
  fs.rmSync(file);
  const at = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const [n, nq] = new Uint32Array(at, 0, 2);
  const P0 = new Float32Array(at, 8, n * 3);
  const I0 = whole(P0, triangles(P0, new Uint32Array(at, 8 + n * 12, nq * 4)));
  const error = o.error ?? b.error;
  const c = compact(P0, whole(P0, thin(P0, I0, error, 34 * (b.scale ?? 1))));
  // Each level has its own normals, so its points come after those of the level before.
  const lods = [{ I: c.I, error: 0 }];
  const scale = MeshoptSimplifier.getScale(c.P, 3);
  while (lods.length < (o.levels ?? 6) && lods.at(-1).I.length > 3 * 160) {
    const prev = lods.at(-1).I;
    const [idx, err] = MeshoptSimplifier.simplify(prev, c.P, 3, Math.floor((prev.length * 0.3) / 3) * 3, 1, ["Prune"]);
    if (idx.length > prev.length * 0.7) break;
    lods.push({ I: idx, error: Math.max(err * scale, lods.at(-1).error * 1.1, 1e-4) });
  }
  const parts = lods.map((l) => {
    const q = compact(c.P, l.I);
    return { ...q, N: smoothNormals(q.P, q.I), error: l.error };
  });
  const count = parts.reduce((s, q) => s + q.P.length / 3, 0);
  const out = { name: `isle-${name}`, positions: new Float32Array(count * 3), normals: new Float32Array(count * 3), masks: new Uint8Array(count * 4), tint: new Uint8Array(count * 4), materials: new Uint8Array(count) };
  let base = 0;
  const levels = parts.map((q, k) => {
    const w = weather(name, q.P, q.N);
    if (!k) parts[0].W = w;
    for (let i = 0; i < q.P.length / 3; i++) {
      const to = base + i;
      out.positions.set(q.P.subarray(i * 3, i * 3 + 3), to * 3);
      out.normals.set(roundNormal(q.N[i * 3], q.N[i * 3 + 1], q.N[i * 3 + 2]), to * 3);
      const m = w.subarray(i * 12, i * 12 + 12);
      // Below a tenth of its depth the last mask tells how deep one looks into a joint (the qi, wgsl/surface.ts), above it water.
      const down = m[10] / 255;
      // Under the Ice-Fire Island it is heat, all the way up.
      const deep = b.chart || down > 0.10;
      const last = m[8] ? 0 : b.chart || down > 0.14 ? coarse(m[11], 16) : deep ? 0 : coarse(m[3], 32);
      out.masks.set([coarse(m[0], 16), coarse(m[1], 48), coarse(m[2], 32), last], to * 4);
      // The last byte: the way of the grain, that this is the mountains' jointed stone (crag), and what the last mask tells.
      out.tint.set([coarse(m[4], 12), coarse(m[5], 12), coarse(m[6], 12), m[8] ? 128 : (m[7] & ~3) | 64 | (deep ? 1 : 0)], to * 4);
      out.materials[to] = m[8] ? (m[8] === 2 ? ICE : EARTH) : ROCK;
    }
    const I = q.I.map((i) => i + base);
    // A face reads its last mask one way, by its first corner. Where the two meanings meet, neither says anything.
    for (let t = 0; t < I.length; t += 3) {
      const at = [I[t], I[t + 1], I[t + 2]];
      const deep = at.map((v) => out.materials[v] === ROCK && out.tint[v * 4 + 3] & 1);
      if (deep.some((d) => d !== deep[0])) for (const v of at) out.masks[v * 4 + 3] = 0;
    }
    base += q.P.length / 3;
    return { indices: I, error: q.error };
  });
  const mesh = buildMesh({ ...out, indices: levels[0].indices }, { lods: levels.slice(1) });
  const size = [0, 1, 2].map((k) => (mesh.bounds.hi[k] - mesh.bounds.lo[k]).toFixed(0)).join(" x ");
  console.log(`${name}: ${size} m, triangles ${mesh.lods.map((l) => l.tris).join("/")}, off by ${mesh.lods.map((l) => l.error.toFixed(2)).join("/")} m`);
  return { mesh, top: { P: parts[0].P, N: parts[0].N, I: parts[0].I, W: parts[0].W } };
}
