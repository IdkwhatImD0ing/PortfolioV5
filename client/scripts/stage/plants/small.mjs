// Everything lower than a tree: bushes, ferns, grass, ivy, hanging roots, moss, weeds and what has fallen.
// Each builder gives one mesh with its levels of detail; the ground is y = 0, walls are the plane z = 0 with the
// plant on the side of +z.
import { add, chance, clamp, cross, dot, materialId, Mesh, mix, mul, noise, sprays, square, sub, unit } from "./lib.mjs";

const UP = [0, 1, 0];
const pickAll = (layer, ...kinds) => sprays(layer, ...kinds);
const L = {
  azalea: pickAll("shrub", "spray"),
  bloom: pickAll("shrub", "bloom"),
  grey: pickAll("shrub", "spray2"),
  box: pickAll("shrub", "box"),
  bare: pickAll("shrub", "bare"),
  broad: pickAll("leaves", "spray"),
  bamboo: pickAll("leaves", "bamboo"),
  litter: pickAll("leaves", "litter"),
  weed: pickAll("leaves", "rosette"),
  frond: pickAll("fern", "frond"),
  moss: pickAll("fern", "moss"),
  tuft: pickAll("grass", "tuft"),
  head: pickAll("grass", "head"),
  dry: pickAll("grass", "dry"),
  lawn: pickAll("grass", "lawn"),
  plume: pickAll("grass", "plume").filter((s) => s.name !== "plume2"),
  strand: pickAll("ivy", "strand"),
  sprig: pickAll("ivy", "sprig"),
  mat: pickAll("ivy", "mat"),
  roots: pickAll("ivy", "roots"),
  petals: pickAll("blossom", "litter"),
};
const toneOf = (rng, spread = 0.14, warmth = 0.05) => {
  const l = 1 + rng.range(-spread, spread);
  const w = rng.bell(warmth);
  return [l * (1 + w), l, l * (1 - w * 1.2)];
};

/**
 * A round bush. kinds: what it is made of, [sprays, share]; r and h: its half width and height; n: sprays at full
 * detail; size: of a spray; stem: how far down the sprays start (0: from the foot, 1: from the skin).
 */
function bush(id, layer, seed, o) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId(layer);
  // The skin is a lumpy dome.
  const skin = (a, e) => {
    const d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
    const k = 1 + 0.28 * noise(d[0] * 2.3 + seed, d[1] * 2.3, d[2] * 2.3);
    return [d[0] * o.r * k, Math.max(0.03, d[1] * o.h * k), d[2] * o.r * k];
  };
  const mid = [0, o.h * 0.25, 0];
  const spray = (i, n, size, cuts) => {
    const e = Math.asin(clamp(mix(-0.05, 1, 1 - ((i + rng()) / n) ** 0.85)));
    // Two in five sit deeper, so that one looks into leaves and not through to the ground.
    const deep = i % 5 < 2 ? rng.range(0.5, 0.8) : 1;
    const p = mul(skin(i * 2.39996 + rng.bell(0.3), e), deep);
    const out = unit([p[0] / o.r, (p[1] / o.h) * 0.9 + 0.1, p[2] / o.r]);
    const x = unit(add(add(mul(out, 0.8), UP, o.rise ?? 0.35), [rng.bell(0.42), rng.bell(0.3), rng.bell(0.42)]));
    const [side, up] = square(x);
    const roll = rng.range(-1.2, 1.2);
    // Picks its kind by share.
    let pick = rng();
    const [list] = o.kinds.find(([, share]) => (pick -= share) < 0) ?? o.kinds[0];
    const s = rng.pick(list);
    const long = s.cuts[4][s.cuts[4].length - 1][0] * size;
    const c = toneOf(rng);
    const j = [rng.bell(1), rng.bell(1), rng.bell(1)];
    m.spray(s, add(p, x, -long * (o.sink ?? 0.55)), x, add(mul(side, Math.cos(roll)), up, Math.sin(roll)), {
      size, cuts, curl: rng.range(-0.3, 0.1), material: mat, tint: c,
      normal: (q, f) => unit(add(add(unit([(q[0] - mid[0]) / o.r, (q[1] - mid[1]) / o.h, (q[2] - mid[2]) / o.r]), dot(f, out) < 0 ? mul(f, -1) : f, 0.4), j, 0.12)),
      masks: (q, t) => [mix(0.3, 1, clamp(t * 0.8 + (q[1] / o.h) * 0.35)) * mix(0.55, 1, (deep - 0.5) * 2), 0, 0, clamp((q[1] / o.h) * 0.6 + t * 0.35)],
    });
  };
  [[0, o.n, 1, 3], [0.014, o.n * 0.45, 1.4, 3], [0.045, o.n * 0.18, 2.0, 2], [0.13, o.n * 0.07, 3.0, 2]].forEach(([error, n, k, cuts], i) => {
    m.level(i, error);
    for (let q = 0; q < Math.max(5, Math.round(n)); q++) spray(q, Math.max(5, Math.round(n)), o.size * k * rng.range(0.85, 1.15), cuts);
  });
  return m;
}

