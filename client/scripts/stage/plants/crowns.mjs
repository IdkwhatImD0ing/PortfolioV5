// Growth with a body. A crown that is only pictures has no light side and no shade side, and far off its pictures close
// to squares. Here every clump of leaves has a soft lumpy body inside (shell), which takes the light like a round thing
// and frays at its rim (surface.ts, leaf), and single sprays stand out of it where one is near enough to see them.
// Trees of the peaks, ivy that hangs, ivy that climbs, the tufts of the old cypresses, and what covers a garden's soil.
import { add, chance, clamp, cross, dot, materialId, Mesh, mix, mul, noise, sprays, square, sub, unit } from "./lib.mjs";
import { BARK_PATCH } from "./far.mjs";

const UP = [0, 1, 0];
/** What the fourth byte of a tint tells the shader: a soft body, as against 240 for any other leaf of the later stops (lib.mjs). */
const BODY = 200;
/** Where a layer's picture is thickest: middle and half width, in metres. */
const THICK = { ivy: ["mat0", 0, 0, 0.2], needles: ["mat46", 0.02, 0.02, 0.17] };
const SHEET = 2048;
const tone = (rng, spread = 0.14, warmth = 0.05) => {
  const l = 1 + rng.range(-spread, spread);
  const w = rng.bell(warmth);
  return [l * (1 + w), l, l * (1 - w * 1.2)];
};

/**
 * A lumpy body of leaves. c: its middle; r: half axes (x, y, z before the turn by yaw); rings and sides: how fine;
 * low: how far it reaches down, in shares of r[1]; dark: light left on the underside; bend: the wind's lever. bare: without
 * its underside, for what stands so far off that the next tree hides it.
 */
export function shell(m, { c, r, yaw = 0, rings = 2, sides = 6, seed = 1, layer = "ivy", tint = [1, 1, 1], low = 0.6, dark = 0.3, bend = 0, bump = 0.3, open = 1, bare = false }) {
  const [name, u0, v0, rad] = THICK[layer];
  const s = sprays(layer, "mat").find((q) => q.name === name).matrix;
  const mat = materialId(layer);
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const spin = seed * 1.7;
  const keep = m.mark;
  m.mark = BODY;
  const put = (th, a) => {
    const d = [Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)];
    const k = 1 + bump * (noise(d[0] * 1.6 + seed * 3.1, d[1] * 1.6 + seed, d[2] * 1.6) + 0.4 * noise(d[0] * 3.7, d[1] * 3.7 + seed * 5, d[2] * 3.7));
    const q = [d[0] * r[0] * k, d[1] * r[1] * k * (d[1] < 0 ? low : 1), d[2] * r[2] * k];
    const n0 = unit([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
    const turn = (p) => [p[0] * cy - p[2] * sy, p[1], p[0] * sy + p[2] * cy];
    const n = turn(unit(add(n0, UP, 0.12)));
    const w = (th / Math.PI) * rad * 1.05;
    const [px, py] = [u0 + Math.cos(a + spin) * w, v0 + Math.sin(a + spin) * w];
    const uv = [(s[0][0] * px + s[0][1] * py + s[0][2]) / SHEET, 1 - (s[1][0] * px + s[1][1] * py + s[1][2]) / SHEET];
    const lift = clamp(d[1] * 0.5 + 0.5);
    return m.vertex(add(c, turn(q)), n, uv, mat, [mix(dark, 1, lift ** 0.8) * open, 0, 0, bend], mul(tint, mix(0.72, 1.12, lift)));
  };
  const top = put(0, 0);
  let last = null;
  for (let i = 1; i <= rings; i++) {
    const row = Array.from({ length: sides }, (_, j) => put((Math.PI * i) / (rings + 0.8), ((j + (i % 2) * 0.5) / sides) * 6.28318));
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      if (!last) m.tri(top, row[k], row[j]);
      else if (i % 2) {
        m.tri(last[j], last[k], row[j]);
        m.tri(last[k], row[k], row[j]);
      } else {
        m.tri(last[j], last[k], row[k]);
        m.tri(last[j], row[k], row[j]);
      }
    }
    last = row;
  }
  m.mark = keep;
  if (bare) return;
  m.mark = BODY;
  const foot = put(Math.PI, 0);
  for (let j = 0; j < sides; j++) m.tri(last[j], last[(j + 1) % sides], foot);
  m.mark = keep;
}

