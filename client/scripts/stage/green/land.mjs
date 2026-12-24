// The green country round the flight: chains of forested mountains that rise out of the cloud on both sides and beyond
// the summit. Their crest lines are drawn by hand (CHAINS), so that each stop has green depth behind it and its calm sky
// above; rain and rivers then cut the spurs and gullies (a stream-power model: what much water crosses is worn down).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);

/** The map: `n` points a side, `cell` metres apart, the first at x0, z0. */
export const GRID = { n: 1025, cell: 4, x0: -2048, z0: -3300 };
/** Height of the valley floors. No one ever sees them: the cloud lies far over them. */
export const FLOOR = 0;

/**
 * `line`: [x, z, height of the crest]. `wide`: metres from the crest to the foot. `from`: the first frame it shows. In the
 * opening stretch the sun rises over the west, so what stands there keeps under four degrees until the flight has turned
 * away; the higher chains behind it appear then.
 */
export const CHAINS = [
  // West, near: the first green ridge over the cloud, seen from the pond, the arena and the hall.
  { id: "west", from: 0, wide: 225, line: [[-345, -520, 84], [-420, -630, 112], [-480, -730, 96], [-560, -860, 126], [-590, -990, 112], [-625, -1130, 146], [-670, -1240, 132], [-720, -1390, 164]] },
  { id: "west-out", from: 0, wide: 200, line: [[-560, -860, 124], [-690, -780, 98], [-820, -760, 122], [-930, -800, 102], [-1080, -830, 130]] },
  { id: "west-in", from: 0, wide: 230, line: [[-335, -1225, 172], [-395, -1350, 206], [-450, -1480, 188], [-400, -1650, 232]] },
  // West, behind it: only when the flight looks elsewhere.
  { id: "west-high", from: 300, wide: 330, line: [[-790, -1010, 188], [-880, -1160, 228], [-990, -1330, 196], [-1010, -1520, 232], [-930, -1700, 222], [-840, -1920, 284]] },
  // In the haze under the rising sun, low enough to leave it alone.
  { id: "west-pale", from: 0, wide: 190, line: [[-1760, -1290, 168], [-1650, -1570, 198], [-1480, -1830, 176], [-1230, -2040, 206], [-1010, -2190, 222]] },
  { id: "west-far", from: 300, wide: 520, line: [[-1690, -760, 270], [-1660, -1010, 352], [-1700, -1330, 292], [-1560, -1640, 336], [-1400, -1880, 300], [-1290, -2150, 362]] },
  // East: behind the forge and right of the pagoda, and the valleys the formation looks down on.
  { id: "east", from: 0, wide: 235, line: [[510, -300, 104], [575, -430, 146], [625, -560, 122], [670, -700, 166], [745, -830, 148], [840, -940, 192], [1000, -1010, 178]] },
  { id: "east-in", from: 0, wide: 265, line: [[560, -1270, 188], [670, -1370, 236], [760, -1480, 214], [850, -1600, 256], [960, -1760, 236]] },
  { id: "east-far", from: 0, wide: 440, line: [[1260, -600, 196], [1370, -840, 262], [1450, -1110, 222], [1480, -1380, 280], [1430, -1640, 244], [1330, -1920, 312]] },
  // North, ridge behind ridge as the pond and the bridge to the forge see them. The two in front stand where the later stops
  // are, and so low that the cloud lies over them when the flight gets there.
  { id: "mid-low", from: 0, wide: 120, line: [[-350, -1090, 118], [-255, -1160, 146], [-150, -1215, 122], [-60, -1290, 150], [30, -1330, 128]] },
  { id: "mid", from: 0, wide: 150, line: [[-300, -1470, 176], [-190, -1540, 200], [-85, -1590, 168], [40, -1625, 204], [150, -1610, 172], [290, -1560, 208], [400, -1500, 176]] },
  { id: "north-low", from: 0, wide: 185, line: [[-600, -1830, 196], [-440, -1920, 244], [-290, -1965, 206], [-120, -2010, 252], [50, -2040, 214], [210, -2030, 250], [390, -1960, 212]] },
  { id: "north", from: 0, wide: 300, line: [[-860, -2160, 296], [-620, -2290, 356], [-340, -2400, 304], [-60, -2500, 342], [240, -2590, 296], [520, -2560, 336], [800, -2440, 300], [1040, -2310, 362], [1320, -2080, 310]] },
  { id: "north-pale", from: 0, wide: 330, line: [[-900, -2780, 384], [-640, -2900, 430], [-380, -2860, 376], [-100, -2960, 424], [200, -2990, 388], [480, -3010, 436], [780, -2900, 392]] },
];

