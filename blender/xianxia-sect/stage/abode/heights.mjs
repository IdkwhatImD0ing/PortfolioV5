// The rock person's ground round the abode and its two stairs, as two height pictures for the Python side: "low" is the
// highest surface under 257 m (the garden, not the cliff over it), "top" the highest of all. From client/, whenever the
// rock packs change:
//
//   node ../blender/xianxia-sect/stage/abode/heights.mjs   ->  stage/in/abode/ground.json, low.f32, top.f32
//
// Then: bash stage/box.sh push in/abode
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { readPack } = await import(pathToFileURL(path.resolve("scripts/stage/pack-lib.mjs")).href);
const OUT = "../blender/xianxia-sect/stage/in/abode";
const box = { x0: 10, x1: 250, z0: -1500, z1: -1215 };
const STEP = 0.4;
const NX = Math.round((box.x1 - box.x0) / STEP) + 1;
const NZ = Math.round((box.z1 - box.z0) / STEP) + 1;
const H = new Float32Array(NX * NZ).fill(-999);
const L = new Float32Array(NX * NZ).fill(-999);
let used = 0;
for (const file of fs.readdirSync("public/sect/stage").filter((f) => /^rock-(abode|summit|formation|range)\.spk$/.test(f))) {
  const { head, words } = readPack(`public/sect/stage/${file}`);
  const v = words("vertices"), t = words("tris"), c = words("clusters"), m = words("meshes"), inst = words("instances");
  const mf = new Float32Array(m.buffer), cf = new Float32Array(c.buffer), nf = new Float32Array(inst.buffer);
  for (let i = 0; i < head.counts.instances; i++) {
    const M = nf.subarray(i * 20, i * 20 + 12);
    const k = inst[i * 20 + 12] * 44;
    const at = [0, 1, 2].map((r) => M[r * 4] * mf[k + 4] + M[r * 4 + 1] * mf[k + 5] + M[r * 4 + 2] * mf[k + 6] + M[r * 4 + 3]);
    const rad = mf[k + 7] * Math.hypot(M[0], M[4], M[8]);
    if (at[0] + rad < box.x0 || at[0] - rad > box.x1 || at[2] + rad < box.z0 || at[2] - rad > box.z1 || at[1] + rad < 0 || inst[i * 20 + 13] & 4) continue;
    used++;
    const [first, count] = [m[k + 20], m[k + 21]];
    for (let q = first; q < first + count; q++) {
      const fv = c[q * 8 + 5], ft = c[q * 8 + 6], nt = (c[q * 8 + 7] >>> 8) & 255;
      const P = (j) => {
        const a = v[(fv + j) * 6], b = v[(fv + j) * 6 + 1];
        const p = [mf[k] + mf[k + 3] * (a & 65535), mf[k + 1] + mf[k + 3] * (a >>> 16), mf[k + 2] + mf[k + 3] * (b & 65535)];
        return [0, 1, 2].map((r) => M[r * 4] * p[0] + M[r * 4 + 1] * p[1] + M[r * 4 + 2] * p[2] + M[r * 4 + 3]);
      };
      for (let j = 0; j < nt; j++) {
        const w = t[ft + j];
        const [A, B, C] = [P(w & 255), P((w >>> 8) & 255), P((w >>> 16) & 255)];
        const x0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) - box.x0) / STEP)), x1 = Math.min(NX - 1, Math.floor((Math.max(A[0], B[0], C[0]) - box.x0) / STEP));
        const z0 = Math.max(0, Math.ceil((Math.min(A[2], B[2], C[2]) - box.z0) / STEP)), z1 = Math.min(NZ - 1, Math.floor((Math.max(A[2], B[2], C[2]) - box.z0) / STEP));
        const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]);
        if (Math.abs(d) < 1e-9) continue;
        for (let x = x0; x <= x1; x++)
          for (let z = z0; z <= z1; z++) {
            const px = box.x0 + x * STEP, pz = box.z0 + z * STEP;
            const u = ((px - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (pz - A[2])) / d;
            const s = ((B[0] - A[0]) * (pz - A[2]) - (px - A[0]) * (B[2] - A[2])) / d;
            if (u < -0.001 || s < -0.001 || u + s > 1.001) continue;
            const y = A[1] + u * (B[1] - A[1]) + s * (C[1] - A[1]);
            const o = x * NZ + z;
            if (y > H[o]) H[o] = y;
            if (y > L[o] && y < 257) L[o] = y;
          }
      }
    }
  }
}
fs.writeFileSync(`${OUT}/top.f32`, Buffer.from(H.buffer));
fs.writeFileSync(`${OUT}/low.f32`, Buffer.from(L.buffer));
fs.writeFileSync(`${OUT}/ground.json`, JSON.stringify({ ...box, step: STEP, nx: NX, nz: NZ }));
const { stopOf, stopPoint } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const S = stopOf("abode");
const at = (x, y, h) => { const p = stopPoint(S, x, y); return h[Math.round((p[0] - box.x0) / STEP) * NZ + Math.round((p[2] - box.z0) / STEP)] - 250; };
console.log(`${used} meshes. The garden in its own plan, x across, y down (metres over 250):`);
console.log("       " + Array.from({ length: 25 }, (_, i) => String(-48 + i * 4).padStart(6)).join(""));
for (let y = 28; y >= -52; y -= 4) console.log(String(y).padStart(5) + "  " + Array.from({ length: 25 }, (_, i) => at(-48 + i * 4, y, L).toFixed(1).padStart(6)).join(""));