/** Bark from the patch in the needles' sheet, so a far trunk needs no draw of its own. */
function trunk(m, points, r0, r1, sides, tint = [0.8, 0.74, 0.7]) {
  const [x0, y0, w, h] = BARK_PATCH;
  const mat = materialId("needles");
  const rows = points.map((p, i) => {
    const d = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
    const [s, u] = square(d, [0.1, 0.2, 1]);
    const r = mix(r0, r1, i / (points.length - 1));
    return Array.from({ length: sides + 1 }, (_, j) => {
      const a = (j / sides) * 6.28318;
      const o = add(mul(s, Math.cos(a)), u, Math.sin(a));
      return m.vertex(add(p, o, r), o, [(x0 + (j / sides) * w) / SHEET, (y0 + (i % 2) * h) / SHEET], mat, [0.7, 0, 0, 0], tint);
    });
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sides; j++) {
    m.tri(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
    m.tri(rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
  }
}

const at = (pts, t) => {
  const f = clamp(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  return mix(pts[i], pts[i + 1], f - i);
};
/**
 * The shapes a far tree can have. H: height; R: half width; n: clouds of needles; thick: their height to their width;
 * first: where the crown begins; lean: how far the top stands off to +x; wind: how strongly the boughs stream that way.
 */
const SHAPES = {
  "peak-a": { seed: 951, H: 9.5, R: 3.0, n: 5, thick: 0.34, first: 0.42, lean: 0.7, wind: 0.35 },
  "peak-b": { seed: 952, H: 7.4, R: 3.3, n: 4, thick: 0.36, first: 0.44, lean: 2.3, wind: 0.85 },
  "peak-c": { seed: 953, H: 9.6, R: 3.4, n: 5, thick: 0.38, first: 0.55, lean: -1.0, wind: 0.2, crook: 0.7 },
  "peak-d": { seed: 954, H: 6.0, R: 3.0, n: 5, thick: 0.55, first: 0.36, lean: 0.9, wind: 0.3 },
  "peak-e": { seed: 955, H: 9.6, R: 2.4, n: 7, thick: 0.62, first: 0.20, lean: 0.3, wind: 0.05, cone: true },
  "peak-f": { seed: 956, H: 8.2, R: 2.6, n: 4, thick: 0.42, first: 0.45, lean: 1.5, wind: 0.3, twin: 0.68 },
  "peak-g": { seed: 957, H: 5.0, R: 3.0, n: 4, thick: 0.42, first: 0.5, lean: 4.2, wind: 0.95 },
  "peak-h": { seed: 958, H: 7.0, R: 2.3, n: 6, thick: 0.5, first: 0.28, lean: 1.0, wind: 0.15, crook: 0.5 },
  "peak-round-a": { seed: 961, H: 6.0, R: 2.7, n: 6, thick: 0.8, first: 0.42, lean: 0.4, wind: 0.1, broad: true },
  "peak-round-b": { seed: 962, H: 3.6, R: 3.0, n: 6, thick: 0.62, first: 0.24, lean: 0.3, wind: 0.1, broad: true, low: true },
  "peak-scrub": { seed: 963, H: 2.1, R: 3.6, n: 7, thick: 0.5, first: 0.2, lean: 0, wind: 0, broad: true, low: true },
};
export const FAR_TREES = Object.keys(SHAPES);

/** A tree for heads, shelves and joints of the far rock, drawn three times as large as it is set out. */
export function farTree(id) {
  const o = SHAPES[id];
  const rng = chance(o.seed);
  const m = new Mesh(id);
  const layer = o.broad ? "ivy" : "needles";
  const base = o.broad ? [1.02, 1.12, 0.66] : [1.16, 1.14, 0.92];
  const stems = [];
  const lumps = [];
  const grow = (H, lean, turn, n, R) => {
    const kink = [rng.bell(0.3), rng.bell(0.3), rng.bell(0.3)].map((v) => v * (1 + 2 * (o.crook ?? 0)));
    const pts = [0, 0.3, 0.6, 1].map((t, i) => {
      const q = lean * t ** 1.4;
      const k = i && i < 3 ? kink[i] : 0;
      return [Math.cos(turn) * q - Math.sin(turn) * k, t * H * 0.93 - (i ? 0 : 0.7), Math.sin(turn) * q + Math.cos(turn) * k];
    });
    stems.push({ pts, r: 0.03 * H });
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 1;
      const t = mix(o.first, 0.97, o.low ? rng.range(0.3, 1) * 0.7 : u ** 0.85);
      const a = i * 2.39996 + rng.bell(0.4) + turn;
      const size = o.cone ? mix(1, 0.32, u) : o.broad ? rng.range(0.42, 0.66) : mix(0.72, 0.5, u) * rng.range(0.8, 1.25);
      const rx = R * size;
      const q = o.cone ? 0.12 * R : (u > 0.95 && !o.low ? 0.1 : o.low ? 0.72 * Math.sqrt((i + 0.4) / n) : mix(0.62, 0.35, u)) * R;
      const c = add(at(pts, t), [mix(Math.cos(a), Math.abs(Math.cos(a)), o.wind) * q, rng.bell(0.12), Math.sin(a) * q * (1 - 0.5 * o.wind)]);
      lumps.push({ c, r: [rx, rx * o.thick * rng.range(0.85, 1.2), rx * rng.range(0.62, 0.92)], yaw: -a, seed: o.seed % 50 + i * 7 + lumps.length, l: rng.range(0.84, 1.16), from: at(pts, Math.max(0.1, t - 0.1)) });
    }
  };
  grow(o.H, o.lean, 0, o.n, o.R);
  if (o.twin) grow(o.H * o.twin, 1.9, 2.5, 3, o.R * 0.8);
  const tall = Math.max(...lumps.map((l) => l.c[1]));
  const list = o.broad ? sprays("leaves", "spray") : [...sprays("needles", "wide"), ...sprays("needles", "side")];
  const mats = sprays("ivy", "mat");
  const mat = materialId(o.broad ? "leaves" : "needles");
  // The lower clouds stand in the shade of the upper ones.
  const open = (l) => mix(0.62, 1, clamp((l.c[1] / tall - 0.45) * 2));
  const tint = (l) => mul(mul(base, l.l), mix(0.8, 1.06, clamp(l.c[1] / tall)));
  [[0, 3, 7, 13, 1], [0.13, 2, 6, 4, 1.5], [0.42, 1, 6, 0, 1]].forEach(([error, rings, sides, n, big], lod) => {
    m.level(lod, error);
    for (const s of stems) if (!o.low || !lod) trunk(m, lod === 2 ? [s.pts[0], s.pts[2], s.pts[3]] : s.pts, s.r, s.r * 0.35, lod ? 3 : 5);
    for (const l of lumps) {
      const bend = clamp(l.c[1] / o.H) * 0.35;
      if (!lod && !o.low && !o.cone) trunk(m, [l.from, add(mix(l.from, l.c, 0.6), UP, -0.1), l.c], 0.012 * o.H, 0.03, 3);
      shell(m, { c: l.c, r: l.r, yaw: l.yaw, rings, sides, seed: l.seed, layer, tint: tint(l), bend, open: open(l), dark: 0.34 });
      for (let i = 0; i < n; i++) {
        const e = mix(-0.25, 0.92, ((i * 0.618034) % 1) ** 1.2);
        const a = i * 2.39996 + rng.bell(0.3);
        const q = Math.sqrt(1 - e * e);
        const d = [Math.cos(a) * q, e, Math.sin(a) * q];
        const w = [d[0] * l.r[0], d[1] * l.r[1], d[2] * l.r[2]];
        const [cy, sy] = [Math.cos(l.yaw), Math.sin(l.yaw)];
        const p = add(l.c, [w[0] * cy - w[2] * sy, w[1], w[0] * sy + w[2] * cy], 0.86);
        const out = unit(sub(p, l.c));
        const x = unit(add(add(out, UP, 0.45), [rng.bell(0.25), rng.bell(0.25), rng.bell(0.25)]));
        const [side, up] = square(x);
        const b = rng.range(-1.3, 1.3);
        const s = rng.pick(o.broad && i % 3 === 0 ? mats : list);
        const g = (o.broad ? 2.7 : s.kind === "wide" ? 2.7 : 4.2) * big * rng.range(0.8, 1.2) * clamp(l.r[0] / 1.5, 0.6, 1.2);
        const c = mul(tint(l), rng.range(0.9, 1.2));
        m.spray(s, add(p, x, -0.12 * g), x, add(mul(up, Math.cos(b)), side, Math.sin(b)), {
          size: g, cuts: 2, material: s.layer === "ivy" ? materialId("ivy") : mat, tint: s.layer === "leaves" ? mul(c, 0.95) : c,
          normal: (v, f) => unit(add(add(unit(sub(v, add(l.c, UP, -0.4 * l.r[1]))), dot(f, out) < 0 ? mul(f, -1) : f, 0.25), UP, 0.1)),
          masks: (v, t) => [clamp(mix(0.42, 1, clamp(e * 0.5 + 0.5)) * mix(0.75, 1, t) * open(l)), 0, 0, bend],
        });
      }
    }
  });
  return m;
}

/**
 * Ivy that hangs from a lip or out of a crack: a bushy head, and strands of small leaves that stand a hand off the wall,
 * a few of them long. fall: how much lower the right end of its root line lies.
 */
export function hanging(id, seed, { width = 3, drop = 5, strands = 14, fall = 0, head = 4 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("ivy");
  const [strand, mats, sprigs] = [sprays("ivy", "strand"), sprays("ivy", "mat"), sprays("ivy", "sprig")];
  const line = (u) => [u * width, -(u + 0.5) * fall + 0.35 * noise(u * 3.1 + seed, 2.2, 0.5), 0];
  const lines = Array.from({ length: strands }, (_, i) => {
    const u = (i + rng.range(0.1, 0.9)) / strands - 0.5;
    const l = Math.max(0.7, drop * (0.16 + 0.84 * rng() ** 1.7) * (1 - 0.35 * Math.abs(2 * u) ** 3));
    const off = rng.range(0.1, 0.42);
    const pts = [line(u)];
    const sway = rng.bell(0.05);
    for (let y = 0; y < l; y += 0.25) {
      const t = y / l;
      const p = pts[pts.length - 1];
      pts.push([p[0] + sway + rng.bell(0.03), p[1] - 0.25, mix(p[2], mix(off, 0.07, clamp(t * 1.4)), 0.4)]);
    }
    return { u, l, pts, tint: mul(tone(rng, 0.2, 0.07), 1), order: (i * 0.618034) % 1 };
  });
  const heads = Array.from({ length: head }, (_, i) => {
    const u = (i + rng.range(0.15, 0.85)) / head - 0.5;
    const s = rng.range(0.7, 1.25);
    return { c: add(line(u), [0, -0.05, 0.1]), r: [0.46 * s * clamp(width / 3, 0.6, 1.2), 0.34 * s, 0.26 * s], yaw: 0, seed: seed % 40 + i, tint: tone(rng, 0.14, 0.05) };
  });
  const front = (q, f) => unit(add(add([0, 0.4, 1], f[2] < 0 ? mul(f, -1) : f, 0.55), [rng.bell(0.25), 0, 0]));
  [[0, 1, 1, 2], [0.022, 0.72, 1.18, 2], [0.055, 0.5, 1.5, 2], [0.12, 0.5, 0, 2]].forEach(([error, share, big, cuts], lod) => {
    m.level(lod, error);
    for (const h of heads) {
      // Near by it is only the dark behind the leaves.
      shell(m, { ...h, r: mul(h.r, lod < 2 ? 0.8 : 1.05), tint: mul(h.tint, lod < 2 ? 0.45 : 1), rings: 2, sides: lod < 2 ? 7 : 5, low: 1.5, dark: 0.35, bend: 0.06 });
      if (big) for (let i = 0; i < [20, 11, 5][lod]; i++) {
        const a = rng.range(0, 6.28);
        const q = Math.sqrt(rng());
        const p = add(h.c, [Math.cos(a) * h.r[0] * q * 1.15, Math.sin(a) * h.r[1] * q * 1.3 - 0.05, h.r[2] * Math.sqrt(1 - q * q * 0.9)]);
        const b = rng.range(0, 6.28);
        m.spray(rng.pick(i % 2 ? mats : sprigs), p, unit([Math.cos(b), Math.sin(b), rng.bell(0.3)]), unit([-Math.sin(b), Math.cos(b), 0.35]), { size: rng.range(0.7, 1.05) * big, cuts, curl: -0.12, material: mat, tint: mul(h.tint, rng.range(0.9, 1.15)), normal: front, masks: () => [rng.range(0.7, 1), 0, 0, 0.08] });
      }
    }
    for (const o of lines) {
      if (o.order > (big ? share : 0.4)) continue;
      if (!big) {
        // From a hundred metres a strand is a thin soft tail.
        const [a, b] = [at(o.pts, 0), at(o.pts, 1)];
        shell(m, { c: add(mix(a, b, 0.42), [0, 0, 0.1]), r: [rng.range(0.13, 0.22), o.l * 0.52, 0.12], rings: 2, sides: 4, seed: o.u * 9 + seed, low: 1, dark: 0.7, bump: 0.35, tint: o.tint, bend: 0.2 });
        continue;
      }
      const size = 1.02 * big;
      const step = 0.33 * size * (lod > 1 ? 1.25 : 1);
      for (let y = 0; y < o.l; y += step * rng.range(0.85, 1.15)) {
        const t = y / o.l;
        const p = at(o.pts, t);
        const x = unit(add(sub(at(o.pts, t + 0.25), p), [rng.bell(0.05), -0.3, rng.bell(0.05)]));
        m.spray(rng.pick(t > 0.86 ? sprigs : strand), p, x, unit([1, 0, rng.bell(0.8)]), { size: size * mix(1.1, 0.72, t) * rng.range(0.88, 1.1), cuts, curl: rng.range(-0.08, 0.1), material: mat, tint: mul(o.tint, mix(0.86, 1.14, t)), normal: front, masks: (_, k) => [mix(0.6, 1, clamp(t + 0.3 * k)), 0, 0, 0.1 + 0.4 * t] });
      }
    }
  });
  return m;
}

/** Ivy that has climbed a wall from below: forked stems with small leaves on both sides, most of the stone left bare. */
export function climbing(id, seed, { tall = 3.4, stems = 4, spread = 0.5 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("ivy");
  const [mats, sprigs, strand] = [sprays("ivy", "mat"), sprays("ivy", "sprig"), sprays("ivy", "strand")];
  const spots = [];
  const climb = (p, a, l, order) => {
    const n = Math.round(l / 0.22);
    for (let i = 0; i < n; i++) {
      a += rng.bell(0.17) + (Math.PI / 2 - a) * 0.08;
      p = add(p, [Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0]);
      const t = i / n;
      spots.push({ p, a, t, order, g: mix(1.1, 0.7, t) * (order ? 0.85 : 1) });
      if (order < 2 && i > 2 && rng() < 0.2) climb(p, a + rng.sign() * rng.range(0.5, 1), l * (1 - t) * rng.range(0.4, 0.8), order + 1);
    }
  };
  for (let i = 0; i < stems; i++) climb([rng.bell(0.18), -tall * 0.5, 0], Math.PI / 2 + rng.bell(spread), tall * rng.range(0.55, 1), 0);
  [[0, 1, 1, 3], [0.018, 1, 1.15, 2], [0.05, 2, 1.6, 2], [0.12, 5, 0, 2]].forEach(([error, step, big, cuts], lod) => {
    m.level(lod, error);
    spots.forEach((o, i) => {
      if (i % step) return;
      const c = tone(rng, 0.2, 0.07);
      if (!big) return shell(m, { c: add(o.p, [0, 0, 0.04]), r: [0.24 * o.g, 0.5 * o.g, 0.1], yaw: 0, rings: 1, sides: 5, seed: i, low: 1, dark: 0.7, bump: 0.5, tint: c });
      const s = rng.pick(i % 3 === 0 ? mats : i % 3 === 1 ? sprigs : strand);
      const a = o.a + (s.kind === "mat" ? rng.range(0, 6.28) : (i % 2 ? 1 : -1) * rng.range(0.4, 1.1));
      const g = (s.kind === "mat" ? 0.75 : s.kind === "strand" ? 0.7 : 1.05) * o.g * big * rng.range(0.8, 1.15);
      m.spray(s, add(o.p, [0, 0, rng.range(0.03, 0.11)]), [Math.cos(a), Math.sin(a), 0], unit([-Math.sin(a), Math.cos(a), rng.bell(0.3)]), { size: g, cuts, curl: rng.range(-0.12, 0.05), material: mat, tint: c, normal: (q, f) => unit(add(add([0, 0.35, 1], f[2] < 0 ? mul(f, -1) : f, 0.4), [rng.bell(0.2), 0, 0])), masks: () => [rng.range(0.72, 1), 0, 0, 0.05] });
    });
  });
  return m;
}

/**
 * A flame of cypress: upright feathers of scale leaves round a dark heart, thick inside and thin at its tips. Foot at
 * the origin, a good metre and a half high.
 */
export function flame(id, seed, { r = 0.62, h = 1.75, n = 190 } = {}) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const mat = materialId("fern");
  const list = sprays("fern", "moss");
  // Wide low down and drawn out to a point, with a lobe or two.
  const wide = (t) => r * Math.sin(Math.PI * clamp(0.16 + 0.8 * t) ** 0.8) ** 0.85;
  const lobes = [rng.range(0, 6.28), rng.range(0, 6.28)];
  [[0, 1, 1, 3], [0.02, 0.5, 1.4, 2], [0.055, 0.22, 2.0, 2], [0.15, 0.07, 3.0, 2]].forEach(([error, share, big, cuts], lod) => {
    m.level(lod, error);
    // The heart: what lies deep in is dark, and nobody looks through a crown at the bare bole.
    shell(m, { c: [0, h * 0.42, 0], r: [r * 0.46, h * 0.36, r * 0.46], rings: lod ? 2 : 3, sides: lod < 2 ? 7 : 5, seed: seed % 30, low: 1, dark: 0.3, tint: [0.5, 0.58, 0.38], open: 0.7, bend: 0.4 });
    const c = Math.round(n * share);
    for (let i = 0; i < c; i++) {
      const t = ((i + 0.5) / c) ** 0.9;
      const a = i * 2.39996 + rng.bell(0.25);
      const lobe = 1 + 0.28 * Math.cos(a - lobes[0]) + 0.2 * Math.cos(2 * (a - lobes[1]) + 5 * t);
      // Single sprigs stand far out and others lie deep, so the outline is feathery and shows gaps.
      const deep = i % 3 === 0 ? rng.range(0.4, 0.8) : rng.range(0.84, 1.12) + (i % 7 === 0 ? 0.28 : 0);
      const q = wide(t) * lobe * deep;
      const out = [Math.cos(a), 0, Math.sin(a)];
      const p = add(mul(out, q), UP, h * mix(0.02, 0.9, t));
      const x = unit(add(add(mul(UP, 1), out, mix(0.95, 0.12, t ** 0.7)), [rng.bell(0.24), rng.bell(0.14), rng.bell(0.24)]));
      const [side, up] = square(x, out);
      const b = rng.bell(0.6);
      const g = 4.1 * big * rng.range(0.7, 1.25) * mix(1.05, 0.8, t);
      const l = mix(0.68, 1.12, clamp((deep - 0.5) * 1.8)) * rng.range(0.86, 1.16);
      const old = rng() < 0.05;
      m.spray(rng.pick(list), add(p, x, -0.02 * g), x, add(mul(side, Math.cos(b)), up, Math.sin(b)), {
        size: g, cuts, curl: rng.range(-0.3, 0.1), material: mat, tint: (_, k) => mul(old ? [1.3, 0.9, 0.52] : [0.88, 0.95, 0.68], l * mix(0.6, 1.35, k)),
        normal: (v, f) => unit(add(add(unit([v[0], (v[1] - h * 0.35) * 0.45 + 0.12, v[2]]), dot(f, out) < 0 ? mul(f, -1) : f, 0.4), UP, 0.1)),
        masks: (v, k) => [clamp(mix(0.4, 1, clamp((deep - 0.45) * 1.7)) * mix(0.62, 1, k) * mix(0.72, 1, t)), 0, 0, 0.35 + 0.35 * t * k],
      });
    }
  });
  return m;
}

/** What covers the soil of a wet garden: ferns, low grass, cushions of leaves, close enough together to hide the ground. */
export function carpet(id, seed, r = 1.35) {
  const rng = chance(seed);
  const m = new Mesh(id);
  const [fern, ivy, grass] = [materialId("fern"), materialId("ivy"), materialId("grass")];
  const [fronds, mats, lawn, tuft] = [sprays("fern", "frond"), sprays("ivy", "mat"), sprays("grass", "lawn"), sprays("grass", "tuft")];
  const spots = Array.from({ length: 13 }, (_, i) => {
    const a = i * 2.39996 + rng.bell(0.2);
    const q = r * Math.sqrt((i + 0.4) / 13);
    return { p: [Math.cos(a) * q, 0, Math.sin(a) * q], s: rng.range(0.75, 1.25), k: i % 4, seed: seed % 30 + i, tint: tone(rng, 0.16, 0.06) };
  });
  [[0, 1, 1, 2], [0.022, 0.55, 1.3, 2], [0.06, 0, 1, 2]].forEach(([error, share, big, cuts], lod) => {
    m.level(lod, error);
    spots.forEach((o, i) => {
      if (lod < 2 || i % 2 === 0) shell(m, { c: add(o.p, UP, -0.03), r: [0.5 * o.s * (lod > 1 ? 1.35 : 1), 0.24 * o.s, 0.42 * o.s * (lod > 1 ? 1.35 : 1)], yaw: i, rings: lod > 1 ? 1 : 2, sides: 6, seed: o.seed, low: 0.3, dark: 0.4, tint: mul(o.tint, 0.95), bend: 0.02 });
      const n = Math.round([9, 5, 7, 6][o.k] * share);
      for (let j = 0; j < n; j++) {
        const a = j * 2.39996 + o.seed;
        const out = [Math.cos(a), 0, Math.sin(a)];
        const normal = (v) => unit(add(sub(v, o.p), UP, 0.55));
        const masks = (_, t) => [mix(0.5, 1, t), 0, 0, 0.25 * t];
        if (o.k === 0) {
          const x = unit(add(out, UP, rng.range(0.5, 1.3)));
          m.spray(rng.pick(fronds), add(o.p, UP, 0.05), x, cross(x, unit(cross(UP, out))), { size: o.s * big * rng.range(0.8, 1.2), cuts: lod ? 2 : 3, curl: -0.55, material: fern, tint: mul(o.tint, 1.1), normal, masks });
        } else if (o.k === 1) {
          const b = rng.range(0, 6.28);
          m.spray(rng.pick(mats), add(o.p, [out[0] * 0.3 * o.s, 0.17 * o.s, out[2] * 0.3 * o.s]), [Math.cos(b), 0, Math.sin(b)], unit([-Math.sin(b), 0.3, Math.cos(b)]), { size: big * rng.range(0.8, 1.1), cuts, curl: -0.1, material: ivy, tint: o.tint, normal, masks: () => [0.85, 0, 0, 0.03] });
        } else {
          const y = unit([rng.bell(0.25), 1, rng.bell(0.25)]);
          const x = unit(cross(y, out));
          m.spray(rng.pick(o.k === 2 ? lawn : tuft), add(o.p, out, 0.28 * o.s * rng()), x, y, { size: (o.k === 2 ? 1.5 : 0.95) * o.s * big * rng.range(0.8, 1.15), cuts, material: grass, tint: mul(o.tint, 1.05), normal: () => UP, masks });
        }
      }
    });
  });
  return m;
}