/**
 * The feet of the later stops' mountains: wooded slopes of fallen rock that lean against the walls and run out under the
 * cloud. They reach as far over the sea of their stop as this says, in metres, more on one side than on the other (in some
 * places the wall drops straight into the cloud), and keep well under the flight.
 */
const FEET = { arena: 24, mission: 30, library: 34, steles: 38, scroll: 36, formation: 26, abode: 14, summit: 4 };

/**
 * The layers. Each is carved, meshed and planted by itself; from, to: the frames it stands there. The library's mountain is
 * in the picture long before its neighbours are there, so its feet come alone first, whole all round. They make way for the
 * feet of all while the forge's rock stands before both.
 */
export const LAYERS = [
  { name: "open", from: 0, to: 65535, chains: CHAINS.filter((c) => !c.from) },
  { name: "behind", from: 300, to: 65535, chains: CHAINS.filter((c) => c.from) },
  { name: "feet", from: 314, to: 65535, feet: true },
  { name: "library", from: L.SHOWS_FROM.library, to: 326, feet: true, only: "library" },
];
/** Do two layers ever stand there together? The library's feet are the same ground as those of all. */
export const together = (a, b) => a !== b && !(a.feet && b.feet);

const hash = (x, z, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 974711);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, -1 to 1. */
export function wave(x, z, s) {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - j].map((t) => t * t * t * (t * (t * 6 - 15) + 10));
  const a = hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u;
  const b = hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u;
  return (a * (1 - v) + b * v) * 2 - 1;
}
export const waves = (x, z, s) => wave(x, z, s) * 0.53 + wave(x * 2.03, z * 2.03, s + 1) * 0.27 + wave(x * 4.1, z * 4.1, s + 2) * 0.13 + wave(x * 8.3, z * 8.3, s + 3) * 0.07;

/** Nearest point of a chain's crest: how far away, and how high the crest is there. */
function crest(c, x, z) {
  let best = [1e9, 0];
  for (let i = 1; i < c.line.length; i++) {
    const [a, b] = [c.line[i - 1], c.line[i]];
    const d = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (z - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)));
    const r = Math.hypot(x - a[0] - d[0] * t, z - a[1] - d[1] * t);
    if (r < best[0]) best = [r, a[2] + (b[2] - a[2]) * t];
  }
  return best;
}

/** The stairs and bridges from stop to stop: x, y, z at both ends (rock/range.mjs). */
const WAYS = (await import("../rock/range.mjs")).WAYS.map((w) => [w.from, w.to, w.id]);

/**
 * The spurs of the feet: ribs of rock that run out from a mountain's wall, or from both sides of a ridge that carries a
 * way, each with knolls on its back, a face or two where it broke off, and a ravine between it and the next. x, z: where
 * it leaves the wall; u: which way it runs; top: height of its back there; fall: how fast it sinks; steep: its flanks.
 */
