// What grows on an island, and where: trees on its ground, pines that lean out of its walls, ivy and roots over its rim.
import { LaterBed } from "../plants/beds.mjs";
import { BODIES } from "./bodies.mjs";
import { add, chance, chain, clamp, cross, materialId, matrix, Mesh, mix, noise, square, unit } from "../plants/lib.mjs";

const UP = [0, 1, 0];
const facing = (p, [dx, dz], s) => {
  const l = Math.hypot(dx, dz) || 1;
  const x = [dx / l, 0, dz / l];
  return matrix(x, UP, cross(x, UP), s, p);
};
const lying = (p, n, a, s) => {
  const y = unit(n);
  const [x0] = square(y, [Math.cos(a), 0, Math.sin(a)]);
  return matrix(x0, y, cross(x0, y), s, p);
};
/** On a wall that faces n: x along it, z away from it. */
const against = (p, n, s, lean = 0) => {
  const z = unit([n[0], n[1] * lean, n[2]]);
  const x = unit(cross(UP, z));
  return matrix(x, cross(z, x), z, s, p);
};

/** Everything set down through it goes with one island: its mover, its frames, its shadow. */
export class IsleBed extends LaterBed {
  with = {};
  put(mesh, matrix, o = {}) {
    const { flags = 1, ...rest } = { ...o };
    const [r, g, b] = this.with.tint ?? [1, 1, 1];
    rest.tint = (rest.tint ?? [1, 1, 1]).map((v, k) => v * [r, g, b][k]);
    super.put(mesh, matrix, { ...rest, coarse: false, range: this.with.range, mover: this.with.mover, flags: this.with.shade ? flags : 0 });
  }
}

/** A handful of roots that grope over the edge and end in the air. */
const roots = (id, seed) => {
  const rng = chance(seed);
  const m = new Mesh(id);
  const lines = Array.from({ length: 13 }, () => {
    let p = [rng.range(-1.7, 1.7), rng.range(0.1, 0.7), -0.8];
    const l = rng.range(1.4, 5.5) * (0.5 + 0.5 * rng());
    const drift = rng.bell(0.05);
    const pts = [p];
    for (let y = 0; y < l; y += 0.55) {
      const over = clamp(1 - y / 1.4);
      p = add(p, [drift + rng.bell(0.11), mix(-0.55, -0.12, over), mix(rng.bell(0.09), 0.36, over)]);
      pts.push(p);
    }
    return { pts, r: rng.range(0.03, 0.085) };
  });
  [[0, 5, 1], [0.03, 3, 1], [0.09, 3, 0.6]].forEach(([error, sides, share], lod) => {
    m.level(lod, error);
    lines.forEach((o, i) => {
      if (i / lines.length >= share) return;
      const pts = lod ? o.pts.filter((_, k) => k % (lod + 1) === 0 || k === o.pts.length - 1) : o.pts;
      if (pts.length > 1) m.tube(pts, (t) => o.r * (1 - 0.86 * t), sides, { material: materialId("bark_old"), repeat: 0.5, tint: () => [1.05, 0.94, 0.82], masks: (t) => [0.8, 0, 0, 0.35 * t] });
    });
  });
  return m.wood({ wind: true });
};
let made;
const rootKinds = () => (made ??= [roots("isle-roots-a", 71), roots("isle-roots-b", 72)]);

/** Turns a body's own place into the world. */
export function stand(isle) {
  const a = (isle.yaw * Math.PI) / 180;
  const [c, s] = [Math.cos(a) * isle.size, Math.sin(a) * isle.size];
  return [c, 0, s, isle.at[0], 0, isle.size, 0, isle.at[1], -s, 0, c, isle.at[2]];
}

/**
 * Plants an island. top: the body's surface (stone.mjs); near: how near the flight comes to it, metres.
 * Trees stand a little smaller than they would, which makes the island larger.
 */
