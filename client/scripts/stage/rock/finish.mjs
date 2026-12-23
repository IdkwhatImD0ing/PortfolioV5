// Thread side of the rock maker: joins the bricks of a body, thins the mesh to what the flight can resolve,
// and cuts the result into pieces with their levels of detail.
import os from "node:os";
import { parentPort } from "node:worker_threads";
import { MeshoptSimplifier } from "meshoptimizer";
import { buildMesh } from "../pack-lib.mjs";

os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

/** One pixel of the widest screen we care about (1440 lines), radians. */
const PIXEL = 0.000425;

/**
 * Distance from a box to the nearest place of the flight. A place is a point and the way the camera looks there:
 * what stands beside or behind it is only seen by a visitor who turns his head, and counts as `aside` times as far.
 */
function away(lo, hi, places, aside) {
  const mid = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const half = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  let best = Infinity;
  for (let i = 0; i < places.length; i += 6) {
    let s = 0;
    let along = 0;
    let far = 0;
    for (let k = 0; k < 3; k++) {
      const d = Math.max(lo[k] - places[i + k], 0, places[i + k] - hi[k]);
      s += d * d;
      const m = mid[k] - places[i + k];
      along += m * places[i + 3 + k];
      far += m * m;
    }
    far = Math.sqrt(far);
    // The sine of how much of the box could still reach into the view.
    const front = along / (far || 1) + half / Math.max(far, half);
    const d = Math.sqrt(s) * (front > 0.68 ? 1 : aside);
    if (d < best) best = d;
  }
  return best;
}

function join(points, quads) {
  const n = points.length / 4;
  const ids = new Uint32Array(points.buffer);
  let size = 1;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  const slot = (id) => Math.imul(id ^ (id >>> 15), 0x9e3779b1) >>> 0;
  for (let i = 0; i < n; i++) {
    let h = slot(ids[i * 4 + 3]) & (size - 1);
    while (table[h] >= 0) h = (h + 1) & (size - 1);
    table[h] = i;
  }
  const find = (id) => {
    let h = slot(id) & (size - 1);
    while (table[h] >= 0) {
      if (ids[table[h] * 4 + 3] === id) return table[h];
      h = (h + 1) & (size - 1);
    }
    return -1;
  };
  const P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) P.set(points.subarray(i * 4, i * 4 + 3), i * 3);
  const I = new Uint32Array((quads.length / 4) * 6);
  let m = 0;
  const normal = (a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1e-9;
    return [x / l, y / l, z / l];
  };
  const agree = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  for (let i = 0; i < quads.length; i += 4) {
    const [a, b, c, d] = [find(quads[i]), find(quads[i + 1]), find(quads[i + 2]), find(quads[i + 3])];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    // Split along the diagonal that bends less, so ridges run along edges.
    const one = agree(normal(a, b, c), normal(a, c, d)) >= agree(normal(a, b, d), normal(b, c, d));
    const t = one ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    for (let k = 0; k < 6; k += 3) if (t[k] !== t[k + 1] && t[k + 1] !== t[k + 2] && t[k] !== t[k + 2]) {
      I[m++] = t[k];
      I[m++] = t[k + 1];
      I[m++] = t[k + 2];
    }
  }
  return { P, I: I.slice(0, m) };
}

/**
 * Keeps what hangs together with the mountain's foot. The rest is hollows nobody can see into and lumps left
 * hanging in the air. `small`: instead keep every piece with at least this many triangles (loose blocks).
 */
function rooted(P, I, foot, small) {
  const up = new Int32Array(P.length / 3).map((_, i) => i);
  const top = (i) => {
    while (up[i] !== i) {
      up[i] = up[up[i]];
      i = up[i];
    }
    return i;
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = top(I[t]);
    const b = top(I[t + 1]);
    if (a !== b) up[b] = a;
    const c = top(I[t + 2]);
    const d = top(a);
    if (c !== d) up[c] = d;
  }
  const count = new Uint32Array(up.length);
  const low = new Float32Array(up.length).fill(Infinity);
  for (let t = 0; t < I.length; t++) {
    const r = top(I[t]);
    count[r]++;
    low[r] = Math.min(low[r], P[I[t] * 3 + 1]);
  }
  const J = new Uint32Array(I.length);
  let n = 0;
  for (let t = 0; t < I.length; t += 3) {
    const r = top(I[t]);
    if (small ? count[r] < small * 3 : low[r] > foot) continue;
    J[n] = I[t];
    J[n + 1] = I[t + 1];
    J[n + 2] = I[t + 2];
    n += 3;
  }
  return J.slice(0, n);
}