export function spurs(only) {
  const out = [];
  let k = 0;
  const add = (id, x, z, a, top, long) => {
    // Counted all the same, so that each has the same shape in both layers.
    if (only && id !== only) return k++;
    const r = [0, 1, 2, 3, 4, 5].map((q) => hash(k, q, 4401));
    out.push({ k, x, z, u: [Math.cos(a), Math.sin(a)], top, fall: (0.30 + 0.30 * r[0]) / long, steep: 0.66 + 0.30 * r[1], broken: [18 + 26 * r[2], 62 + 40 * r[3]], step: [r[4] > 0.45 ? 5 + 9 * r[4] : 0, 4 + 12 * r[5]] });
    k++;
  };
  for (const s of L.STOPS) {
    if (!FEET[s.id]) continue;
    const n = Math.round((s.radius + 14) / 9);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.62 * (hash(i, s.hold, 4402) - 0.5)) / n) * 6.28318 + s.hold;
      // Every other one is a small one between two large ones.
      const top = footTop(s, a) + 9 - (i % 2) * (5 + 12 * hash(i, s.hold, 4403));
      add(s.id, s.at[0] + Math.cos(a) * (s.radius - 4), s.at[2] + Math.sin(a) * (s.radius - 4), a, Math.min(top, s.at[1] - 14), i % 2 ? 0.8 : 1.15);
    }
  }
  for (const [a, b, id] of WAYS.slice(1)) {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const turn = Math.atan2(b[2] - a[2], b[0] - a[0]);
    const n = Math.max(2, Math.round(long / 27));
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const t = (i + 0.5 + 0.5 * (hash(i, side + 3, 4404) - 0.5)) / n;
      const y = a[1] + (b[1] - a[1]) * t - (b[2] < -1400 ? 84 : 52) - 22 * hash(i, side + 5, 4405);
      // Of the way to the library only the last stretch stands there as early as the library does.
      add(id === "library" && (1 - t) * long < 56 ? id : `way-${id}`, a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, turn + side * 1.5708 + 0.9 * (hash(i, side + 7, 4406) - 0.5), y, 1);
    }
  }
  return out;
}

/** Where the flight stands when it first looks at a stop in full: some seventy frames before it gets there. */
const COMES = JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames;
/**
 * How high a stop's feet lean against its wall on the side that the angle says: much on one, little on another, and most
 * to the left and to the right of the way up, so that green slopes frame the bare wall.
 */
function footTop(s, a) {
  const eye = COMES[s.hold - 76].p;
  const off = a - Math.atan2(eye[2] - s.at[2], eye[0] - s.at[0]);
  const from = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  return s.sea + FEET[s.id] * (1.0 + 1.6 * waves(Math.cos(a) * 1.6 + s.hold, Math.sin(a) * 1.6, 61)) + 22 * Math.exp(-(((from - 1.15) / 0.62) ** 2)) * Math.min(1, FEET[s.id] / 24);
}

