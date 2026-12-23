import type { BakeScene } from "./scene";
import { unpackDirection } from "./scene";
import type { ProbeSums, SpotSums } from "./baker";
import { NEIGHBOURS, POINT_WORDS } from "./trace.wgsl";
import type { ProbeGrid } from "./volume";

/**
 * After the rays: takes the last of the noise out, gives buried spots and probes the light of their
 * neighbours, and puts everything into the units the page multiplies.
 */
export interface SpotLight {
  /** Irradiance rgb per spot. */
  sky: Float32Array;
  sun: Float32Array;
  /** 0 closed in, 1 open. */
  open: Float32Array;
}

const luma = (a: Float32Array, i: number) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;

/** `rounds` of blending along the edges of the mesh, held back by bends, distance and real shadow edges. */
export function settleSpots(scene: BakeScene, sums: SpotSums, rounds = 2): SpotLight {
  const n = sums.length / 8;
  const s = scene.spots;
  const f = new Float32Array(s.buffer, s.byteOffset, s.length);
  let sky = new Float32Array(n * 3);
  let sun = new Float32Array(n * 3);
  let open = new Float32Array(n);
  let trust = new Float32Array(n);
  const normal = new Float32Array(n * 3);
  const d = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const got = sums[i * 8 + 3];
    const all = s[i * POINT_WORDS + 10];
    const k = got > 0 ? 1 / got : 0;
    for (let c = 0; c < 3; c++) {
      sky[i * 3 + c] = sums[i * 8 + c] * k;
      sun[i * 3 + c] = sums[i * 8 + 4 + c] * k;
    }
    open[i] = sums[i * 8 + 7] * k;
    // A spot most of whose patch is buried knows little about the part that shows.
    trust[i] = Math.min(1, (got / all) * 1.4) ** 2;
    if (got < all * 0.04) trust[i] = 0;
    unpackDirection(s[i * POINT_WORDS + 4], d);
    normal.set(d, i * 3);
  }
  const blend = (round: number) => {
    const fill = round < 0;
    const sky2 = sky.slice();
    const sun2 = sun.slice();
    const open2 = open.slice();
    const trust2 = trust.slice();
    let empty = 0;
    for (let i = 0; i < n; i++) {
      if (fill && trust[i] > 0) continue;
      const q = i * POINT_WORDS;
      const lit = i < scene.lit;
      let total = trust[i] * (fill ? 0 : 1);
      const a = [0, 0, 0, 0, 0, 0, open[i] * total];
      for (let c = 0; c < 3; c++) {
        a[c] = sky[i * 3 + c] * total;
        a[c + 3] = sun[i * 3 + c] * total;
      }
      let best = trust[i];
      const l0 = Math.log2(luma(sky, i * 3) + 0.004);
      const m0 = Math.log2(luma(sun, i * 3) + 0.004);
      const first = s[q + 5] * 2;
      const end = first + s[q + 6] * 2;
      const reach = f[q + 8] * 0.45;
      for (let e = first; e < end; e++) {
        const j = scene.pairs[e];
        if (trust[j] <= 0) continue;
        const r = j * POINT_WORDS;
        const dist = Math.hypot(f[q] - f[r], f[q + 1] - f[r + 1], f[q + 2] - f[r + 2]);
        const bend = Math.max(0, normal[i * 3] * normal[j * 3] + normal[i * 3 + 1] * normal[j * 3 + 1] + normal[i * 3 + 2] * normal[j * 3 + 2]);
        let w = 0.5 * trust[j];
        if (fill) w *= (0.05 + bend) / (0.02 + dist);
        else {
          w *= bend ** 8 * Math.exp(-((dist / reach) ** 2));
          w *= Math.exp(-(((open[i] - open[j]) / 0.12) ** 2));
          if (lit) w *= Math.exp(-(((l0 - Math.log2(luma(sky, j * 3) + 0.004)) / 0.45) ** 2)) * Math.exp(-(((m0 - Math.log2(luma(sun, j * 3) + 0.004)) / 0.6) ** 2));
        }
        if (w <= 0) continue;
        total += w;
        for (let c = 0; c < 3; c++) {
          a[c] += sky[j * 3 + c] * w;
          a[c + 3] += sun[j * 3 + c] * w;
        }
        a[6] += open[j] * w;
        best = Math.max(best, trust[j] * 0.9);
      }
      if (total <= 0) {
        empty++;
        continue;
      }
      for (let c = 0; c < 3; c++) {
        sky2[i * 3 + c] = a[c] / total;
        sun2[i * 3 + c] = a[c + 3] / total;
      }
      open2[i] = a[6] / total;
      trust2[i] = fill ? 0.3 : best;
    }
    sky = sky2;
    sun = sun2;
    open = open2;
    trust = trust2;
    return empty;
  };
  // Buried spots first take what their nearest seeing neighbours have, ring by ring.
  for (let k = 0, left = 1; k < 12 && left > 0; k++) left = blend(-1);
  for (let i = 0; i < n; i++) if (trust[i] <= 0) open[i] = 1;
  for (let k = 0; k < rounds; k++) blend(k);
  return { sky, sun, open };
}

