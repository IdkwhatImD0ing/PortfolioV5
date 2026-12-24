// Measures finished packs: how near the rock comes to the flight, and what stands between the holds and their sun.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { INSTANCE, readPack } from "../pack-lib.mjs";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const rad = (d) => (d * Math.PI) / 180;

/** Calls `each(x, y, z, name, flags, range)` for the corners of every full-detail triangle of a pack, three by three. */
export function walkPack(file, each) {
  const pack = readPack(file);
  const [M, V, T, C, I] = ["meshes", "vertices", "tris", "clusters", "instances"].map((k) => pack.words(k));
  const fm = new Float32Array(M.buffer, M.byteOffset, M.length);
  const fi = new Float32Array(I.buffer, I.byteOffset, I.length);
  for (let i = 0; i < I.length; i += 20) {
    const o = I[i + 12] * 44;
    const name = pack.head.meshes[I[i + 12]].name;
    const [lx, ly, lz, step] = [fm[o], fm[o + 1], fm[o + 2], fm[o + 3]];
    const m = fi.subarray(i, i + 12);
    const range = [I[i + 15] & 65535, I[i + 15] >>> 16];
    for (let c = M[o + 20]; c < M[o + 20] + M[o + 21]; c++) {
      const [v0, t0, n] = [C[c * 8 + 5], C[c * 8 + 6], C[c * 8 + 7]];
      for (let t = 0; t < ((n >>> 8) & 255); t++)
        for (let k = 0; k < 3; k++) {
          const v = (v0 + ((T[t0 + t] >>> (k * 8)) & 255)) * 6;
          const [x, y, z] = [lx + (V[v] & 65535) * step, ly + (V[v] >>> 16) * step, lz + (V[v + 1] & 65535) * step];
          each(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11], name, I[i + 13], range);
        }
    }
  }
}

/** Highest rock over a grid, metres. Texel centres at (i + 0.5) * step. */
export function raster({ low, step, w, h, bottom = -300 }, stage, files, want = () => true) {
  const out = new Float32Array(w * h).fill(bottom);
  for (const f of files) {
    const p = [];
    walkPack(path.join(stage, f), (x, y, z, name, flags, range) => {
      p.push((x - low[0]) / step - 0.5, y, (z - low[1]) / step - 0.5);
      if (p.length < 9) return;
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = p;
      p.length = 0;
      if (!want(name, flags, range)) return;
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))];
      const [z0, z1] = [Math.max(0, Math.ceil(Math.min(az, bz, cz))), Math.min(h - 1, Math.floor(Math.max(az, bz, cz)))];
      if (Math.abs(area) > 1e-9)
        for (let j = z0; j <= z1; j++)
          for (let i = x0; i <= x1; i++) {
            const u = ((bx - i) * (cz - j) - (bz - j) * (cx - i)) / area;
            const v = ((cx - i) * (az - j) - (cz - j) * (ax - i)) / area;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y0 = u * ay + v * by + (1 - u - v) * cy;
            if (y0 > out[j * w + i]) out[j * w + i] = y0;
          }
    });
  }
  return out;
}

export async function check({ stage, camera, say }) {
  const files = fs.readdirSync(stage).filter((f) => /^rock-.*\.spk$/.test(f));
  // Nearest rock to each frame.
  const cell = 24;
  const grid = new Map();
  const frames = [];
  for (let f = 217; f <= 1729; f++) frames.push(camera[f - 1].p);
  frames.forEach((p, i) => {
    const k = p.map((v) => Math.floor(v / cell));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const key = `${k[0] + a},${k[1] + b},${k[2] + c}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    }
  });
  const near = frames.map(() => [Infinity, ""]);
  const last = { key: "", list: null };
  for (const f of files)
    walkPack(path.join(stage, f), (x, y, z, name, flags, range) => {
      if (flags & INSTANCE.shadowOnly) return;
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
      if (key !== last.key) {
        last.key = key;
        last.list = grid.get(key);
      }
      if (!last.list) return;
      for (const i of last.list) {
        if (i + 217 < range[0] || i + 217 > range[1]) continue;
        const p = frames[i];
        const d = Math.hypot(p[0] - x, p[1] - y, p[2] - z);
        if (d < near[i][0]) near[i] = [d, `${f.replace(".spk", "")}:${name}`];
      }
    });
  const worst = new Map();
  near.forEach(([d, who], i) => {
    if (d < 9 && d < (worst.get(who)?.[0] ?? Infinity)) worst.set(who, [d, i + 217]);
  });
  say("rock nearer than 9 m to the flight:", worst.size ? [...worst].sort((a, b) => a[1][0] - b[1][0]).slice(0, 14).map(([w, [d, f]]) => `${w} ${d.toFixed(1)} m at ${f}`).join("; ") : "none");

  // The forge at its hold: rays to the sun over everything that throws a shadow then.
  const box = { low: [-420, -720], step: 1.5, w: 420, h: 420 };
  const H = raster(box, stage, files, (_, flags, range) => flags & INSTANCE.castShadow && range[0] <= 352 && range[1] >= 352);
  const top = (x, z) => H[Math.min(box.h - 1, Math.max(0, Math.floor((z - box.low[1]) / box.step))) * box.w + Math.min(box.w - 1, Math.max(0, Math.floor((x - box.low[0]) / box.step)))];
  const [turn, up] = L.SUN_KEYS.find((k) => k[0] === 352).slice(1);
  const way = [Math.sin(rad(turn)), Math.tan(rad(up)), -Math.cos(rad(turn))];
  /** Lowest height over (x, z) that sees the sun. */
  const shadowTop = (x, z) => {
    let best = -Infinity;
    for (let d = 12; d < 620; d += 1.2) best = Math.max(best, top(x + way[0] * d, z + way[2] * d) - way[1] * d);
    return best;
  };
  const s = L.stopOf("forge");
  const rows = [];
  for (const y of [-40, -25, -9, 10, 24]) rows.push(`y ${y}: ` + [-40, -20, 0, 20, 40].map((x) => shadowTop(...[0, 2].map((k) => L.stopPoint(s, x, y)[k])).toFixed(0)).join(" "));
  say(`forge at 352: the shadow's top over the court (walking height ${s.at[1]}, hall ridge 116):`, rows.join(" | "));
}
