// Every still water: flat sheets with an uneven outline that slips under the stones of the bank.
//
//   node scripts/stage/water.mjs [public/sect/stage]
import { buildMesh, IDENTITY, writePack } from "./pack-lib.mjs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const load = (f) => import(pathToFileURL(path.resolve(f)).href);
const { FALL, POND, stopOf, stopPoint } = await load("src/stage/scene/layout.ts");
const { materialId } = await load("src/stage/scene/materials.ts");
const out = process.argv[2] ?? "public/sect/stage";
const RINGS = 10;
const TURN = 96;

/** edge(a) is the shore in world metres; the sheet is a fan of rings from the middle out to it. */
function sheet(name, [cx, y, cz], edge) {
  const P = [cx, y, cz];
  const I = [];
  for (let r = 1; r <= RINGS; r++)
    for (let k = 0; k < TURN; k++) {
      const [x, z] = edge((k / TURN) * Math.PI * 2);
      P.push(cx + (x - cx) * (r / RINGS), y, cz + (z - cz) * (r / RINGS));
    }
  const at = (r, k) => (r === 0 ? 0 : 1 + (r - 1) * TURN + (k % TURN));
  for (let r = 0; r < RINGS; r++)
    for (let k = 0; k < TURN; k++) {
      if (r) I.push(at(r, k), at(r, k + 1), at(r + 1, k));
      I.push(at(r, k + 1), at(r + 1, k + 1), at(r + 1, k));
    }
  // Its face has to look up, whichever way the shore runs round.
  const cross = (P[5] - cz) * (P[6] - cx) - (P[3] - cx) * (P[8] - cz);
  if (cross > 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const n = P.length / 3;
  return buildMesh({ name, positions: Float32Array.from(P), normals: Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), materials: materialId("water"), indices: Uint32Array.from(I) }, { levels: 1 });
}
/** A shore given in a stop's own plan: radius by angle round a middle. */
const inPlan = (stop, x, y, z, radius) => {
  const s = stopOf(stop);
  return [
    stopPoint(s, x, y, z),
    (a) => {
      const r = radius(a);
      const p = stopPoint(s, x + r * Math.cos(a), y + r * Math.sin(a), z);
      return [p[0], p[2]];
    },
  ];
};

const pond = sheet("pond", POND.center, (a) => {
  // A bent oval, a little larger than the pond so the bank hides its edge.
  const w = 1.04 + 0.05 * Math.sin(a * 3 + 0.6) + 0.03 * Math.sin(a * 5 + 2.1);
  return [POND.center[0] + ((Math.cos(a) * POND.size[0]) / 2) * w, POND.center[2] + ((Math.sin(a) * POND.size[1]) / 2) * w];
});
// The koi pool under the abode's fall: the shore of blender/xianxia-sect/stage/abode/garden.py (pool_edge), half a metre wider.
const koi = sheet("koi pool", ...inPlan("abode", 14.4, 18.4, FALL.pool[1] - stopOf("abode").at[1], (a) => 10.2 * (1 + 0.07 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(5 * a + 2.1)) + 0.5));
// The lotus pool: library_site.py (LOTUS, lotus_edge).
const lotus = sheet("lotus pool", ...inPlan("library", -21, -15, -0.35, (a) => 7.7 * (1 + 0.05 * Math.sin(3 * a + 1) + 0.03 * Math.sin(5 * a)) + 0.35));
/** A stream: a band of water along a line [x, y, width] in a stop's plan, its edges uneven, all at one height. */
function band(name, stop, line, z, steps = 90, across = 6) {
  const s = stopOf(stop);
  const n = line.length - 1;
  const at = (t) => {
    // Through the points, bent as blender's own spline of them (Catmull and Rom).
    const i = Math.min(n - 1, Math.floor(t * n));
    const u = t * n - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => line[Math.max(0, Math.min(n, i + k))]);
    return [0, 1, 2].map((k) => (k === 2 ? b[2] + (c[2] - b[2]) * u : 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)));
  };
  const P = [];
  const I = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [x, y, w] = at(t);
    const [p, q] = [at(Math.max(0, t - 0.004)), at(Math.min(1, t + 0.004))];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, ny] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    for (let k = 0; k <= across; k++) {
      const side = (k / across) * 2 - 1;
      const r = side * (w / 2 + 0.35 + 0.28 * Math.sin(i * 0.61 + side * 2) + 0.16 * Math.sin(i * 1.37 + side * 5));
      P.push(...stopPoint(s, x + nx * r, y + ny * r, z));
    }
  }
  for (let i = 0; i < steps; i++)
    for (let k = 0; k < across; k++) {
      const a = i * (across + 1) + k;
      I.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  const v = (i) => [P[I[i] * 3], P[I[i] * 3 + 2]];
  const [a, b, c] = [v(0), v(1), v(2)];
  if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const m = P.length / 3;
  return buildMesh({ name, positions: Float32Array.from(P), normals: Float32Array.from({ length: m * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), materials: materialId("water"), indices: Uint32Array.from(I) }, { levels: 1 });
}
// The stream that leads the pool's water across the abode's garden and off its rim: STREAM in abode/garden.py.
const STREAM = [[18.5, 9.2, 8], [20.6, 3, 7.6], [17.2, -4.2, 7], [11.8, -10.6, 8.4], [11.6, -18.6, 13], [16.4, -26.6, 9], [18.4, -34, 7], [15.8, -41, 6], [14.8, -45.9, 4.6]];
const stream = band("abode stream", "abode", STREAM, 0.24);
const meshes = [pond, koi, lotus, stream];
console.log(writePack(`${out}/water.spk`, meshes, meshes.map((_, mesh) => ({ mesh, matrix: IDENTITY, flags: 0 }))));