export interface ProbeLight {
  level: Float32Array;
  lean: Float32Array;
}
/** Turns the sums into level and lean, fills buried probes from those that see them, and evens out noise. */
export function settleProbes(grids: ProbeGrid[], raw: ProbeSums): { sky: ProbeLight; sun: ProbeLight; buried: number } {
  const count = raw.sums.length / 32;
  // 0..2 sky level, 3..5 sun level, 6..14 sky first moment (rgb by xyz), 15..23 sun first moment.
  let v = new Float32Array(count * 24);
  let ok = new Float32Array(count);
  let buried = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 32;
    const got = raw.sums[o + 3];
    const all = raw.sums[o + 7];
    if (got < all * 0.75 || got === 0) {
      buried++;
      continue;
    }
    ok[i] = 1;
    for (let c = 0; c < 3; c++) {
      v[i * 24 + c] = raw.sums[o + c] / got;
      v[i * 24 + 3 + c] = raw.sums[o + 4 + c] / got;
      for (let k = 0; k < 3; k++) {
        v[i * 24 + 6 + c * 3 + k] = raw.sums[o + 8 + c * 4 + k] / got;
        v[i * 24 + 15 + c * 3 + k] = raw.sums[o + 20 + c * 4 + k] / got;
      }
    }
  }
  const sweep = (fill: boolean, plain = false) => {
    const v2 = v.slice();
    const ok2 = ok.slice();
    let left = 0;
    let first = 0;
    const acc = new Float64Array(24);
    for (const g of grids) {
      const [X, Y, Z] = g.dim;
      for (let z = 0; z < Z; z++)
        for (let y = 0; y < Y; y++)
          for (let x = 0; x < X; x++) {
            const i = first + (z * Y + y) * X + x;
            if (fill === ok[i] > 0) continue;
            let total = fill ? 0 : 1;
            for (let k = 0; k < 24; k++) acc[k] = fill ? 0 : v[i * 24 + k];
            let n = -1;
            for (let c = -1; c <= 1; c++)
              for (let b = -1; b <= 1; b++)
                for (let a = -1; a <= 1; a++) {
                  if (!a && !b && !c) continue;
                  n++;
                  const [p, q, r] = [x + a, y + b, z + c];
                  if (p < 0 || q < 0 || r < 0 || p >= X || q >= Y || r >= Z) continue;
                  const j = first + (r * Y + q) * X + p;
                  if (ok[j] <= 0) continue;
                  const d2 = a * a + b * b + c * c;
                  // Seen from j, this probe lies the other way: 25 - n in the same order.
                  const sees = raw.sight[j * NEIGHBOURS + 25 - n];
                  let w = plain ? 1 / d2 : fill ? (0.02 + sees * sees) / d2 : sees > 0.999 ? 0.06 / d2 : 0;
                  if (!fill && w > 0) {
                    const l = Math.log2((v[i * 24 + 1] + 0.01) / (v[j * 24 + 1] + 0.01));
                    w *= Math.exp(-((l / 0.4) ** 2));
                  }
                  if (w <= 0) continue;
                  total += w;
                  for (let k = 0; k < 24; k++) acc[k] += v[j * 24 + k] * w;
                }
            if (total <= 0) {
              left++;
              continue;
            }
            for (let k = 0; k < 24; k++) v2[i * 24 + k] = acc[k] / total;
            ok2[i] = 1;
          }
      first += X * Y * Z;
    }
    v = v2;
    ok = ok2;
    return left;
  };
  sweep(false);
  // The first ring by sight, the ones behind it by plain averages: only the first is ever blended with open air.
  for (let k = 0, left = sweep(true); left > 0 && k < 200; k++) left = sweep(true, true);
  const out = [0, 1].map(() => ({ level: new Float32Array(count * 3), lean: new Float32Array(count * 9) }));
  for (let i = 0; i < count; i++)
    for (let h = 0; h < 2; h++)
      for (let c = 0; c < 3; c++) {
        const level = v[i * 24 + h * 3 + c];
        out[h].level[i * 3 + c] = level;
        for (let k = 0; k < 3; k++) out[h].lean[i * 9 + c * 3 + k] = level > 1e-6 ? v[i * 24 + 6 + h * 9 + c * 3 + k] / level : 0;
      }
  return { sky: out[0], sun: out[1], buried };
}

/** How much light the page lets into a spot that is `ao` open, bounces inside the nook included (wgsl/light.ts). */
export const nookLight = (ao: number, albedo: number) => Math.max(ao, ((ao * (2.0404 * albedo - 0.3324) - (4.7951 * albedo - 0.6417)) * ao + (2.7552 * albedo + 0.6903)) * ao);