/**
 * Drops every piece that touches nothing: thinning can cut the neck of a block and leave it in the air. A piece may stay
 * when it reaches down to `foot`, or when some point of it lies within `gap` metres of a piece that stays.
 */
function touching(P, I, foot, gap) {
  const up = new Int32Array(P.length / 3).map((_, i) => i);
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  // Points in the same place are one point here, whatever number they have.
  const place = new Map();
  for (const i of I) {
    const k = `${Math.round(P[i * 3] * 50)},${Math.round(P[i * 3 + 1] * 50)},${Math.round(P[i * 3 + 2] * 50)}`;
    const j = place.get(k);
    if (j === undefined) place.set(k, i);
    else if (top(i) !== top(j)) up[top(i)] = top(j);
  }
  for (let t = 0; t < I.length; t += 3) for (const q of [I[t + 1], I[t + 2]]) if (top(I[t]) !== top(q)) up[top(q)] = top(I[t]);
  const parts = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const r = top(I[t]);
    if (!parts.has(r)) parts.set(r, { list: [], low: Infinity });
    const p = parts.get(r);
    p.list.push(I[t], I[t + 1], I[t + 2]);
    for (let k = 0; k < 3; k++) p.low = Math.min(p.low, P[I[t + k] * 3 + 1]);
  }
  const all = [...parts.values()];
  const stays = all.filter((p) => p.low <= foot);
  let open = all.filter((p) => p.low > foot);
  let fresh = stays.slice();
  while (open.length && fresh.length) {
    // Points of the open pieces in cubes; the surface that stays is walked in steps of a gap and asks who is near.
    const cube = new Map();
    const key = (x, y, z) => `${Math.floor(x / gap)},${Math.floor(y / gap)},${Math.floor(z / gap)}`;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of open) for (const i of p.list) {
      const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      if (!cube.has(k)) cube.set(k, new Set());
      cube.get(k).add(p);
      for (let a = 0; a < 3; a++) {
        box[a] = Math.min(box[a], P[i * 3 + a] - gap);
        box[a + 3] = Math.max(box[a + 3], P[i * 3 + a] + gap);
      }
    }
    const found = new Set();
    const ask = (x, y, z) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const p of cube.get(key(x + a * gap, y + b * gap, z + c * gap)) ?? []) found.add(p);
    };
    for (const p of fresh) for (let t = 0; t < p.list.length; t += 3) {
      const [a, b, c] = [p.list[t] * 3, p.list[t + 1] * 3, p.list[t + 2] * 3];
      if ([0, 1, 2].some((k) => Math.max(P[a + k], P[b + k], P[c + k]) < box[k] || Math.min(P[a + k], P[b + k], P[c + k]) > box[k + 3])) continue;
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2])) / gap));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) ask(...[0, 1, 2].map((k) => P[a + k] + ((P[b + k] - P[a + k]) * i + (P[c + k] - P[a + k]) * j) / n));
    }
    fresh = [...found];
    stays.push(...fresh);
    open = open.filter((p) => !found.has(p));
  }
  return { I: Uint32Array.from(stays.flatMap((p) => p.list)), dropped: open.map((p) => ({ triangles: p.list.length / 3, at: [0, 1, 2].map((k) => Number(P[p.list[0] * 3 + k].toFixed(1))) })) };
}

/** Drops points no triangle uses. */
function compact(P, I) {
  const map = new Int32Array(P.length / 3).fill(-1);
  let n = 0;
  const J = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) {
    if (map[I[i]] < 0) map[I[i]] = n++;
    J[i] = map[I[i]];
  }
  const Q = new Float32Array(n * 3);
  const from = new Uint32Array(n);
  for (let i = 0; i < map.length; i++) if (map[i] >= 0) {
    Q[map[i] * 3] = P[i * 3];
    Q[map[i] * 3 + 1] = P[i * 3 + 1];
    Q[map[i] * 3 + 2] = P[i * 3 + 2];
    from[map[i]] = i;
  }
  return { P: Q, I: J, from };
}

