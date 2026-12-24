// What people have built on the islands, for eyes that pass at a hundred metres or more: a pagoda, a hall, a pavilion.
// Curved roofs with turned-up corners over red columns, windows lit from within. Four makes of each, coarser and coarser.
// Metres, y up from the ground, the front looks along +z. Finer ones stand in the packs of the stops.
import { add, clamp, cross, materialId, Mesh, mix, mul, sub, unit } from "../plants/lib.mjs";

const M = Object.fromEntries(["ashlar", "step", "timber_red", "timber_dark", "timber_paint", "tile_grey", "tile_glaze", "gilt", "paper_lit"].map((n) => [n, materialId(n)]));
const UP = [0, 1, 0];

/** One flat face, its picture laid on in metres. shade: light left on it; dim: how far its lamp has burnt down. */
function face(m, pts, material, { shade = 1, tint = [1, 1, 1], wear = 0.2, dim = 0, out } = {}) {
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  const back = out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
  if (back) {
    pts = [...pts].reverse();
    n = mul(n, -1);
  }
  const x = unit(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : cross(UP, n));
  const y = cross(n, x);
  const ids = pts.map((p) => m.vertex(p, n, [p[0] * x[0] + p[1] * x[1] + p[2] * x[2], p[0] * y[0] + p[1] * y[1] + p[2] * y[2]], material, [shade, wear, dim, 0], tint));
  for (let i = 1; i + 1 < ids.length; i++) m.tri(ids[0], ids[i], ids[i + 1]);
}
/** A beam between two points, w wide and h high; its ends are left open. */
function beam(m, a, b, w, h, material, o = {}) {
  const d = unit(sub(b, a));
  const s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP));
  const u = cross(s, d);
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(s, (i * w) / 2), u, (j * h) / 2));
  for (let i = 0; i < 4; i++) face(m, [add(a, c[i]), add(a, c[(i + 1) % 4]), add(b, c[(i + 1) % 4]), add(b, c[i])], material, { ...o, out: add(c[i], c[(i + 1) % 4]) });
}
/** A round thing: [radius, height] from below upwards. */
function lathe(m, at, rings, sides, material, o = {}) {
  const rows = rings.map(([r, y], i) => {
    const [r0, y0] = rings[Math.max(0, i - 1)];
    const [r1, y1] = rings[Math.min(rings.length - 1, i + 1)];
    const l = Math.hypot(y1 - y0, r1 - r0) || 1;
    return Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * 6.28319;
      const d = [Math.cos(a), 0, Math.sin(a)];
      return m.vertex(add(at, [d[0] * r, y, d[2] * r]), unit(add(mul(d, (y1 - y0) / l), UP, (r0 - r1) / l)), [(k / sides) * 6.28 * Math.max(r, 0.1), y], material, [o.shade ?? 1, 0.2, 0, 0], o.tint);
    });
  });
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < sides; k++) {
    m.tri(rows[i][k], rows[i + 1][k], rows[i][k + 1]);
    m.tri(rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]);
  }
}

/** Corners of a plan: n of them round the middle (r = way to the middle of a side), or a rectangle. */
const round = (n, r) => Array.from({ length: n }, (_, k) => {
  const a = ((k + 0.5) / n) * 2 * Math.PI + Math.PI / 2;
  return [(Math.cos(a) * r) / Math.cos(Math.PI / n), (Math.sin(a) * r) / Math.cos(Math.PI / n)];
});
const oblong = (x, z) => [[-x, z], [-x, -z], [x, -z], [x, z]];
const at = (c, y) => [c[0], y, c[1]];
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/**
 * A roof from the plan `eave` up to the plan `top`: it hangs in the middle like cloth and its corners sweep up.
 * lift: how far a corner stands over the middle of its eave; ribs: metres between its rows of tiles (0: none are built).
 */