/** A fern: fronds rise from one heart and arch over. */
function fern(id, seed, { reach = 0.62, n = 19, wall = false } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("fern");
  const frond = (a, size, cuts) => {
    const lift = wall ? rng.range(0.1, 0.7) : rng.range(0.55, 1.15);
    const out = [Math.cos(a), 0, Math.sin(a)];
    const x = unit(add(mul(out, Math.cos(lift)), UP, Math.sin(lift)));
    const y = unit(add(cross(x, UP), UP, rng.bell(0.12)));
    const s = rng.pick(L.frond);
    const c = toneOf(rng, 0.2, 0.07);
    const face = cross(x, y);
    const arch = rng.range(0.42, 0.75) * (face[1] > 0 ? -1 : 1);
    m.spray(s, [out[0] * 0.02, -0.01, out[2] * 0.02], x, y, {
      size, cuts, curl: arch, material: mat, tint: (_, t) => mul(c, mix(0.55, 0.98, t)),
      normal: (q, f) => unit(add(f[1] < 0 ? mul(f, -1) : f, UP, 0.8)),
      masks: (q, t) => [mix(0.35, 1, clamp(t * 1.4)), 0, 0, t ** 1.5 * 0.8],
    });
  };
  [[0, n, 1, 4], [0.014, n * 0.6, 1.12, 3], [0.05, n * 0.4, 1.25, 2]].forEach(([error, k, g, cuts], i) => {
    m.level(i, error);
    const c = Math.max(4, Math.round(k));
    for (let q = 0; q < c; q++) {
      const a = wall ? mix(0.15, Math.PI - 0.15, (q + rng()) / c) : (q / c) * 6.283 + rng.bell(0.25);
      frond(a, (reach / 0.62) * g * rng.range(0.6, 1.1), cuts);
    }
  });
  return m;
}

/** Upright pictures of grass, crossed and leaning, over a patch of ground. spots: [x, z, size, list]. */
function grass(id, seed, spots, { error = [0, 0.012, 0.04, 0.12], keep = [1, 0.5, 0.24, 0.1], grow = [1, 1.25, 1.6, 2.2], cards = 3, lean = 0.28, crown, tips = 0.92 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("grass");
  error.forEach((e, lod) => {
    m.level(lod, e);
    const mine = spots.filter((_, i) => ((i * 0.618034) % 1) < keep[lod] || i === 0);
    for (const [x0, z0, size, list, up0 = 1] of mine) {
      const turn = rng.range(0, 3.14);
      const count = lod === 0 ? cards : lod === 1 ? 2 : lod === 2 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const a = turn + (k / count) * Math.PI + rng.bell(0.2);
        const x = [Math.cos(a), 0, Math.sin(a)];
        const f = [-Math.sin(a), 0, Math.cos(a)];
        const l = rng.bell(lean);
        const y = unit(add([0, 1, 0], f, l));
        const s = rng.pick(list);
        const g = size * grow[lod] * rng.range(0.85, 1.15);
        const c = toneOf(rng, 0.16, 0.08);
        const off = add([x0, 0, z0], f, rng.bell(0.05) * size);
        // A picture's middle foot is its root.
        m.spray(s, add(off, UP, -0.02), x, y, {
          size: g, cuts: lod === 0 ? 4 : lod === 1 ? 3 : 2, curl: l * 0.7 + rng.bell(0.12), material: mat, tint: (_, t) => mul(c, mix(0.5, tips, t)),
          normal: (q, n) => unit(add(add(UP, n, 0.25 * (rng.sign())), crown ? unit([q[0], 0.4, q[2]]) : [0, 0, 0], crown ?? 0)),
          masks: (q, t) => [mix(0.32 * up0, 1, clamp(t * 1.5)), 0, 0, t ** 1.6 * 0.9],
        });
      }
    }
  });
  return m;
}
const scatter = (rng, n, r, edge = 0.6) => Array.from({ length: n }, (_, i) => {
  const a = i * 2.39996 + rng.bell(0.3);
  const q = r * ((i + 0.5) / n) ** edge;
  return [Math.cos(a) * q, Math.sin(a) * q];
});