/** The feet before small water has run over them: height at a place. */
function footAt(flight, only) {
  const ribs = spurs(only);
  return (x, z) => {
    // Nothing runs straight on a mountain.
    const [wx, wz] = [x + 11 * waves(x / 48, z / 48, 64), z + 11 * waves(x / 48, z / 48, 65)];
    let up = 0;
    // Between the ribs the ground lies deep, but it does not fall away at once.
    for (const s of L.STOPS) {
      if (!FEET[s.id] || (only && s.id !== only)) continue;
      const [dx, dz] = [wx - s.at[0], wz - s.at[2]];
      up = Math.max(up, Math.min(footTop(s, Math.atan2(dz, dx)) - 21, s.at[1] - 28) - Math.max(0, Math.hypot(dx, dz) - s.radius - 12) * 0.84 + 9 * waves(x / 34, z / 34, 63));
    }
    for (const o of ribs) {
      const [dx, dz] = [wx - o.x, wz - o.z];
      const s = dx * o.u[0] + dz * o.u[1];
      if (s < -12 || s > 230) continue;
      const l = Math.abs(dz * o.u[0] - dx * o.u[1] + 13 * wave(s / 62, o.k * 7.3, 66));
      if (l > 110) continue;
      let y = o.top - Math.max(0, s) * o.fall + 5.5 * wave(s / 21, o.k * 3.1, 67);
      o.broken.forEach((q, i) => (y -= o.step[i] * Math.min(1, Math.max(0, (s - q) / 5))));
      up = Math.max(up, y - (Math.sqrt(l * l + 30) - 5.5) * o.steep);
    }
    // Where the flight comes by they stay well under it, and they bury neither a stair nor the arches of a bridge.
    for (const p of flight) {
      const d = Math.hypot(x - p[0], z - p[2]);
      if (d < 90) up = Math.min(up, p[1] - 36 + Math.max(0, d - 25) * 0.5);
    }
    for (const [a, b] of WAYS) {
      const [t, d] = beside(a, b, x, z);
      if (d < 60) up = Math.min(up, a[1] + (b[1] - a[1]) * t - 30 + Math.max(0, d - 14) * 0.5);
    }
    return Math.max(0, up);
  };
}
/** Of the line from a to b the part beside which a place lies, and how far off it is. */
function beside(a, b, x, z) {
  const e = [b[0] - a[0], b[2] - a[2]];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * e[0] + (z - a[2]) * e[1]) / (e[0] ** 2 + e[1] ** 2)));
  return [t, Math.hypot(x - a[0] - e[0] * t, z - a[2] - e[1] * t)];
}

