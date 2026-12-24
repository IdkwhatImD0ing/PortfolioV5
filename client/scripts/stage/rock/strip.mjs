// Takes mountains out of finished packs without touching the rest: their baked light stays as it is.
//
//   node scripts/stage/rock/strip.mjs <pack.spk> <name,name,...> [out.spk]
import { readPack, savePack } from "../pack-lib.mjs";

const [file, names, out = file] = process.argv.slice(2);
const gone = names.split(",");
const pack = readPack(file);
const [M, V, T, C, G, I] = ["meshes", "vertices", "tris", "clusters", "light", "instances"].map((k) => pack.words(k));
const n = M.length / 44;
const parts = { vertices: [], tris: [], clusters: [], light: [], meshes: [] };
const total = { vertices: 0, tris: 0, clusters: 0, lights: 0 };
const place = new Map();
const kept = [];
for (let i = 0; i < n; i++) {
  const name = pack.head.meshes[i].name;
  if (gone.includes(name.replace(/-shade$/, "").replace(/-\d+$/, "")) || gone.includes(name.replace(/-shade(-\d+)?$/, ""))) continue;
  const r = M.slice(i * 44, i * 44 + 44);
  const v0 = r[14];
  const v1 = i + 1 < n ? M[(i + 1) * 44 + 14] : V.length / 6;
  let [c0, c1] = [Infinity, 0];
  for (let k = 0; k < r[12]; k++) {
    c0 = Math.min(c0, r[20 + k * 4]);
    c1 = Math.max(c1, r[20 + k * 4] + r[21 + k * 4]);
  }
  const c = C.slice(c0 * 8, c1 * 8);
  const t0 = c[6];
  const t1 = c[c.length - 2] + ((c[c.length - 1] >>> 8) & 255);
  for (let k = 0; k < c.length; k += 8) {
    c[k + 5] += total.vertices - v0;
    c[k + 6] += total.tris - t0;
  }
  for (let k = 0; k < r[12]; k++) r[20 + k * 4] += total.clusters - c0;
  const lit = r[13] & 2;
  if (lit) parts.light.push(G.slice(r[15] * 2, (r[15] + v1 - v0) * 2));
  r[14] = total.vertices;
  r[15] = total.lights;
  parts.vertices.push(V.slice(v0 * 6, v1 * 6));
  parts.tris.push(T.slice(t0, t1));
  parts.clusters.push(c);
  parts.meshes.push(r);
  total.vertices += v1 - v0;
  total.tris += t1 - t0;
  total.clusters += c1 - c0;
  if (lit) total.lights += v1 - v0;
  place.set(i, kept.length);
  kept.push(pack.head.meshes[i]);
}
const join = (list) => {
  const o = new Uint32Array(list.reduce((s, a) => s + a.length, 0));
  let at = 0;
  for (const a of list) {
    o.set(a, at);
    at += a.length;
  }
  return o;
};
const inst = [];
for (let i = 0; i < I.length; i += 20) {
  if (!place.has(I[i + 12])) continue;
  const r = I.slice(i, i + 20);
  r[12] = place.get(I[i + 12]);
  inst.push(r);
}
const sections = Object.fromEntries(Object.keys(pack.sections).map((k) => [k, join(k === "instances" ? inst : parts[k])]));
const e = savePack(out, { ...pack.head, counts: { ...pack.head.counts, ...total, meshes: kept.length, instances: inst.length }, meshes: kept }, sections);
console.log(`${out}: ${n - kept.length} of ${n} meshes taken out, ${(e.bytes / 1e6).toFixed(2)} MB`);