/** Sorts triangles into cubes. Returns a list of index lists. */
function blocks(P, I, size, shift) {
  const map = new Map();
  const key = new Uint32Array(I.length / 3);
  let n = 0;
  for (let t = 0; t < key.length; t++) {
    const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3];
    const x = Math.floor((P[a] + P[b] + P[c]) / 3 / size + shift);
    const y = Math.floor((P[a + 1] + P[b + 1] + P[c + 1]) / 3 / size + shift);
    const z = Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / size + shift);
    const k = (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
    let id = map.get(k);
    if (id === undefined) map.set(k, (id = n++));
    key[t] = id;
  }
  const count = new Uint32Array(n);
  for (const k of key) count[k]++;
  const out = Array.from(count, (c) => new Uint32Array(c * 3));
  const at = new Uint32Array(n);
  for (let t = 0; t < key.length; t++) {
    const o = out[key[t]];
    const w = at[key[t]];
    o[w] = I[t * 3];
    o[w + 1] = I[t * 3 + 1];
    o[w + 2] = I[t * 3 + 2];
    at[key[t]] += 3;
  }
  return out;
}

function boundsOf(P, I) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const i of I) for (let k = 0; k < 3; k++) {
    const v = P[i * 3 + k];
    if (v < lo[k]) lo[k] = v;
    if (v > hi[k]) hi[k] = v;
  }
  return [lo, hi];
}

/** Thins a mesh block by block, each to the error its distance allows. Borders move with every round. */
function thin(P, I0, places, pixels, size, rounds, flat, aside) {
  let I = I0;
  const map = new Int32Array(P.length / 3).fill(-1);
  for (let r = 0; r < rounds; r++) {
    const parts = [];
    let total = 0;
    for (const list of blocks(P, I, size, r * 0.37 + 0.11)) {
      const local = new Uint32Array(list.length);
      const back = [];
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        if (map[v] < 0) {
          map[v] = back.length;
          back.push(v);
        }
        local[i] = map[v];
      }
      const Q = new Float32Array(back.length * 3);
      back.forEach((v, i) => {
        Q[i * 3] = P[v * 3];
        Q[i * 3 + 1] = P[v * 3 + 1];
        Q[i * 3 + 2] = P[v * 3 + 2];
        map[v] = -1;
      });
      const [lo, hi] = boundsOf(P, list);
      const error = flat || pixels * PIXEL * Math.max(3, away(lo, hi, places, aside)) * (r + 1 < rounds ? 0.6 : 1);
      const [idx] = MeshoptSimplifier.simplify(local, Q, 3, 0, error, ["LockBorder", "ErrorAbsolute", "Prune"]);
      const g = new Uint32Array(idx.length);
      for (let i = 0; i < g.length; i++) g[i] = back[idx[i]];
      parts.push(g);
      total += g.length;
    }
    const next = new Uint32Array(total);
    let at = 0;
    for (const g of parts) {
      next.set(g, at);
      at += g.length;
    }
    I = next;
  }
  return I;
}

