// The packs of the nine later stops. They share the first stretch's nursery (stock.mjs), but none of their trees stands
// at arm's length, so they carry fewer kinds of bough ends and begin at their second level of detail; a tree that does
// come near asks for `near` and gets everything.
import { gzipSync } from "node:zlib";
import fs from "node:fs";
import { CHERRIES, cherry, SPRIGS, sprig } from "./blossom.mjs";
import { farOf } from "./far.mjs";
import { CYPRESSES, cypress, KINDS } from "./kinds.mjs";
import { chain, clamp, markLater } from "./lib.mjs";
import { FANS, fan, pine, TREES } from "./pine.mjs";
import { Bed, plain } from "./stock.mjs";

const made = new Map();
const once = (key, make) => {
  if (!made.has(key)) made.set(key, make());
  return made.get(key);
};
/** Without its finest level. */
const lighter = (m) => {
  m.levels = m.levels.slice(1);
  m.error = m.error.slice(1);
  m.error[0] = 0;
  return m;
};
const FEWER = [[/^(fan-[ab]|thin)/, "fan-a"], [/^fan/, "fan-c"], [/^long/, "long-a"], [/^small/, "small-a"], [/^round/, "round-a"], [/^sprig-[ab]/, "sprig-a"], [/^sprig-[cd]/, "sprig-c"]];
/** Which far tree has the outline of a near one. */
const STAND_INS = { "mid-a": "peak-c", "mid-g": "peak-e", "mid-h": "peak-g", "hero-abyss": "peak-g", "hero-guest": "peak-a", "cliff-f": "peak-e", "cliff-g": "peak-g", "mid-f": "peak-b" };
/** How far a tree's wood may stray from its shape, metres: what hangs on far walls gets by with less. */
const SLACK = { "hero-abyss": 0.045, "hero-wide": 0.03, "hero-guest": 0.02, "cherry-old": 0.018, "cherry-gate": 0.018, "mid-a": 0.03, "mid-f": 0.035, "mid-g": 0.03, "mid-h": 0.035, "snag-a": 0.03 };
const few = (id) => FEWER.find(([k]) => k.test(id))?.[1] ?? id;

function end(id, near) {
  return once(`end ${id} ${near}`, () => {
    const k = FANS.find((f) => f.id === id);
    const e = k ? fan(k, (q) => farOf("needles", q)) : sprig(SPRIGS.find((f) => f.id === id), farOf);
    return [(near ? e.leaves : lighter(e.leaves)).leaves(), (near ? e.wood : lighter(e.wood)).wood({ wind: true })];
  });
}
function tree(id) {
  return once(`tree ${id}`, () => {
    const c = CYPRESSES.find((t) => t.id === id);
    if (c) {
      const t = cypress(c);
      return { wood: t.wood.wood({ slack: 0.017 }), clouds: t.ends };
    }
    const p = TREES.find((t) => t.id === id);
    const t = p ? pine(p) : cherry(CHERRIES.find((q) => q.id === id));
    return { wood: t.wood.wood({ slack: SLACK[id] ?? 0.02 }), fans: t.fans };
  });
}
/** A finished mesh without its n finest levels. */
function coarser(m, n) {
  const { first } = m.lods[n];
  const [v0, t0] = [m.clusters[first * 8 + 5], m.clusters[first * 8 + 6]];
  const clusters = m.clusters.slice(first * 8);
  for (let i = 0; i < clusters.length; i += 8) {
    clusters[i + 5] -= v0;
    clusters[i + 6] -= t0;
  }
  const lods = m.lods.slice(n).map((l, i) => ({ ...l, first: l.first - first, error: i ? l.error : 0 }));
  const record = m.record.slice();
  const F = new Float32Array(record.buffer);
  record[12] = lods.length;
  record.fill(0, 20);
  lods.forEach((l, i) => {
    record[20 + i * 4] = l.first;
    record[21 + i * 4] = l.clusters;
    F[22 + i * 4] = l.error;
  });
  const [vertices, tris] = [m.vertices.slice(v0 * 6), m.tris.slice(t0)];
  return { ...m, record, vertices, tris, clusters, lods, counts: { ...m.counts, vertices: vertices.length / 6, tris: tris.length, clusters: clusters.length / 8 } };
}
const kind = (id) => once(`kind ${id}`, () => (KINDS[id] ? KINDS[id]() : [plain(id)]));