/** One layer of mountains: heights on the map. */
export function carve({ chains = [], feet, only }, seed, say = () => {}) {
  const n = (GRID.n - 1) / 2 + 1;
  const dx = GRID.cell * 2;
  const N = n * n;
  // What the land would be if no water ran: it also says how fast it rises.
  const aim = new Float32Array(N);
  const foot = feet && footAt(JSON.parse(fs.readFileSync("public/sect/stage/camera.json", "utf8")).frames.filter((_, i) => i > 290 && i % 6 === 0).map((f) => f.p), only);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, z] = [GRID.x0 + i * dx, GRID.z0 + j * dx];
      const [wx, wz] = [x + waves(x / 330, z / 330, seed) * 120, z + waves(x / 330, z / 330, seed + 40) * 120];
      for (const c of chains) {
        const [r, top] = crest(c, wx, wz);
        const q = r / (c.wide * (1 + 0.34 * waves(x / 260, z / 260, seed + 80)));
        if (q >= 1) continue;
        // The map ends in the valley, never in a mountain.
        const edge = Math.min(1, Math.max(0, (Math.min(i, j, n - 1 - i, n - 1 - j) * dx - 24) / 160));
        const up = edge * (top - FLOOR) * (1 + 0.16 * waves(x / 240, z / 240, seed + 120)) * (1 - q * q) ** 0.85;
        aim[j * n + i] = Math.max(aim[j * n + i], up);
      }
      if (foot) aim[j * n + i] = foot(x, z);
    }
  if (foot) return finish(aim, n, dx, seed, 1.7);
  const h = new Float64Array(N);
  for (let k = 0; k < N; k++) h[k] = aim[k] > 0 ? aim[k] * 0.25 + hash(k, 7, seed) * 2 : 0;
  const order = new Uint32Array(N);
  const to = new Int32Array(N);
  const far = new Float32Array(N);
  const area = new Float64Array(N);
  const key = new Float64Array(N);
  const around = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  const K = 0.036;
  const steps = 260;
  // How steep the ground may be before it slides: other rock, other slopes.
  const slide0 = Float32Array.from({ length: N }, (_, k) => 0.70 + 0.30 * waves((k % n) / 30, ((k / n) | 0) / 30, seed + 200));
  for (let s = 0; s < steps; s++) {
    let live = 0;
    for (let k = 0; k < N; k++) if (aim[k] > 0) key[live++] = Math.round(h[k] * 1000) * N + k;
    const sorted = key.subarray(0, live).sort();
    for (let i = 0; i < live; i++) order[i] = sorted[i] % N;
    area.fill(dx * dx);
    for (let q = 0; q < live; q++) {
      const k = order[q];
      const [i, j] = [k % n, (k / n) | 0];
      let steep = 0;
      to[k] = -1;
      if (i === 0 || j === 0 || i === n - 1 || j === n - 1) continue;
      for (let a = 0; a < 8; a++) {
        const [u, v, l] = around[a];
        const m = k + u + v * n;
        // A little chance in the choice, or the valleys would run in eight directions only.
        const d = ((h[k] - h[m]) / l) * (0.72 + 0.56 * hash(k, a, seed + 9 + s));
        if (d > steep) [steep, to[k], far[k]] = [d, m, l * dx];
      }
    }
    for (let q = live - 1; q >= 0; q--) if (to[order[q]] >= 0) area[to[order[q]]] += area[order[q]];
    for (let q = 0; q < live; q++) {
      const k = order[q];
      const rise = aim[k] / 170;
      if (to[k] < 0) {
        h[k] += rise;
        continue;
      }
      const f = (K * area[k] ** 0.45) / far[k];
      const low = h[to[k]];
      h[k] = (h[k] + rise + f * low) / (1 + f);
      // Ground steeper than this slides.
      const most = slide0[k];
      h[k] = Math.min(h[k], low + most * far[k]);
    }
    // Woods hold the soil: crests are round.
    if (s % 4 === 3) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (aim[k] > 0) h[k] += 0.16 * (h[k - 1] + h[k + 1] + h[k - n] + h[k + n] - 4 * h[k]);
    }
    if (s % 60 === 59) say(`  water has run ${s + 1} of ${steps} times`);
  }
  // Back to the heights that were asked for: the tallest thing around a place reaches what its crest says.
  const top = new Float32Array(N);
  const want = new Float32Array(N);
  const R = 14;
  const slide = (src, dst) => {
    const mid = new Float32Array(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let m = 0;
      for (let q = Math.max(0, i - R); q <= Math.min(n - 1, i + R); q++) m = Math.max(m, src[j * n + q]);
      mid[j * n + i] = m;
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let m = 0;
      for (let q = Math.max(0, j - R); q <= Math.min(n - 1, j + R); q++) m = Math.max(m, mid[q * n + i]);
      dst[j * n + i] = m;
    }
  };
  slide(h, top);
  slide(aim, want);
  let k0 = Float32Array.from(top, (t, k) => (t > 1 ? Math.min(1.3, want[k] / t) : 0));
  for (let pass = 0; pass < 40; pass++) {
    const next = k0.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      let [sum, w] = [0, 0];
      for (const m of [k, k - 1, k + 1, k - n, k + n]) if (k0[m] > 0) [sum, w] = [sum + k0[m], w + 1];
      if (w) next[k] = sum / w;
    }
    k0 = next;
  }
  const small = Float32Array.from(h, (v, k) => v * k0[k] + FLOOR);
  return finish(small, n, dx, seed);
}

/** On to the fine map, with the unevenness of the ground that the water model is too coarse for. */
function finish(small, n, dx, seed, wash = 1) {
  const out = new Float32Array(GRID.n * GRID.n);
  for (let j = 0; j < GRID.n; j++)
    for (let i = 0; i < GRID.n; i++) {
      const [x, z] = [GRID.x0 + i * GRID.cell, GRID.z0 + j * GRID.cell];
      // Read a little beside the place, now here, now there: water on a grid runs in straight lines, water on a hill does not.
      const p = Math.min(n - 1.01, Math.max(0, i / 2 + (wave(x / 150, z / 150, seed + 400) * 26 + wave(x / 52, z / 52, seed + 410) * 9) / dx));
      const q = Math.min(n - 1.01, Math.max(0, j / 2 + (wave(x / 150, z / 150, seed + 420) * 26 + wave(x / 52, z / 52, seed + 430) * 9) / dx));
      const [a, b] = [Math.floor(p), Math.floor(q)];
      const [u, v] = [p - a, q - b];
      const k = b * n + a;
      const y = (small[k] * (1 - u) + small[k + 1] * u) * (1 - v) + (small[k + n] * (1 - u) + small[k + n + 1] * u) * v;
      const up = Math.min(1, Math.max(0, (y - FLOOR) / 40));
      out[j * GRID.n + i] = y + up * (waves(x / 46, z / 46, seed + 300) * 5.5 + wave(x / 13, z / 13, seed + 330) * 0.9);
    }
  gullies(out, seed + 700, wash);
  return out;
}