/**
 * Grass that has crept over the edge of a paving stone: roots along x behind z = 0, blades fallen over towards +z.
 */
function overhang(id, seed, { width = 1.1, n = 9, size = 0.5, list = [...L.lawn, ...L.tuft] } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("grass");
  [[0, 1, 1, 4], [0.014, 0.6, 1.2, 3], [0.045, 0.35, 1.5, 2]].forEach(([error, share, g, cuts], lod) => {
    m.level(lod, error);
    const c = Math.max(3, Math.round(n * share));
    for (let i = 0; i < c; i++) {
      const at = [mix(-0.5, 0.5, (i + rng.range(0.1, 0.9)) / c) * width, -0.015, rng.range(-0.16, 0.0)];
      const a = rng.bell(0.45);
      const x = [Math.cos(a), 0, Math.sin(a)];
      const f = [-Math.sin(a), 0, Math.cos(a)];
      const y = unit(add(mul(UP, rng.range(0.45, 1.0)), f, rng.range(0.35, 1.0)));
      const t0 = toneOf(rng, 0.14, 0.08);
      m.spray(rng.pick(list), at, x, y, {
        size: size * g * rng.range(0.6, 1.15), cuts, curl: 0.28, material: mat, tint: (_, t) => mul(t0, mix(0.5, 0.9, t)),
        normal: (q, k) => unit(add(UP, k[1] < 0 ? mul(k, -1) : k, 0.4)), masks: (_, t) => [mix(0.35, 1, clamp(t * 1.5)), 0, 0, t ** 1.6 * 0.5],
      });
    }
  });
  return m;
}