export class LaterBed extends Bed {
  counts = {};
  /** shade: at a stop that lies in the shade when one is near it, only what is set by name (o.cast) throws a shadow. */
  constructor(shade = false) {
    super();
    markLater();
    this.shade = shade;
  }
  note(k) {
    this.counts[k] = (this.counts[k] ?? 0) + 1;
  }
  put(mesh, matrix, o = {}) {
    // Few different numbers pack best: what stands far off is set to the nearest 3 cm and a third of a degree.
    const [turn, step] = o.coarse ? [160, 32] : [1024, 256];
    const at = matrix.map((v, i) => (i % 4 === 3 ? Math.round(v * step) / step : Math.round(v * turn) / turn));
    const tint = (o.tint ?? [1, 1, 1]).map((v) => clamp(Math.round(v * 16) / 16, 0, 1.99));
    super.put(mesh, at, { ...o, ...(this.shade && !o.cast ? { flags: 0 } : {}), tint, phase: Math.round((o.phase ?? 0) * 2) / 2 });
  }
  /**
   * o: { tint, range, phase, near (full detail and twigs), whole: [from, to] }
   * whole: the frames it is near enough to need all its bough ends. Before and after them one small tree of a single
   * placing stands there instead: half the sect is in the picture from frame 440, and the card takes 131,000 placings.
   */
  tree(id, matrix, o = {}) {
    if (o.whole) {
      const { whole, ...rest } = o;
      const [a, b] = o.range ?? [0, 65535];
      const tall = TREES.find((t) => t.id === id).height;
      const far = STAND_INS[id] ?? (tall > 4 ? "peak-b" : tall > 2.4 ? "peak-d" : "peak-round-b");
      const size = (tall * 1.05) / { "peak-a": 9.5, "peak-b": 7.4, "peak-c": 9.6, "peak-d": 6, "peak-e": 9.6, "peak-g": 5, "peak-h": 7, "peak-round-b": 3.6 }[far];
      const stand = (from, to) => {
        if (to > from && !/^snag/.test(id)) this.plant(far, matrix.map((v, i) => (i % 4 === 3 ? v : v * size)), { range: [from, to], tint: o.tint, phase: 1, coarse: true, flags: 0 });
      };
      stand(a, Math.min(b, whole[0] - 1));
      stand(Math.max(a, whole[1] + 1), b);
      const [c, d] = [Math.max(a, whole[0]), Math.min(b, whole[1])];
      if (d > c) this.tree(id, matrix, { ...rest, range: [c, d] });
      return;
    }
    const t = tree(id);
    const [r, g, b] = o.tint ?? [1, 1, 1];
    const { range, coarse, cast } = o;
    this.put(t.wood, matrix, { range, coarse, cast, tint: o.wood });
    // Every other bough end casts a shadow. Nobody misses the rest on the ground, and they cost as much as the crown.
    const dark = (i) => (o.clear || i % 2 ? { flags: 0 } : {});
    for (const [i, f] of (t.clouds ?? []).entries()) if (!o.clearOf?.(chain(matrix, f.matrix))) for (const m of kind(f.id)) this.put(m, chain(matrix, f.matrix), { ...dark(i), range, phase: f.phase, tint: [f.tint[0] * r, f.tint[1] * g, f.tint[2] * b] });
    for (const [i, f] of (t.fans ?? []).entries()) {
      const [leaves, twigs] = end(o.near ? f.kind : few(f.kind), !!o.near);
      const at = chain(matrix, f.matrix);
      const phase = f.phase + (o.phase ?? 0);
      const bare = f.kind === "bare-a";
      // On far walls every third small bough end is left out: it hides behind the others.
      if (coarse && i % 3 === 1 && /^small/.test(f.kind)) continue;
      if (!bare) this.put(leaves, at, { range, coarse, cast, phase, tint: [f.tint[0] * r, f.tint[1] * g, f.tint[2] * b], ...(f.clear ? { flags: 0 } : f.clear === undefined ? dark(i) : {}) });
      if (bare || o.near) this.put(twigs, at, { range, coarse, cast, phase, tint: bare ? [1.3, 1.3, 1.3] : undefined });
    }
  }
  plant(id, matrix, o = {}) {
    // Nothing that never shows.
    if (o.range && o.range[1] <= o.range[0]) return;
    for (const m of kind(id)) this.put(m, matrix, o);
  }
  /** Of the ball round a kind, metres at size 1. */
  radius(id) {
    return Math.max(...kind(id).map((m) => new Float32Array(m.record.buffer, m.record.byteOffset)[7]));
  }
  /** Leaves out every level of detail finer than the flight ever gets to see. near(place, from, to): how near it comes in those frames. */
  trim(near) {
    // Pixels to a metre at one metre, on a screen of 1600 rows; there it may be off by two pixels in the one spot where
    // the flight is nearest, and on a common screen by one.
    const SCALE = 1600 / (2 * Math.tan((20 * Math.PI) / 180));
    const most = this.meshes.map(() => 0);
    for (const i of this.instances) {
      const m = this.meshes[i.mesh];
      const s = Math.hypot(i.matrix[0], i.matrix[4], i.matrix[8]);
      const r = new Float32Array(m.record.buffer)[7] * s;
      const [a, b] = i.range ?? [0, 65535];
      const d = Math.max(0.5, near([i.matrix[3], i.matrix[7], i.matrix[11]], a, b) - 2 * r);
      most[i.mesh] = Math.max(most[i.mesh], (SCALE / d) * s);
    }
    this.meshes = this.meshes.map((m, k) => {
      let n = 0;
      m.lods.forEach((l, i) => i && l.error * most[k] <= 1.8 && (n = i));
      return n ? coarser(m, n) : m;
    });
  }
  /** Writes the pack as it goes out, a seventh smaller than it is made. */
  write(file) {
    const e = super.write(file);
    fs.writeFileSync(file, gzipSync(fs.readFileSync(file), { level: 9 }));
    return { ...e, bytes: fs.statSync(file).size };
  }
}
