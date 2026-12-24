// What a plant can stand on, read out of the packs the others made: a fine map of the topmost walkable surface of
// one stretch of ground, what it is made of, and whether something stands on it.
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { INSTANCE, readPack } from "../pack-lib.mjs";

const { MATERIALS } = await import(pathToFileURL(path.resolve("src/stage/scene/materials.ts")).href);
const NAME = MATERIALS.map((m) => m.name);
/** What counts as ground; everything else (timber, metal, tiles, water) is something standing on it. */
const FLOOR = new Set(["cliff", "boulder", "ashlar", "paving", "step", "carved", "soil", "turf", "gravel", "marble", "basalt"].map((n) => NAME.indexOf(n)));

/** Calls each(ax, ay, az, bx, ... cz, material, open, first, last) for every triangle at full detail of the packs in `dir`; open: 0 deep in a crack, 1 free; first and last: the frames it is there. */
export function eachTriangle(dir, names, box, each) {
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".spk") && !n.startsWith("plants") && (!names || names.test(n)))) {
    const pack = readPack(path.join(dir, f));
    const [V, T, C, M, I] = ["vertices", "tris", "clusters", "meshes", "instances"].map((k) => pack.words(k));
    const CF = new Float32Array(C.buffer);
    const MF = new Float32Array(M.buffer);
    const IF = new Float32Array(I.buffer);
    const p = new Float32Array(64 * 3);
    for (let i = 0; i < I.length; i += 20) {
      if (I[i + 13] & (INSTANCE.hidden | INSTANCE.shadowOnly)) continue;
      const m = IF.subarray(i, i + 12);
      const s = IF[i + 17];
      const mesh = I[i + 12] * 44;
      const [from, to] = [I[i + 15] & 65535, I[i + 15] >>> 16];
      const far = (x, y, z, r) => x + r < box[0] || x - r > box[3] || y + r < box[1] || y - r > box[4] || z + r < box[2] || z - r > box[5];
      const at = (x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
      if (far(...at(MF[mesh + 4], MF[mesh + 5], MF[mesh + 6]), MF[mesh + 7] * s)) continue;
      const [ox, oy, oz, step] = MF.subarray(mesh, mesh + 4);
      const first = M[mesh + 20];
      for (let c = first * 8; c < (first + M[mesh + 21]) * 8; c += 8) {
        if (far(...at(CF[c], CF[c + 1], CF[c + 2]), CF[c + 3] * s)) continue;
        const v0 = C[c + 5];
        const nv = C[c + 7] & 255;
        const nt = (C[c + 7] >> 8) & 255;
        for (let v = 0; v < nv; v++) {
          const w = (v0 + v) * 6;
          p.set(at(ox + step * (V[w] & 65535), oy + step * (V[w] >>> 16), oz + step * (V[w + 1] & 65535)), v * 3);
        }
        for (let t = C[c + 6]; t < C[c + 6] + nt; t++) {
          const [a, b, d] = [(T[t] & 255) * 3, ((T[t] >> 8) & 255) * 3, ((T[t] >> 16) & 255) * 3];
          each(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[d], p[d + 1], p[d + 2], V[(v0 + (T[t] & 255)) * 6 + 2] >>> 24, (V[(v0 + (T[t] & 255)) * 6 + 1] >>> 16) / 255, from, to);
        }
      }
    }
  }
}

