// Reads the site's .glb(.gz) files into plain arrays, in world space (y up, metres).
import { MeshoptDecoder } from "meshoptimizer";
import fs from "node:fs";
import zlib from "node:zlib";

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const UNIT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

export async function readGlb(file) {
  await MeshoptDecoder.ready;
  let data = fs.readFileSync(file);
  if (file.endsWith(".gz")) data = zlib.gunzipSync(data);
  const jsonLen = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = data.subarray(20 + jsonLen + 8);
  const views = json.bufferViews.map((v) => {
    const x = v.extensions?.KHR_meshopt_compression ?? v.extensions?.EXT_meshopt_compression;
    if (!x) return new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0), v.byteLength).slice();
    const out = new Uint8Array(x.count * x.byteStride);
    const src = new Uint8Array(bin.buffer, bin.byteOffset + (x.byteOffset ?? 0), x.byteLength);
    MeshoptDecoder.decodeGltfBuffer(out, x.count, x.byteStride, src, x.mode, x.filter);
    return out;
  });
  const read = (i) => {
    const a = json.accessors[i];
    const T = TYPES[a.componentType];
    const n = SIZE[a.type];
    const v = views[a.bufferView];
    const meta = json.bufferViews[a.bufferView];
    const x = meta.extensions?.KHR_meshopt_compression ?? meta.extensions?.EXT_meshopt_compression;
    const stride = (x?.byteStride ?? meta.byteStride) || n * T.BYTES_PER_ELEMENT;
    const out = a.type === "SCALAR" ? new Uint32Array(a.count) : new Float32Array(a.count * n);
    const dv = new DataView(v.buffer, v.byteOffset);
    const get = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType];
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        let q = dv[get]((a.byteOffset ?? 0) + k * stride + c * T.BYTES_PER_ELEMENT, true);
        if (a.normalized) q = Math.max(-1, q / UNIT[a.componentType]);
        out[k * n + c] = q;
      }
    return out;
  };
  const world = new Map();
  const walk = (i, parent) => {
    const nd = json.nodes[i];
    let m = nd.matrix;
    if (!m) {
      const [x, y, z, w] = nd.rotation ?? [0, 0, 0, 1];
      const s = nd.scale ?? [1, 1, 1];
      const t = nd.translation ?? [0, 0, 0];
      m = [
        (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
        2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
        2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
        t[0], t[1], t[2], 1,
      ];
    }
    if (parent) m = m.map((_, k) => [0, 1, 2, 3].reduce((sum, r) => sum + parent[r * 4 + (k % 4)] * m[Math.floor(k / 4) * 4 + r], 0));
    world.set(i, m);
    for (const c of nd.children ?? []) walk(c, m);
  };
  for (const r of json.scenes[json.scene ?? 0].nodes) walk(r, null);
  const out = [];
  for (const [i, m] of world) {
    const nd = json.nodes[i];
    if (nd.mesh === undefined) continue;
    const inst = nd.extensions?.EXT_mesh_gpu_instancing;
    for (const p of json.meshes[nd.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue;
      const pos = read(p.attributes.POSITION);
      const idx = p.indices !== undefined ? Uint32Array.from(read(p.indices)) : Uint32Array.from({ length: pos.length / 3 }, (_, k) => k);
      const uv = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : undefined;
      let nor = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : undefined;
      const P = new Float32Array(pos.length);
      for (let k = 0; k < pos.length; k += 3) {
        const [x, y, z] = [pos[k], pos[k + 1], pos[k + 2]];
        P[k] = m[0] * x + m[4] * y + m[8] * z + m[12];
        P[k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        P[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      if (nor) {
        const q = new Float32Array(nor.length);
        for (let k = 0; k < nor.length; k += 3) {
          const [x, y, z] = [nor[k], nor[k + 1], nor[k + 2]];
          const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
          const l = Math.hypot(...v) || 1;
          q.set([v[0] / l, v[1] / l, v[2] / l], k);
        }
        nor = q;
      }
      out.push({ name: nd.name ?? json.meshes[nd.mesh].name, material: json.materials?.[p.material]?.name ?? "", positions: P, normals: nor, uvs: uv, indices: idx, instanced: !!inst });
    }
  }
  return out;
}

/** Smooth normals that break at hard edges. Welds by position first. */
export function creasedNormals(mesh, degrees = 40) {
  const { positions: P, indices: I } = mesh;
  const key = new Map();
  const weld = new Uint32Array(P.length / 3);
  for (let i = 0; i < weld.length; i++) {
    const k = `${Math.round(P[i * 3] * 2000)},${Math.round(P[i * 3 + 1] * 2000)},${Math.round(P[i * 3 + 2] * 2000)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  const tn = new Float32Array(I.length);
  const at = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    tn.set([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t);
    for (let k = 0; k < 3; k++) {
      const w = weld[I[t + k]];
      if (!at.has(w)) at.set(w, []);
      at.get(w).push(t);
    }
  }
  const cos = Math.cos((degrees * Math.PI) / 180);
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = new Uint32Array(I.length);
  const seen = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const l0 = Math.hypot(tn[t], tn[t + 1], tn[t + 2]) || 1;
    for (let k = 0; k < 3; k++) {
      const i = I[t + k];
      const n = [0, 0, 0];
      for (const o of at.get(weld[i])) {
        const l = Math.hypot(tn[o], tn[o + 1], tn[o + 2]) || 1;
        if ((tn[o] * tn[t] + tn[o + 1] * tn[t + 1] + tn[o + 2] * tn[t + 2]) / (l * l0) >= cos) {
          n[0] += tn[o];
          n[1] += tn[o + 1];
          n[2] += tn[o + 2];
        }
      }
      const l = Math.hypot(...n) || 1;
      const q = [n[0] / l, n[1] / l, n[2] / l];
      const id = `${i},${q.map((x) => Math.round(x * 60)).join()}`;
      let at2 = seen.get(id);
      if (at2 === undefined) {
        at2 = pos.length / 3;
        seen.set(id, at2);
        pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        nor.push(...q);
        if (mesh.uvs) uv.push(mesh.uvs[i * 2], mesh.uvs[i * 2 + 1]);
      }
      idx[t + k] = at2;
    }
  }
  return { ...mesh, positions: Float32Array.from(pos), normals: Float32Array.from(nor), uvs: mesh.uvs ? Float32Array.from(uv) : undefined, indices: idx };
}
