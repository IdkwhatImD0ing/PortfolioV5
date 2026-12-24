// The sect at night as the summit sees it, 200 to 1600 m away: every lit window, lantern and fire as one point of light.
// Reads the glowing paper and the embers out of the packs, joins what lies within two metres, adds the lanterns along the
// bridges and stairs, and writes src/stage/scene/night-lights.ts. From client/, when a stop's lights change:
//
//   node ../blender/xianxia-sect/stage/summit/night_lights.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { eachTriangle } = await load("scripts/stage/plants/ground.mjs");
const { MATERIALS } = await load("src/stage/scene/materials.ts");
const { BRIDGE, STOPS, stopOf, stopPoint } = await load("src/stage/scene/layout.ts");
const DIR = "public/sect/stage";
const LIT = new Map([["paper_lit", 1], ["ember", 1], ["molten", 1]].map(([n, w]) => [MATERIALS.findIndex((m) => m.name === n), w]));
const EVERYWHERE = [-1e5, -1e5, -1e5, 1e5, 1e5, 1e5];
/** Side of the cells whose light becomes one point, and the most points of one place, brightest first. */
const CELL = 2.2;
const MOST = { gate: 34, bridge: 8, terrace: 16, forge: 46, arena: 26, mission: 64, library: 72, steles: 26, scroll: 30, formation: 34, abode: 0, summit: 0 };

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const out = {};
for (const place of Object.keys(MOST)) {
  if (!MOST[place]) continue;
  const cells = new Map();
  eachTriangle(DIR, new RegExp(`^${place}-`), EVERYWHERE, (ax, ay, az, bx, by, bz, cx, cy, cz, mat) => {
    if (!LIT.has(mat)) return;
    const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const area = Math.hypot(...n) / 2;
    if (area < 1e-5) return;
    const m = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
    const key = m.map((v) => Math.round(v / CELL)).join();
    const c = cells.get(key) ?? { a: 0, p: [0, 0, 0], n: [0, 0, 0] };
    c.a += area;
    for (let k = 0; k < 3; k++) {
      c.p[k] += m[k] * area;
      c.n[k] += n[k] / 2;
    }
    cells.set(key, c);
  });
  const all = [...cells.values()].filter((c) => c.a > 0.12).sort((p, q) => q.a - p.a);
  const list = [];
  for (const c of all) {
    const p = c.p.map((v) => v / c.a);
    // A pane looks one way: its point stands a step before it, clear of the lattice and the posts.
    const l = Math.hypot(...c.n) / c.a;
    if (l > 0.35) for (let k = 0; k < 3; k += 2) p[k] += (c.n[k] / c.a / l) * 0.7;
    if (list.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < CELL * 0.8)) continue;
    list.push([...p, Math.min(1, Math.sqrt(c.a) / 2.6)]);
    if (list.length >= MOST[place]) break;
  }
  out[place] = list;
}
// Lanterns on the rails of the ways between the places, one side and then the other.
const at = (stop, x, y, z = 0) => stopPoint(stopOf(stop), x, y, z);
const WAYS = {
  bridge: [BRIDGE],
  // The plank road (forge/way.py, KEYS), the chain bridge with its sag and the ridge stair (arena/arena.py), the marble stair (mission/mission_stair.py).
  forge: [[[-68, 70.4, -207.5], [-46, 69, -206.5], [-22, 68.8, -217], [8, 71.2, -228.5], [27, 76.4, -244], [38, 81.5, -263], [50.5, 87.6, -283], [60, 93, -296]]],
  arena: [[[78, 95, -372], [58, 97, -391.5], [38, 101.5, -411], [18, 109, -430.5], [-0.7, 119.5, -449]], [[-69, 119.7, -503], [-90, 128, -539], [-111, 139.6, -574]]],
  mission: [[[-100.65, 139.8, -650], [81.34, 164.75, -742.75]]],
  steles: [[at("steles", 0, -138.6, -20), at("steles", 0, -57, -0.3)]],
  scroll: [[at("steles", -15, 47.2), at("scroll", 12, -46.4)], [at("scroll", 46.4, -3.5), at("formation", 0, -64.4)]],
};
for (const [place, ways] of Object.entries(WAYS))
  for (const way of ways)
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const side = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l];
      const n = Math.max(1, Math.round(l / 9.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const s = (k % 2 ? 1 : -1) * 2.1;
        (out[place] ??= []).push([a[0] + (b[0] - a[0]) * t + side[0] * s, a[1] + (b[1] - a[1]) * t + 1.7, a[2] + (b[2] - a[2]) * t + side[1] * s, 0.16 + 0.1 * rand()]);
      }
    }