export class Ground {
  /** box: [x0, y0, z0, x1, y1, z1]: what lies above y1 is roofs and does not count. */
  constructor(dir, box, step = 0.2, names) {
    this.box = box;
    this.step = step;
    this.w = Math.ceil((box[3] - box[0]) / step);
    this.h = Math.ceil((box[5] - box[2]) / step);
    const n = this.w * this.h;
    this.y = new Float32Array(n).fill(-1e9);
    this.up = new Float32Array(n);
    this.mat = new Uint8Array(n).fill(255);
    const tris = [];
    eachTriangle(dir, names, box, (...t) => tris.push(t));
    for (const t of tris) if (FLOOR.has(t[9])) this.#paint(t, (i, y, ny) => {
      if (ny > 0.25 && y > this.y[i] && y < box[4]) {
        this.y[i] = y;
        this.up[i] = ny;
        this.mat[i] = t[9];
      }
    });
    // Anything a hand's breadth to a man's height over the ground is in the way.
    this.busy = new Uint8Array(n);
    for (const t of tris) if (!FLOOR.has(t[9])) this.#paint(t, (i, y) => {
      if (y > this.y[i] + 0.04 && y < this.y[i] + 2.4) this.busy[i] = 1;
    }, true);
    // And whatever is higher is a roof: nothing wild grows under it.
    this.roof = new Uint8Array(n);
    for (const t of tris) if (!FLOOR.has(t[9])) this.#paint(t, (i, y) => {
      if (y > this.y[i] + 2.4) this.roof[i] = 1;
    });
    // Distance to what stands there and to steps in the ground, for growth that gathers at walls and rocks.
    this.wall = new Float32Array(n).fill(99);
    for (let j = 1; j < this.h - 1; j++) for (let i = 1; i < this.w - 1; i++) {
      const k = j * this.w + i;
      const rise = Math.max(this.y[k - 1], this.y[k + 1], this.y[k - this.w], this.y[k + this.w]) - this.y[k];
      if (this.busy[k] || rise > 0.22) this.wall[k] = 0;
    }
    for (const [from, to, d] of [[0, n, 1], [n - 1, -1, -1]]) for (let k = from; k !== to; k += d) for (const [o, c] of [[-d, 1], [-d * this.w, 1], [-d * (this.w + 1), 1.414], [-d * (this.w - 1), 1.414]]) {
      const q = k + o;
      if (q >= 0 && q < n) this.wall[k] = Math.min(this.wall[k], this.wall[q] + c * step);
    }
  }
  #paint(t, put, thick = false) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
    const { box, step, w, h } = this;
    const pad = thick ? step * 0.5 : 0;
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - pad - box[0]) / step));
    const x1 = Math.min(w - 1, Math.floor((Math.max(ax, bx, cx) + pad - box[0]) / step));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - pad - box[2]) / step));
    const z1 = Math.min(h - 1, Math.floor((Math.max(az, bz, cz) + pad - box[2]) / step));
    if (x1 < x0 || z1 < z0) return;
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1;
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-9) {
      if (thick) for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) put(j * w + i, (ay + by + cy) / 3, 0);
      return;
    }
    const e = thick ? -0.35 : -1e-6;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const [x, z] = [box[0] + (i + 0.5) * step, box[2] + (j + 0.5) * step];
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (u < e || v < e || u + v > 1 - e) continue;
      put(j * w + i, ay + u * (by - ay) + v * (cy - ay), ny / l);
    }
  }
  at(x, z) {
    const i = Math.floor((x - this.box[0]) / this.step);
    const j = Math.floor((z - this.box[2]) / this.step);
    if (i < 1 || j < 1 || i >= this.w - 1 || j >= this.h - 1) return null;
    const k = j * this.w + i;
    if (this.mat[k] === 255) return null;
    const s = this.step * 2;
    const n = [this.y[k - 1] - this.y[k + 1], s, this.y[k - this.w] - this.y[k + this.w]];
    const l = Math.hypot(...n);
    return { y: this.y[k], up: this.up[k], kind: NAME[this.mat[k]], busy: this.busy[k] > 0, roof: this.roof[k] > 0, wall: this.wall[k], n: l < 3 ? n.map((v) => v / l) : [0, 1, 0] };
  }
}

/** The rock person's coarse map of the whole land: metres at any x and z. */
export function landHeight(dir) {
  const raw = fs.readFileSync(path.join(dir, "height.bin"));
  const b = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
  const d = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  // HEIGHTS in src/stage/passes/air/standin.ts; the second half is the rock of the later flight.
  return (x, z) => {
    const i = Math.min(999, Math.max(0, Math.floor((x + 980) / 2)));
    const j = Math.min(999, Math.max(0, Math.floor((z + 1750) / 2)));
    return d[1e6 + j * 1000 + i] * 0.02 - 300;
  };
}