/** Ivy or roots over the face of a wall or the lip of a ledge. width metres across, drop metres down. */
function curtain(id, seed, { width = 1.4, strands = 9, drop = 1, mats = 2, list = L.strand, bend = 0.7 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("ivy");
  [[0, 1, 1, 4], [0.014, 0.6, 1.2, 3], [0.05, 0.4, 1.4, 2], [0.14, 0.2, 1.9, 2]].forEach(([error, share, g, cuts], lod) => {
    m.level(lod, error);
    const c = Math.max(2, Math.round(strands * share));
    for (let i = 0; i < c; i++) {
      const s = rng.pick(list);
      const x0 = mix(-0.5, 0.5, (i + rng.range(0.2, 0.8)) / c) * width;
      const z = rng.range(0.02, 0.09);
      const y = unit([1, 0, rng.bell(0.45)]);
      const x = unit(add([rng.bell(0.07), -1, 0.02], [0, 0, 0]));
      const t0 = toneOf(rng, 0.18, 0.06);
      const size = drop * g * rng.range(0.65, 1.2) * (1 - 0.35 * Math.abs((x0 / width) * 2) ** 2);
      m.spray(s, [x0, rng.range(-0.02, 0.1), z], x, y, {
        size, cuts, curl: rng.range(-0.05, 0.08), material: mat, tint: t0,
        normal: (q, f) => unit(add(add([0, 0.35, 1], f[2] < 0 ? mul(f, -1) : f, 0.4), [q[0] * 0.6, 0, 0])),
        masks: (q, t, h) => [mix(0.55, 1, clamp(t * 1.2 + 0.2)) * (0.8 + 0.2 * h), 0, 0, t ** 1.3 * bend],
      });
    }
    for (let i = 0; i < Math.round(mats * Math.max(0.5, share)); i++) {
      const s = rng.pick(L.mat);
      const a = rng.range(0, 6.28);
      const x = [Math.cos(a), Math.sin(a), 0];
      m.spray(s, [mix(-0.4, 0.4, (i + rng()) / mats) * width, rng.range(-0.18, 0.05), rng.range(0.03, 0.07)], x, [-x[1], x[0], 0.12], {
        size: g * rng.range(0.8, 1.15), cuts: Math.min(3, cuts), curl: -0.08, material: mat, tint: toneOf(rng, 0.18, 0.06),
        normal: (q) => unit([q[0] * 0.5, 0.45, 1]), masks: () => [0.85, 0, 0, 0.08],
      });
    }
  });
  return m;
}
/** Ivy that has taken a wall: flat rosettes of leaves, thinning towards the rim. */
function creeper(id, seed, r = 0.8, n = 13) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("ivy");
  [[0, 1, 1, 4], [0.014, 0.6, 1.25, 3], [0.05, 0.35, 1.6, 2], [0.14, 0.18, 2.2, 2]].forEach(([error, share, g, cuts], lod) => {
    m.level(lod, error);
    const c = Math.max(2, Math.round(n * share));
    scatter(rng, c, r, 0.55).forEach(([x0, y0], i) => {
      const rim = i / c > 0.55;
      const s = rng.pick(rim ? [...L.sprig, ...L.sprig, ...L.mat] : L.mat);
      const a = rim ? Math.atan2(y0, x0) + rng.bell(0.5) : rng.range(0, 6.28);
      const x = [Math.cos(a), Math.sin(a), 0];
      const f = rng.range(0.03, 0.10) * (rim ? 0.6 : 1);
      m.spray(s, [x0 * 0.85, y0 * 0.85, f], x, unit([-x[1], x[0], rng.bell(0.16)]), {
        size: g * rng.range(0.8, 1.2), cuts, curl: rng.range(-0.1, 0.05), material: mat, tint: toneOf(rng, 0.2, 0.06),
        normal: (q) => unit(add([q[0] * 0.35, 0.3 + q[1] * 0.3, 1], [rng.bell(1), rng.bell(1), 0], 0.1)), masks: () => [rng.range(0.7, 1), 0, 0, 0.06],
      });
    });
  });
  return m;
}