// The arena has no lamps of its own: a torch at the foot of every third banner, and light in the judges' pavilions.
for (let k = 0; k < 14; k++) {
  const a = ((k + 0.3) / 14) * Math.PI * 2;
  out.arena.push([...at("arena", 29 * Math.cos(a), 29 * Math.sin(a), 2.2), 0.3 + 0.12 * rand()]);
}
// The summit sees the Mission Hall from behind: its back and side bays, which have boards by day, stand open and lit.
for (let k = 0; k < 9; k++) out.mission.push([...at("mission", -15.2 + k * 3.8, 38.6, 7.0), 0.62]);
for (const s of [-1, 1]) for (let k = 0; k < 4; k++) out.mission.push([...at("mission", s * 20.6, 21.5 + k * 4, 7.0), 0.58]);
// Lanterns down the aisle of the steles and round their pavilion.
for (const s of [-1, 1]) for (let k = 0; k < 6; k++) out.steles.push([...at("steles", s * 6.6, -40 + k * 9.4, 1.6), 0.3]);
for (let k = 0; k < 8; k++) out.steles.push([...at("steles", 7.4 * Math.cos((k + 0.5) * Math.PI / 4), 21.5 + 7.4 * Math.sin((k + 0.5) * Math.PI / 4), 4.4), 0.5]);
// Over each place its own faint glow, as wide as its court: light on haze and stone that the points alone do not give.
const GLOWS = [
  [0, 45, 0, 0.8], [0, 52, 12, 0.5], [-95, 74, -185, 0.7], [107.7, 101, -329.8, 1], [112, 106, -345, 0.75], [-35, 123, -485, 0.7],
  [...at("mission", 0, -18, 5), 0.8], [...at("mission", 0, 38, 7), 0.9], [132.1, 172, -768.6, 0.9], [132.1, 192, -768.6, 0.8], [...at("steles", 0, 21, 5), 0.6],
  [...at("steles", 0, -12, 3), 0.45], [...at("scroll", 12, 29, 5), 0.5],
];
const n1 = (v) => Number(v.toFixed(1));
let text = `// Written by blender/xianxia-sect/stage/summit/night_lights.mjs out of the packs: do not edit by hand.
/**
 * Every lit window, lantern and fire of the places the summit looks back on, as one point each: [x, y, z, size 0 to 1] in
 * world metres. The entries of kind "lights" in scene/life.ts draw them.
 */
export const NIGHT_LIGHTS = {
`;
for (const [place, list] of Object.entries(out)) text += `  ${place}: [\n${list.map((p) => `    [${n1(p[0])}, ${n1(p[1])}, ${n1(p[2])}, ${Number(p[3].toFixed(2))}],`).join("\n")}\n  ],\n`;
text += `} satisfies Record<string, [number, number, number, number][]>;
/** The glow over each place. */
export const NIGHT_GLOWS: [number, number, number, number][] = [\n${GLOWS.map((p) => `  [${n1(p[0])}, ${n1(p[1])}, ${n1(p[2])}, ${p[3]}],`).join("\n")}\n];\n`;
fs.mkdirSync("out/built", { recursive: true });
fs.writeFileSync(process.argv[2] ?? "src/stage/scene/night-lights.ts", text);
console.log(Object.entries(out).map(([p, l]) => `${p} ${l.length}`).join(", "), "of", STOPS.length, "stops");
