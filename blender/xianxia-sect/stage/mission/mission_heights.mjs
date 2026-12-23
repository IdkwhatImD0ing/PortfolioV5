// The rock under the marble stair and round the mission hall as a height picture for mission_stair.py. From client/, whenever
// the rock changes:
//
//   node ../blender/xianxia-sect/stage/mission/mission_heights.mjs   ->  stage/in/mission/ground.json, ground.f32
//
// Then: bash stage/box.sh push in/mission
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { readPack } = await import(pathToFileURL(path.resolve("scripts/stage/pack-lib.mjs")).href);
const OUT = "../blender/xianxia-sect/stage/in/mission";
const box = { x0: -215, x1: 100, z0: -760, z1: -540 };
const STEP = 0.5;
const NX = Math.round((box.x1 - box.x0) / STEP) + 1;
const NZ = Math.round((box.z1 - box.z0) / STEP) + 1;
const H = new Float32Array(NX * NZ).fill(-999);
let used = 0;
for (const file of fs.readdirSync("public/sect/stage").filter((f) => /^rock-(mission|library|range.*|loose-.*)\.spk$/.test(f))) {
  const { head, words } = readPack(`public/sect/stage/${file}`);
  const v = words("vertices"), t = words("tris"), c = words("clusters"), m = words("meshes"), inst = words("instances");
  const mf = new Float32Array(m.buffer), cf = new Float32Array(c.buffer), nf = new Float32Array(inst.buffer);
  for (let i = 0; i < head.counts.instances; i++) {
    const M = nf.subarray(i * 20, i * 20 + 12);
    const k = inst[i * 20 + 12] * 44;
    const at = [0, 1, 2].map((r) => M[r * 4] * mf[k + 4] + M[r * 4 + 1] * mf[k + 5] + M[r * 4 + 2] * mf[k + 6] + M[r * 4 + 3]);
    const rad = mf[k + 7] * Math.hypot(M[0], M[4], M[8]);
    if (at[0] + rad < box.x0 || at[0] - rad > box.x1 || at[2] + rad < box.z0 || at[2] - rad > box.z1 || at[1] + rad < 0) continue;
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
            if (y > H[x * NZ + z] && y < 230) H[x * NZ + z] = y;
          }
      }
    }
  }
}
fs.writeFileSync(`${OUT}/ground.f32`, Buffer.from(H.buffer));
fs.writeFileSync(`${OUT}/ground.json`, JSON.stringify({ ...box, step: STEP, nx: NX, nz: NZ }));
const at = (x, z) => H[Math.round((x - box.x0) / STEP) * NZ + Math.round((z - box.z0) / STEP)];
const { stopOf, stopPoint } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const [a, b] = [stopPoint(stopOf("mission"), 54, -12, -0.2), stopPoint(stopOf("library"), 0, -49, -0.25)];
const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
const side = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l];
console.log(`${used} meshes; ${l.toFixed(1)} m; rock against the line, left, middle, right:`);
for (let s = -4; s <= l + 4; s += 6) {
  const p = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * s) / l);
  console.log(s, p.map((v) => v.toFixed(1)).join(" "), "|", [-8, -4, 0, 4, 8].map((o) => (at(p[0] + side[0] * o, p[2] + side[1] * o) - p[1]).toFixed(1)).join(" "));
}