/** Pictures flat on the ground: dead leaves, needles, petals. */
function fallen(id, seed, layer, list, { r = 0.8, n = 7, size = [0.8, 1.3], lift = 0.012 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId(layer);
  [[0, n], [0.05, Math.ceil(n * 0.6)]].forEach(([error, c], lod) => {
    m.level(lod, error);
    scatter(rng, c, r, 0.6).forEach(([x0, z0], i) => {
      const a = rng.range(0, 6.28);
      const x = [Math.cos(a), 0, Math.sin(a)];
      m.spray(rng.pick(list), [x0, lift + i * 0.0025, z0], x, unit([-x[2], rng.bell(0.02), x[0]]), {
        size: rng.range(...size) * (lod ? 1.25 : 1), cuts: lod ? 2 : 3, material: mat, tint: toneOf(rng, 0.2, 0.05), normal: () => UP, masks: () => [0.9, 0, 0, 0],
      });
    });
  });
  return m;
}
/** Low weeds between stones: rosettes and a few blades. */
function weeds(id, seed, { r = 0.22, n = 4 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("leaves");
  [[0, n, 3], [0.03, Math.ceil(n / 2), 2]].forEach(([error, c, cuts], lod) => {
    m.level(lod, error);
    scatter(rng, c, r, 0.7).forEach(([x0, z0]) => {
      const a = rng.range(0, 6.28);
      const y1 = unit([rng.bell(0.3), 1, rng.bell(0.3)]);
      const x = unit(cross(y1, [Math.cos(a), 0, Math.sin(a)]));
      m.spray(rng.pick(L.weed), [x0, 0.035, z0], x, cross(y1, x), {
        size: rng.range(0.6, 1.1), cuts, curl: 0.12, material: mat, tint: mul(toneOf(rng, 0.2, 0.07), 0.85), normal: (q) => unit([q[0] - x0, 0.25, q[2] - z0]), masks: () => [0.85, 0, 0, 0.15],
      });
    });
  });
  return m;
}

/** A cushion of moss: a low lumpy dome, mossy all over. Solid. */
function cushion(id, seed, r = 0.32, h = 0.13) {
  const rng = chance(seed);
  const m = new Mesh(id).level(0);
  const mat = materialId("boulder");
  const [R, A] = [9, 22];
  const at = (i, j) => {
    const q = i / R;
    const a = (j / A) * 6.28318;
    const rim = r * (1 + 0.3 * noise(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, 0));
    const x = Math.cos(a) * rim * q;
    const z = Math.sin(a) * rim * q;
    return [x, h * Math.sqrt(Math.max(0, 1 - q ** 2.4)) * (1 + 0.45 * noise(x * 9 + seed, 0, z * 9)) - 0.03, z];
  };
  for (let i = 0; i <= R; i++) for (let j = 0; j < A; j++) {
    const p = at(i, j);
    const [a, b, c, d] = [at(Math.min(R, i + 0.5), j), at(Math.max(0, i - 0.5), j), at(Math.max(i, 0.3), j + 0.5), at(Math.max(i, 0.3), j - 0.5)];
    const n = i === 0 ? UP : unit(cross(sub(c, d), sub(a, b)));
    m.vertex(p, n[1] < 0 ? mul(n, -1) : n, [0, 0], mat, [mix(1, 0.55, (i / R) ** 3), 0, 1, 0], mul(toneOf(rng, 0.03, 0.01), 0.9));
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) {
    const [a, b] = [i * A + j, i * A + ((j + 1) % A)];
    m.tri(a, b, a + A);
    m.tri(b, b + A, a + A);
  }
  return m;
}

/** name -> { mesh, solid } */
export function smallPlants() {
  const out = {};
  const leaf = (m) => (out[m.name] = { mesh: m });
  leaf(bush("azalea-a", "shrub", 201, { r: 0.55, h: 0.62, n: 150, size: 0.82, kinds: [[L.azalea, 0.94], [L.bare, 0.06]] }));
  leaf(bush("azalea-b", "shrub", 202, { r: 0.75, h: 0.7, n: 210, size: 0.86, kinds: [[L.azalea, 1]] }));
  leaf(bush("azalea-bloom", "shrub", 203, { r: 0.6, h: 0.7, n: 165, size: 0.84, kinds: [[L.azalea, 0.62], [L.bloom, 0.38]] }));
  leaf(bush("box-a", "shrub", 204, { r: 0.45, h: 0.55, n: 170, size: 0.72, kinds: [[L.box, 1]], rise: 0.6 }));
  leaf(bush("grey-a", "shrub", 205, { r: 0.7, h: 0.95, n: 140, size: 1.0, kinds: [[L.grey, 0.86], [L.bare, 0.14]], rise: 0.9 }));
  leaf(bush("broad-a", "leaves", 206, { r: 0.8, h: 1.1, n: 130, size: 0.95, kinds: [[L.broad, 1]], rise: 0.5 }));
  // What clings to rock: low rhododendron flat against the wind, and half-bare scrub.
  leaf(bush("rhodo-a", "shrub", 208, { r: 0.8, h: 0.5, n: 175, size: 0.8, kinds: [[L.azalea, 0.9], [L.bare, 0.1]], rise: 0.6 }));
  leaf(bush("rhodo-b", "leaves", 209, { r: 0.62, h: 0.62, n: 95, size: 0.72, kinds: [[L.broad, 1]], rise: 0.7 }));
  leaf(bush("scrub-a", "shrub", 210, { r: 0.6, h: 0.7, n: 95, size: 0.95, kinds: [[L.bare, 0.45], [L.grey, 0.3], [L.azalea, 0.25]], rise: 0.9 }));
  leaf(bush("bamboo-a", "leaves", 207, { r: 0.55, h: 1.5, n: 110, size: 1.15, kinds: [[L.bamboo, 1]], rise: 0.8, sink: 0.4 }));
  for (const [id, seed, o] of [["fern-a", 211, {}], ["fern-b", 212, { reach: 0.8, n: 24 }], ["fern-c", 213, { reach: 0.42, n: 15 }], ["fern-wall", 214, { reach: 0.55, n: 14, wall: true }]]) leaf(fern(id, seed, o));
  {
    const rng = chance(221);
    const ring = (n, r, size, list, e) => scatter(rng, n, r, e).map(([x, z]) => [x, z, size * rng.range(0.7, 1.2), rng.pick([list])]);
    leaf(grass("tuft-a", 221, ring(5, 0.12, 0.95, L.tuft), { crown: 0.5 }));
    leaf(grass("tuft-b", 222, ring(7, 0.2, 1.25, [...L.tuft, ...L.tuft, ...L.head]), { crown: 0.5 }));
    leaf(grass("tuft-dry", 223, ring(6, 0.16, 1.15, [...L.dry, ...L.tuft]), { crown: 0.5 }));
    // Tussocks: many blades out of one foot, arching to all sides.
    leaf(grass("tussock-a", 224, ring(15, 0.3, 1.15, [...L.tuft, ...L.tuft, ...L.dry.slice(0, 1)], 0.7), { cards: 2, crown: 0.7, lean: 0.4 }));
    leaf(grass("tussock-b", 225, ring(12, 0.24, 1.6, [...L.tuft, ...L.head], 0.7), { cards: 2, crown: 0.6, lean: 0.34 }));
    leaf(grass("tussock-dry", 230, ring(13, 0.28, 1.25, [...L.dry, ...L.dry, ...L.tuft], 0.7), { cards: 2, crown: 0.7, lean: 0.42, tips: 0.85 }));
    leaf(grass("sward-a", 226, ring(40, 0.8, 0.85, [...L.lawn, ...L.lawn, ...L.lawn, ...L.tuft.slice(0, 1)]).map((s) => (s[3].length > 4 ? s : s)), { cards: 2, lean: 0.22 }));
    leaf(grass("joint-a", 227, Array.from({ length: 7 }, (_, i) => [mix(-0.5, 0.5, (i + rng()) / 7), rng.bell(0.015), rng.range(0.35, 0.75), L.lawn]), { cards: 1, lean: 0.35 }));
    leaf(grass("joint-b", 228, Array.from({ length: 5 }, (_, i) => [mix(-0.3, 0.3, (i + rng()) / 5), rng.bell(0.02), rng.range(0.3, 0.5), i % 2 ? L.tuft : L.lawn]), { cards: 2, lean: 0.35 }));
    // Silver grass: chest high, with plumes that catch the sun.
    const tall = grass("silver-a", 229, [...ring(10, 0.22, 2.5, [...L.tuft, ...L.dry]), ...ring(11, 0.2, 2.6, L.plume, 0.8)], { cards: 1, lean: 0.24, keep: [1, 0.62, 0.4, 0.2], grow: [1, 1.05, 1.2, 1.5], crown: 0.5 });
    leaf(tall);
    leaf(overhang("rim-a", 236));
    leaf(overhang("rim-b", 237, { width: 0.7, n: 6, size: 0.65 }));
  }
  leaf(curtain("ivy-hang-a", 231, { width: 1.5, strands: 10, drop: 1.25, mats: 3 }));
  leaf(curtain("ivy-hang-b", 232, { width: 1.1, strands: 7, drop: 0.85, mats: 3 }));
  leaf(creeper("ivy-wall-a", 233, 0.95, 16));
  leaf(creeper("ivy-wall-b", 234, 0.6, 9));
  leaf(curtain("roots-hang", 235, { width: 1.3, strands: 8, drop: 1.3, mats: 0, list: L.roots, bend: 0.4 }));
  leaf(fallen("litter-a", 241, "leaves", [L.litter[0], L.litter[1]], { r: 0.75, n: 7 }));
  leaf(fallen("litter-b", 242, "leaves", [L.litter[2], L.litter[2], L.litter[1]], { r: 0.9, n: 8 }));
  leaf(fallen("petals-a", 243, "blossom", L.petals, { r: 1.0, n: 9, size: [0.8, 1.4] }));
  leaf(weeds("weeds-a", 251));
  leaf(weeds("weeds-b", 252, { r: 0.35, n: 6 }));
  out["moss-a"] = { mesh: cushion("moss-a", 261), solid: true };
  out["moss-c"] = { mesh: cushion("moss-c", 263, 0.24, 0.07), solid: true };
  out["moss-b"] = { mesh: cushion("moss-b", 262, 0.5, 0.16), solid: true };
  return out;
}