/** Small water on the finished slopes: gullies twenty to sixty metres apart, and spurs between them. */
function gullies(h, seed, wash) {
  const { n, cell } = GRID;
  const N = n * n;
  const live = [];
  for (let k = 0; k < N; k++) if (h[k] > FLOOR + 6) live.push(k);
  const key = new Float64Array(live.length);
  const order = new Uint32Array(live.length);
  const to = new Int32Array(N);
  const far = new Float32Array(N);
  const area = new Float64Array(N);
  const around = [[1, 1], [-1, 1], [n, 1], [-n, 1], [n + 1, 1.4142], [n - 1, 1.4142], [1 - n, 1.4142], [-1 - n, 1.4142]];
  for (let s = 0; s < 26; s++) {
    live.forEach((k, i) => (key[i] = Math.round(h[k] * 500) * N + k));
    key.sort();
    for (let i = 0; i < key.length; i++) order[i] = key[i] % N;
    area.fill(cell * cell);
    for (const k of order) {
      let steep = 0;
      to[k] = -1;
      for (let a = 0; a < 8; a++) {
        const m = k + around[a][0];
        const d = ((h[k] - h[m]) / around[a][1]) * (0.75 + 0.5 * hash(k, a, seed + s));
        if (d > steep) [steep, to[k], far[k]] = [d, m, around[a][1] * cell];
      }
    }
    for (let q = order.length - 1; q >= 0; q--) if (to[order[q]] >= 0) area[to[order[q]]] += area[order[q]];
    for (const k of order) {
      if (to[k] < 0) continue;
      // Broad streams have done their work already.
      const f = (0.0075 * wash * Math.min(area[k], 2600) ** 0.5) / far[k];
      h[k] = Math.min((h[k] + f * h[to[k]]) / (1 + f), h[to[k]] + (wash > 1 ? 2.6 : 1.15) * far[k]);
    }
  }
  for (let pass = 0; pass < 2; pass++) for (const k of live) h[k] += 0.12 * (h[k - 1] + h[k + 1] + h[k - n] + h[k + n] - 4 * h[k]);
}

/** Height of a layer at any place, metres. */
export function heightOf(map) {
  const { n, cell, x0, z0 } = GRID;
  return (x, z) => {
    const [p, q] = [(x - x0) / cell, (z - z0) / cell];
    const [i, j] = [Math.floor(p), Math.floor(q)];
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return FLOOR;
    const [u, v] = [p - i, q - j];
    const k = j * n + i;
    return (map[k] * (1 - u) + map[k + 1] * u) * (1 - v) + (map[k + n] * (1 - u) + map[k + n + 1] * u) * v;
  };
}

/** All layers with their maps. `kept`: the folder an earlier run left them in. */
export function carveAll(kept, anew, say) {
  fs.mkdirSync(kept, { recursive: true });
  return LAYERS.map((l, i) => {
    const file = `${kept}/land-${l.name}.f32`;
    if (anew || !fs.existsSync(file)) {
      say(`carving "${l.name}"`);
      const map = carve(l, 1100 + (l.feet ? 2 : i) * 517, say);
      fs.writeFileSync(file, Buffer.from(map.buffer));
      return { ...l, map };
    }
    return { ...l, map: new Float32Array(new Uint8Array(fs.readFileSync(file)).buffer) };
  });
}