function roof(m, { eave, top, y, h, lift, tile, detail, ribs = 0, wall }) {
  const n = eave.length;
  const rows = [5, 3, 2, 1][detail];
  const at0 = (k, u, v) => {
    const c = between(between(eave[k], top[k], v), between(eave[(k + 1) % n], top[(k + 1) % n], v), u);
    const e = Math.abs(2 * u - 1) ** 3.2 * (1 - v) ** 2.2;
    const g = 1 + (0.32 * lift * e) / (Math.hypot(...eave[k]) || 1);
    return [c[0] * g, y + h * v ** 1.5 + lift * e, c[1] * g];
  };
  for (let k = 0; k < n; k++) {
    const wide = Math.hypot(eave[k][0] - eave[(k + 1) % n][0], eave[k][1] - eave[(k + 1) % n][1]);
    const cols = ribs && !detail ? Math.round(wide / ribs) * 2 : [10, 6, 2, 2][detail];
    const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
      const [u, v] = [i / cols, j / rows];
      const e = 0.01;
      const p = at0(k, u, v);
      const du = sub(at0(k, Math.min(1, u + e), v), at0(k, Math.max(0, u - e), v));
      const dv = sub(at0(k, u, Math.min(1, v + e)), at0(k, u, Math.max(0, v - e)));
      let nn = unit(cross(du, dv));
      if (nn[1] < 0) nn = mul(nn, -1);
      const rib = ribs && !detail ? (i % 2 ? 0.075 : 0) : 0;
      return m.vertex(add(p, nn, rib), nn, [u * wide, v * h * 2], tile, [mix(0.78, 1, v) * (ribs && !detail && !(i % 2) ? 0.7 : 1), 0.15, 0.25 * (1 - v), 0]);
    }));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const [a, b, c, d] = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      m.tri(a, b, c);
      m.tri(a, c, d);
    }
    // The edge of the eave and what one sees of it from below.
    const steps = [6, 4, 2, 1][detail];
    for (let i = 0; i < steps; i++) {
      const [p, q] = [at0(k, i / steps, 0), at0(k, (i + 1) / steps, 0)];
      const down = [0, -0.24, 0];
      const mid = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2];
      face(m, [p, q, add(q, down), add(p, down)], M.timber_dark, { shade: 0.7, out: mid });
      const [a, b] = [i / steps, (i + 1) / steps].map((u) => between(wall[k], wall[(k + 1) % n], u));
      face(m, [add(p, down), add(q, down), at(b, y - 0.1), at(a, y - 0.1)], M.timber_red, { shade: 0.45, out: [0, -1, 0] });
    }
    if (detail > 2) continue;
    // Ridge down the corner, with a beast's nose that points up at its end.
    const spine = [1, 0.72, 0.45, 0.2, 0].filter((_, i) => !detail || i % 2 === 0).map((v) => add(at0(k, 0, v), UP, 0.12));
    const r = 0.13 + 0.012 * h;
    for (let i = 0; i + 1 < spine.length; i++) beam(m, spine[i], spine[i + 1], r * 1.7, r * 2.2, M.tile_grey, { shade: 0.95 });
    if (detail < 2) {
      const tip = spine.at(-1);
      const o = unit([tip[0], 0, tip[2]]);
      beam(m, tip, add(add(tip, o, 0.55), UP, 0.5), r * 1.3, r * 1.4, M.tile_grey);
    }
  }
}
/** Columns, a sill, lit windows with their bars and a painted beam between two heights. */
function storey(m, { plan, y, h, detail, bays = 1, open = false, door = -1 }) {
  const n = plan.length;
  for (let k = 0; k < n; k++) {
    const [a, b] = [plan[k], plan[(k + 1) % n]];
    const wide = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const out = unit([a[0] + b[0], 0, a[1] + b[1]]);
    const count = Math.max(1, Math.round(typeof bays === "number" ? bays : detail > 2 ? 1 : wide / bays.wide));
    const inset = mul(out, -0.18);
    for (let i = 0; i < count; i++) {
      const [p, q] = [between(a, b, i / count), between(a, b, (i + 1) / count)];
      const w = wide / count;
      if (detail < 2) beam(m, at(p, y), at(p, y + h), 0.34, 0.34, M.timber_red, { shade: 0.85 });
      if (open) continue;
      const sill = k === door && i === (count - 1) / 2 ? 0.05 : 0.24 * h;
      const f = (t, yy) => add(at(between(p, q, t), y + yy), inset);
      face(m, [f(0, 0), f(1, 0), f(1, sill), f(0, sill)], M.timber_red, { shade: 0.75, out });
      const lit = (detail > 2 ? 1 : 0.8) * h;
      // No house has a lamp in every room.
      const dice = (Math.sin(k * 12.99 + i * 78.23 + y * 3.71) * 43758.5) % 1;
      face(m, [f(0, sill), f(1, sill), f(1, lit), f(0, lit)], M.paper_lit, { out, dim: [0.05, 0.3, 0.55, 0.93, 0.2, 0.93, 0.45, 0.15][Math.floor(Math.abs(dice) * 8)] });
      if (detail < 2) {
        const bars = detail ? 2 : Math.max(3, Math.round(w / 0.55));
        const front = mul(out, 0.05);
        for (let c = 1; c < bars; c++) beam(m, add(f(c / bars, sill), front), add(f(c / bars, 0.8 * h), front), c % 2 && !detail ? 0.07 : 0.13, 0.06, M.timber_dark, { shade: 0.6 });
        if (!detail) for (const t of [0.33, 0.66]) beam(m, add(f(0, mix(sill, 0.8 * h, t)), front), add(f(1, mix(sill, 0.8 * h, t)), front), 0.06, 0.07, M.timber_dark, { shade: 0.6 });
      }
    }
    if (detail > 2) continue;
    const top = (c, yy) => add(at(c, y + yy), mul(out, detail < 2 ? 0.02 : -0.1));
    face(m, [top(a, 0.8 * h), top(b, 0.8 * h), top(b, h), top(a, h)], M.timber_paint, { shade: 0.7, out });
    // Brackets: a row of blocks that reach out under the eave.
    if (!detail) for (let i = 0; i <= Math.round(wide / 1.1); i++) {
      const p = add(at(between(a, b, i / Math.round(wide / 1.1)), y + h - 0.1), out, 0.05);
      beam(m, p, add(add(p, out, 0.7), UP, 0.28), 0.26, 0.3, M.timber_paint, { shade: 0.6 });
    }
  }
}
/** A foot of dressed stone, with steps before its front. */
function plinth(m, plan, h, deep, stairs, detail) {
  const n = plan.length;
  const y = h;
  for (let k = 0; k < n; k++) {
    const [a, b] = [plan[k], plan[(k + 1) % n]];
    face(m, [at(a, -deep), at(b, -deep), at(b, y), at(a, y)], M.ashlar, { shade: 0.85, out: [a[0] + b[0], 0, a[1] + b[1]] });
  }
  face(m, plan.map((c) => at(c, y)), M.step, { out: UP });
  const front = Math.max(...plan.map((c) => c[1]));
  if (detail < 2) for (let i = 0; i < stairs; i++) {
    const [y1, z] = [h * (1 - (i + 1) / (stairs + 1)), front + 0.42 * (i + 1)];
    const w = 1.7;
    face(m, [[-w, y1, z - 0.42], [w, y1, z - 0.42], [w, y1, z], [-w, y1, z]], M.step, { out: UP });
    face(m, [[-w, y1 - 0.5, z], [w, y1 - 0.5, z], [w, y1, z], [-w, y1, z]], M.step, { shade: 0.8, out: [0, 0, 1] });
  }
}
function rail(m, plan, y, detail) {
  if (detail > 1) return;
  const n = plan.length;
  for (let k = 0; k < n; k++) {
    const [a, b] = [plan[k], plan[(k + 1) % n]];
    for (const h of detail ? [0.9] : [0.45, 0.9]) beam(m, at(a, y + h), at(b, y + h), 0.1, 0.12, M.timber_red, { shade: 0.85 });
    const posts = detail ? 1 : 3;
    for (let i = 0; i < posts; i++) beam(m, at(between(a, b, i / posts), y), at(between(a, b, i / posts), y + 1.05), 0.12, 0.12, M.timber_red, { shade: 0.85 });
  }
}
const finial = (m, y, s, detail) => lathe(m, [0, y, 0], [[0.42, 0], [0.5, 0.3], [0.24, 0.55], [0.4, 0.85], [0.42, 1.05], [0.16, 1.4], [0.25, 1.7], [0.09, 2.05], [0.02, 3.1]].filter((_, i) => detail < 3 || i % 7 === 1).map(([r, h]) => [r * s, h * s]), [8, 5, 5, 3][detail], M.gilt);