/** Mean normal per point. */
function smoothNormals(P, I) {
  const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) {
      N[k] += x;
      N[k + 1] += y;
      N[k + 2] += z;
    }
  }
  for (let i = 0; i < N.length; i += 3) {
    const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
    N[i] /= l;
    N[i + 1] /= l;
    N[i + 2] /= l;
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
  let w = 1 - Math.abs(u) - Math.abs(v);
  if (w < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  const l = Math.hypot(u, v, w) || 1;
  return [u / l, v / l, w / l];
}
const coarse = (v, step) => Math.min(255, Math.round(v / step) * step);

/** One piece of the final mesh with its levels of detail, ready for the pack. The shader keeps its edges hard. */
function piece({ name, P, I, masks, tint, material, step, levels }) {
  const lods = [{ I, error: 0 }];
  let prev = I;
  const scale = MeshoptSimplifier.getScale(P, 3);
  while (lods.length < levels && prev.length > 3 * 150) {
    const [idx, err] = MeshoptSimplifier.simplify(prev, P, 3, Math.floor((prev.length * 0.25) / 3) * 3, 1, ["LockBorder"]);
    if (idx.length > prev.length * 0.7) break;
    lods.push({ I: idx, error: Math.max(err * scale, lods[lods.length - 1].error * 1.1, 1e-4) });
    prev = idx;
  }
  // Each level has its own normals, so its points come after those of the level before.
  const n = lods.reduce((s, l) => s + new Set(l.I).size, 0);
  const out = { name, positions: new Float32Array(n * 3), normals: new Float32Array(n * 3), masks: new Uint8Array(n * 4), tint: new Uint8Array(n * 4).fill(128), materials: new Uint8Array(n) };
  let base = 0;
  const levelsOut = lods.map((l) => {
    const c = compact(P, l.I);
    const N = smoothNormals(c.P, c.I);
    c.from.forEach((v, i) => {
      const o = base + i;
      for (let k = 0; k < 3; k++) out.positions[o * 3 + k] = P[v * 3 + k];
      out.normals.set(roundNormal(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), o * 3);
      out.masks[o * 4] = coarse(masks[v * 4], 16);
      out.masks[o * 4 + 1] = coarse(masks[v * 4 + 1], 48);
      out.masks[o * 4 + 2] = coarse(masks[v * 4 + 2], 32);
      out.masks[o * 4 + 3] = coarse(masks[v * 4 + 3], 32);
      for (let k = 0; k < 3; k++) out.tint[o * 4 + k] = coarse(tint[v * 4 + k], 12);
      out.tint[o * 4 + 3] = tint[v * 4 + 3] & ~3;
      out.materials[o] = material[v];
    });
    const indices = c.I.map((i) => i + base);
    base += c.from.length;
    return { indices, error: l.error };
  });
  return buildMesh({ ...out, indices: levelsOut[0].indices }, { lods: levelsOut.slice(1), step });
}

const jobs = {
  piece,
  body({ points, quads, acts, rounds, foot, small }) {
    const m = join(points, quads);
    const before = m.I.length / 3;
    const I0 = rooted(m.P, m.I, foot, small);
    const meshes = acts.map(({ places, pixels, size, flat, aside }) => {
      const t = thin(m.P, I0, places, pixels, size, rounds, flat, aside);
      // Thinning can cut the neck of a small block and leave it in the air.
      const held = small ? { I: t, dropped: [] } : touching(m.P, rooted(m.P, t, foot, 40), foot, 0.3);
      const c = compact(m.P, held.I);
      return { P: c.P, I: c.I, N: smoothNormals(c.P, c.I), dropped: held.dropped };
    });
    return { meshes, before };
  },
  pieces({ name, P, I, masks, tint, material, step, size, levels }) {
    const pick = (a, n, from) => {
      const o = new a.constructor(from.length * n);
      from.forEach((v, i) => {
        for (let q = 0; q < n; q++) o[i * n + q] = a[v * n + q];
      });
      return o;
    };
    return blocks(P, I, size, 0).map((list, k) => {
      const c = compact(P, list);
      return piece({ name: `${name}-${k}`, P: c.P, I: c.I, masks: pick(masks, 4, c.from), tint: pick(tint, 4, c.from), material: pick(material, 1, c.from), step, levels });
    });
  },
  /** What nobody sees only has to throw the right shadow. */
  shade({ name, P, I, error }) {
    const c = compact(P, I);
    const [idx] = MeshoptSimplifier.simplify(c.I, c.P, 3, 0, error, ["ErrorAbsolute", "Prune", "Permissive"]);
    if (idx.length < 9) return null;
    const d = compact(c.P, idx);
    const n = d.P.length / 3;
    return piece({ name, P: d.P, I: d.I, masks: new Uint8Array(n * 4), tint: new Uint8Array(n * 4).fill(128), material: new Uint8Array(n), step: 1 / 16, levels: 1 });
  },
};
parentPort.on("message", ({ id, job, arg }) => {
  try {
    parentPort.postMessage({ id, out: jobs[job](arg) });
  } catch (e) {
    parentPort.postMessage({ id, error: String(e.stack ?? e) });
  }
});