export function plant(bed, isle, top, near, seats) {
  const rng = chance(isle.name.split("").reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 99991, 7));
  const m = stand(isle);
  const place = (p) => [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
  const way = (n) => unit([0, 4, 8].map((r) => m[r] * n[0] + m[r + 1] * n[1] + m[r + 2] * n[2]));
  const { P, I, W } = top;
  const taken = [];
  const free = (p, r) => {
    for (const [q, s] of taken) if (Math.hypot(p[0] - q[0], p[2] - q[2]) < r + s && Math.abs(p[1] - q[1]) < 6) return false;
    taken.push([p, r]);
    return true;
  };
  const clear = (p, r) => seats.every((s) => Math.hypot(p[0] - s[0], p[2] - s[1]) > s[2] + r);
  const count = { trees: 0, wall: 0, ivy: 0, low: 0 };
  const tone = (spread, k = 1) => {
    const l = k * rng.range(1 - spread, 1 + spread);
    return [l * rng.range(1.0, 1.14), l * 1.05, l * rng.range(0.86, 0.98)];
  };
  const list = [];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
    const v = [a, b, c].map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    const n0 = cross([0, 1, 2].map((k) => v[1][k] - v[0][k]), [0, 1, 2].map((k) => v[2][k] - v[0][k]));
    const area = (Math.hypot(...n0) / 2) * isle.size ** 2;
    list.push({ v, n: unit(n0), area, earth: W[a * 12 + 8] + W[b * 12 + 8] + W[c * 12 + 8] > 1, rim: (W[a * 12 + 9] - 128) / 4, down: W[a * 12 + 10] / 255, open: W[a * 12] / 255 });
  }
  const each = (per100, test, set) => {
    for (const f of list) {
      const want = (test(f) * f.area * per100) / 100;
      for (let k = Math.floor(want + rng()); k > 0; k--) {
        let [u, w] = [rng(), rng()];
        if (u + w > 1) [u, w] = [1 - u, 1 - w];
        const p = [0, 1, 2].map((j) => f.v[0][j] + (f.v[1][j] - f.v[0][j]) * u + (f.v[2][j] - f.v[0][j]) * w);
        set(p, f);
      }
    }
  };
  const dense = isle.trees ?? 2.5;
  const far = near > 130;
  const PINES = ["peak-a", "peak-b", "peak-c", "peak-f", "peak-h", "peak-d"];
  // The old pine in a broken-out middle, and those that stand in a row along a deck. They come first, so that nothing is in their way.
  const { pine, row } = BODIES[isle.body];
  if (pine) {
    const [x, y, z, tall] = pine;
    const q = place([x, y, z]);
    taken.push([q, 0.2 * tall * isle.size]);
    bed.plant("peak-a", facing(q, [0.6, 1], (tall * isle.size) / 9.5), { tint: tone(0.05, 1.05), phase: q[0] });
    bed.plant("peak-g", facing(add(q, UP, -0.3), [-1, 0.4], (0.5 * tall * isle.size) / 5), { tint: tone(0.05, 1.05), phase: q[2] });
  }
  if (row) {
    const ground = (x, z) => {
      let y = null;
      for (const f of list) {
        const [a, b, c] = f.v;
        if (f.n[1] < 0.4) continue;
        const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
        const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
        const w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
        if (u >= 0 && w >= 0 && u + w <= 1) y = Math.max(y ?? -1e9, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * w);
      }
      return y;
    };
    for (let i = 0; i < row.n; i++) {
      const t = (i + rng.range(-0.22, 0.22)) / (row.n - 1);
      const [x, z] = [0, 1].map((k) => mix(row.from[k], row.to[k], t) + rng.bell(0.5));
      const y = ground(x, z);
      if (y === null) continue;
      const q = place([x, y, z]);
      taken.push([q, 2.6]);
      bed.plant(PINES[(i * 2 + (i > 4 ? 1 : 0)) % 5], facing(add(q, UP, -0.25), [rng.bell(1), 1], rng.range(1.25, 1.65) * Math.max(0.75, isle.size)), { tint: tone(0.12, 1.08), phase: q[0] });
    }
  }
  // Trees on the ground, thicker in some places than in others.
  each(dense * 2.2, (f) => (f.n[1] > 0.72 ? clamp(0.75 + 1.5 * noise(f.v[0][0] / 17 + 5, 1, f.v[0][2] / 17), 0.1, 1.5) * (f.earth ? 1 : 0.35) : 0), (p, f) => {
    const q = place(p);
    const w = way(f.n);
    const out = [w[0] + rng.bell(0.6), w[2] + rng.bell(0.6)];
    const tall = rng() ** 1.5;
    const s = mix(0.42, 0.86, tall);
    if (!clear(p, 2.4 / isle.size) || !free(q, 1.5 * s)) return;
    if (!far) {
      const id = rng.pick(["mid-a", "mid-c", "mid-e", "mid-h", "mid-g", "cliff-c", "cliff-e", "cliff-f"]);
      bed.tree(id, facing(add(q, UP, -0.15), out, mix(0.6, 1.05, tall)), { tint: tone(0.14, 1.2), phase: q[0], clear: true });
    } else if (rng() < 0.32) bed.plant(rng.pick(["peak-round-a", "peak-round-b", "peak-round-a"]), facing(add(q, UP, -0.2), out, s * 1.05), { tint: tone(0.2, 1.12), phase: q[0] });
    else bed.plant(rng.pick(PINES), facing(add(q, UP, -0.2), out, s), { tint: tone(0.16, 1.12), phase: q[0] });
    count.trees++;
  });
  // Low growth between them.
  each(dense * (far ? 1.6 : 5), (f) => (f.n[1] > 0.6 ? 1 : f.n[1] > 0.35 ? 0.4 : 0) * (f.down < 0.05 ? 1 : 0), (p, f) => {
    const q = place(p);
    if (!clear(p, 0.6 / isle.size)) return;
    if (far) bed.plant(rng.pick(["peak-scrub", "peak-scrub", "peak-round-b"]), facing(add(q, UP, -0.15), [rng.bell(1), rng.bell(1)], rng.range(0.25, 0.6)), { tint: tone(0.2, 1.1), phase: q[0], flags: 0 });
    else bed.plant(rng.pick(["rhodo-a", "scrub-a", "azalea-b", "tussock-a", "tussock-b", "fern-a", "tuft-b"]), lying(q, mix(way(f.n), UP, 0.5), rng.range(0, 6.28), rng.range(0.9, 1.9)), { tint: tone(0.18, 1.1), phase: q[0], flags: 0 });
    count.low++;
  });
  // Pines that lean out of the walls, up high.
  each(dense * 0.34, (f) => (Math.abs(f.n[1]) < 0.55 && f.down < 0.3 && f.open > 0.42 ? 1 : 0), (p, f) => {
    const q = place(p);
    const w = way(f.n);
    if (!free(q, 1.6)) return;
    if (!far) bed.tree(rng.pick(["cliff-a", "cliff-g", "cliff-c", "cliff-b", "cliff-d"]), facing(add(q, w, -0.2), [w[0], w[2]], rng.range(0.8, 1.5)), { tint: tone(0.14, 1.2), phase: q[0], clear: true });
    else bed.plant(rng.pick(["peak-g", "peak-g", "peak-d", "peak-scrub"]), facing(add(q, w, -0.35), [w[0], w[2]], rng.range(0.3, 0.62)), { tint: tone(0.16, 1.1), phase: q[0], flags: 0 });
    count.wall++;
  });
  // Over the rim: ivy, and the roots of what stands above.
  each(dense * 1.5, (f) => (Math.abs(f.n[1]) < 0.6 && f.rim > -6 && f.down < 0.10 ? 1 : 0), (p, f) => {
    const q = place(p);
    const w = way(f.n);
    if (Math.hypot(w[0], w[2]) < 0.5) return;
    const dice = rng();
    // On sunlit stone ivy looks chalky unless it is darker and warmer than its picture.
    const l = rng.range(0.78, 1.1);
    const ivy = [l * 1.02, l * 0.96, l * 0.6];
    if (dice < (far ? 0.12 : 0.34)) bed.put(rng.pick(rootKinds()), against(add(q, UP, 0.5), w, rng.range(0.8, 1.4)), { flags: 0, phase: q[0] });
    else if (dice < 0.62) bed.plant(rng.pick(far ? ["shelf-a", "fringe-b"] : ["fringe-a", "fringe-b", "shelf-a", "shelf-b"]), against(add(q, w, -0.1), w, rng.range(0.7, 1.2)), { tint: tone(0.16, 1.1), phase: q[0], flags: 0 });
    else bed.plant(rng.pick(far ? ["vine-a", "vine-d"] : ["vine-a", "vine-b", "vine-d", "vine-c"]), against(add(q, w, 0.02), w, rng.range(0.8, 1.5) * (far ? 1.3 : 1), 0.4), { tint: ivy, phase: q[0], flags: 0 });
    count.ivy++;
  });
  return count;
}
void chain;