/** Four makes of a thing: draw(mesh, detail). off: how far each strays from the first, metres. The last is for phones. */
function made(name, draw, off = [0, 0.16, 0.5, 1]) {
  const m = new Mesh(name);
  off.forEach((e, detail) => {
    m.level(detail, e);
    draw(m, detail);
  });
  return m.wood();
}

export const HOUSES = {
  /** Five storeys, six sides, 24 m to its tip. */
  pagoda: () => made("isle-pagoda", (m, d) => {
    plinth(m, round(6, 5.6), 1.1, 3, 4, d);
    let y = 1.1;
    for (let i = 0; i < 5; i++) {
      const r = 3.5 * 0.88 ** i;
      const h = 3.1 * 0.94 ** i;
      if (i) rail(m, round(6, r + 0.75), y + 0.05, d);
      storey(m, { plan: round(6, r), y, h, detail: d, door: i ? -1 : 5 });
      const e = r + 2.1 * 0.93 ** i;
      const next = 3.5 * 0.88 ** (i + 1);
      const last = i === 4;
      roof(m, { eave: round(6, e), top: round(6, last ? 0.16 : next + 0.85), y: y + h, h: last ? 2.7 : 1.15, lift: 0.85, tile: M.tile_glaze, detail: d, wall: round(6, r) });
      y += h + (last ? 2.5 : 1.15);
    }
    finial(m, y, 1.05, d);
  }),
  /** A hall under two roofs, seven bays wide, 26 m by 15 m. */
  hall: () => made("isle-hall", (m, d) => {
    plinth(m, oblong(14.6, 9.4), 1.8, 4, 6, d);
    storey(m, { plan: oblong(11, 6), y: 1.8, h: 4.6, detail: d, bays: { wide: 3.2 }, door: 3 });
    roof(m, { eave: oblong(13.6, 8.6), top: oblong(9.7, 4.8), y: 6.4, h: 2.3, lift: 1.1, tile: M.tile_glaze, detail: d, wall: oblong(11, 6) });
    storey(m, { plan: oblong(9.2, 4.3), y: 8.6, h: 2.3, detail: d, bays: { wide: 3.2 } });
    roof(m, { eave: oblong(12, 7), top: oblong(6.2, 0.05), y: 10.9, h: 4.6, lift: 1.4, tile: M.tile_glaze, detail: d, wall: oblong(9.2, 4.3) });
    beam(m, [-6.6, 15.8, 0], [6.6, 15.8, 0], 0.6, 0.95, M.tile_grey);
    if (d < 3) for (const s of [-1, 1]) beam(m, [s * 6.3, 15.9, 0], [s * 7.1, 17.3, 0], 0.5, 0.8, M.tile_grey);
  }, [0, 0.2, 0.6, 1.2]),
  /** A lesser hall beside it, five bays, one roof. */
  house: () => made("isle-house", (m, d) => {
    plinth(m, oblong(8.2, 5), 0.8, 3, 3, d);
    storey(m, { plan: oblong(6.6, 3.5), y: 0.8, h: 3.4, detail: d, bays: { wide: 2.6 }, door: 3 });
    roof(m, { eave: oblong(8.6, 5.4), top: oblong(4.2, 0.05), y: 4.2, h: 3.3, lift: 0.95, tile: M.tile_grey, detail: d, wall: oblong(6.6, 3.5) });
    beam(m, [-4.5, 7.8, 0], [4.5, 7.8, 0], 0.4, 0.6, M.tile_grey);
    for (const s of [-1, 1]) beam(m, [s * 4.3, 7.9, 0], [s * 4.9, 8.8, 0], 0.35, 0.5, M.tile_grey);
  }),
  /** An open pavilion on six columns, a lantern burning in it. */
  pavilion: () => made("isle-pavilion", (m, d) => {
    plinth(m, round(6, 3.4), 0.6, 2.5, 2, d);
    storey(m, { plan: round(6, 2.5), y: 0.6, h: 3.3, detail: d, open: true });
    rail(m, round(6, 2.5), 0.6, d);
    roof(m, { eave: round(6, 3.9), top: round(6, 0.12), y: 3.9, h: 2.7, lift: 0.9, tile: M.tile_glaze, detail: d, ribs: 0.3, wall: round(6, 2.5) });
    finial(m, 6.5, 0.7, d);
    lathe(m, [0, 2.6, 0], [[0.1, 0], [0.34, 0.12], [0.44, 0.42], [0.34, 0.72], [0.1, 0.84]], [8, 5, 5, 4][d], M.paper_lit);
  }, [0, 0.12, 0.35, 0.8]),
};
void clamp;
