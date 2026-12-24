// Boulders and scree: a dozen loose stones made like the mountains, set down where stones come to rest.
import fs from "node:fs";
import path from "node:path";
import { INSTANCE, readPack } from "../pack-lib.mjs";
import { body, dice, inTheWay } from "./bodies.mjs";

/** Each stands alone far off the scene while it is made. Radius 1 m, so its placing gives its size. */
export const boulders = () =>
  Array.from({ length: 10 }, (_, i) => body(`boulder-${i}`, [6000 + i * 12, 2000, 6000], [], { kind: 3, group: "loose", cell: 0.05, low: 1998, seed: 9001 + i * 17, material: "boulder", scale: 0.16, fine: 0 }));

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((x) => x / l);
};

/** Ground that other people's work already covers, in squares of 1 m. */
function taken(dir) {
  const map = new Set();
  for (const f of ["terrace-site.spk", "terrace-mirror.spk"].map((x) => path.join(dir, x)).filter(fs.existsSync)) {
    const p = readPack(f);
    const v = p.words("vertices");
    const m = p.words("meshes");
    const mf = new Float32Array(m.buffer, m.byteOffset, m.length);
    const c = p.words("clusters");
    const n = p.words("instances");
    const nf = new Float32Array(n.buffer, n.byteOffset, n.length);
    for (let i = 0; i < n.length; i += 20) {
      const o = n[i + 12] * 44;
      const step = mf[o + 3];
      for (let k = m[o + 20]; k < m[o + 20] + m[o + 21]; k++) {
        for (let j = 0; j < (c[k * 8 + 7] & 255); j++) {
          const at = (c[k * 8 + 5] + j) * 6;
          const q = [mf[o] + step * (v[at] & 65535), mf[o + 1] + step * (v[at] >>> 16), mf[o + 2] + step * (v[at + 1] & 65535)];
          const x = nf[i] * q[0] + nf[i + 1] * q[1] + nf[i + 2] * q[2] + nf[i + 3];
          const z = nf[i + 8] * q[0] + nf[i + 9] * q[1] + nf[i + 10] * q[2] + nf[i + 11];
          map.add(`${Math.floor(x)},${Math.floor(z)}`);
        }
      }
    }
  }
  return (x, z, r) => {
    for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(z - r); b <= z + r; b++) if (map.has(`${a},${b}`)) return true;
    return false;
  };
}

/**
 * Stones for the soil and the ledges. Big ones lie half sunk with smaller ones round them, thickest under walls;
 * on ledges only what a frost has just split off.
 */
export function scatter({ list, heap, parts, stage }) {
  const { P, I, seen } = heap;
  const roll = dice(271828);
  const busy = taken(stage);
  const ground = [];
  const ledges = [];
  const walls = new Map();
  const cell = (x, z) => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  for (const p of parts) {
    if (p.act.group !== "near") continue;
    for (let k = 0; k < p.mesh.I.length; k += 3) {
      const t = (p.i0 + k) / 3;
      if (!seen[t]) continue;
      const v = [0, 1, 2].map((j) => I[p.i0 + k + j] * 3);
      const [a, b, c] = v.map((o) => [P[o], P[o + 1], P[o + 2]]);
      const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
      const area = Math.hypot(...n) / 2;
      const up = n[1] / (area * 2 || 1);
      if (p.body.ground) {
        if (up > 0.75) ground.push({ a, b, c, area, n: unit(n) });
      } else {
        if (up > 0.8 && area > 0.15 && a[1] > -20) ledges.push({ a, b, c, area, n: unit(n) });
        if (Math.abs(up) < 0.5) {
          const key = cell(a[0], a[2]);
          walls.set(key, Math.max(walls.get(key) ?? -1e9, a[1]));
        }
      }
    }
  }
  const pick = (from) => {
    const total = from.total ?? (from.total = from.reduce((s, t) => s + t.area, 0));
    let r = roll() * total;
    for (const t of from) if ((r -= t.area) <= 0) {
      let [u, v] = [roll(), roll()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      return { p: [0, 1, 2].map((k) => t.a[k] + (t.b[k] - t.a[k]) * u + (t.c[k] - t.a[k]) * v), n: t.n };
    }
    return null;
  };
  const first = list.findIndex((b) => b.id === "boulder-0");
  const out = [];
  const put = (p, n, size, sink) => {
    if (inTheWay(...p, size + 0.4) || busy(p[0], p[2], size + 0.3)) return false;
    // Leaning with the slope and a little on its own.
    const y = unit([n[0] + (roll() - 0.5) * 0.5, n[1] + 0.35, n[2] + (roll() - 0.5) * 0.5]);
    const turn = roll() * 6.2832;
    const x = unit(cross(y, [Math.cos(turn), 0.01, Math.sin(turn)]));
    const z = cross(x, y);
    const s = [0, 1, 2].map(() => size * (0.82 + 0.4 * roll()));
    const m = [0, 1, 2].flatMap((k) => [x[k] * s[0], y[k] * s[1], z[k] * s[2], p[k] - y[k] * size * sink + (k === 1 ? size * 0.35 : 0)]);
    const tone = 0.86 + 0.3 * roll();
    out.push({ boulder: first + Math.floor(roll() * 10), matrix: m, flags: INSTANCE.castShadow, tint: [tone * 1.03, tone, tone * 0.96] });
    return true;
  };
  /** How close a wall is, 0 or 1 or something between. */
  const byWall = ([x, y, z]) => {
    let best = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((walls.get(cell(x + i * 3, z + j * 3)) ?? -1e9) > y + 0.8) best = Math.max(best, i || j ? 0.6 : 1);
    return best;
  };
  for (let tries = 0, made = 0; tries < 900 && made < 46; tries++) {
    const g = pick(ground);
    if (!g || roll() > 0.12 + byWall(g.p)) continue;
    const size = 0.35 + 1.25 * roll() ** 2.2;
    if (!put(g.p, g.n, size, 0.45)) continue;
    made++;
    for (let k = Math.floor(3 + roll() * 7); k > 0; k--) {
      const a = roll() * 6.2832;
      const d = size * (1.1 + 2.6 * roll() ** 1.5);
      const at = [g.p[0] + Math.cos(a) * d, g.p[1], g.p[2] + Math.sin(a) * d];
      // Down onto the soil there: the nearest triangle's plane is close enough for a small stone.
      const t = ground.reduce((b, q) => {
        const e = Math.hypot((q.a[0] + q.b[0] + q.c[0]) / 3 - at[0], (q.a[2] + q.b[2] + q.c[2]) / 3 - at[2]);
        return e < b.e ? { e, q } : b;
      }, { e: 1e9 }).q;
      if (!t) continue;
      at[1] = t.a[1] - (t.n[0] * (at[0] - t.a[0]) + t.n[2] * (at[2] - t.a[2])) / t.n[1];
      if (Math.abs(at[1] - g.p[1]) < size * 2) put(at, t.n, size * (0.12 + 0.4 * roll() ** 1.6), 0.35);
    }
  }
  for (let made = 0, tries = 0; tries < 6000 && made < 900; tries++) {
    const g = pick(ledges);
    if (g && roll() < 0.25 + 0.75 * byWall(g.p) && put(g.p, g.n, 0.16 + 1.5 * roll() ** 3.2, 0.3)) made++;
  }
  return out;
}
