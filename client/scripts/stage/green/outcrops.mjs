// Cliffs that break through the woods: the family's own ridges, fins and stumps (rock/range.mjs), sunk into the steep
// flanks so far that only their heads and faces show. Their shapes come out of the finished pack, a little thinned.
import { MeshoptSimplifier } from "meshoptimizer";
import { buildMesh, readPack } from "../pack-lib.mjs";
import { chance } from "../plants/lib.mjs";
import { blocks, crosses, gapOf } from "../plants/stops.mjs";
import { cover } from "./cover.mjs";
import { GRID, heightOf, spurs, together } from "./land.mjs";
import { seenAt } from "./sight.mjs";

/** tall: how much of it stands out, metres at size 1; sink: how far its middle lies behind the slope's face. */
const TAKEN = [
  { id: "kin-ridge", share: 0.28, tall: 58, size: [0.4, 0.78] },
  { id: "kin-fin", share: 0.30, tall: 58, size: [0.45, 0.95] },
  { id: "kin-stump", share: 0.5, tall: 40, size: [0.7, 1.4] },
];

/**
 * Behind the cliff of reflection its slab ends in a flat top twenty metres wide and forty long, which only a visitor sees who
 * turns right round (frames 560 to 700). Broken heads stand on it, set by hand, and pines between them (cling.mjs).
 * rock: [x, z, one of TAKEN, size, height of its head, turn]; green: [x, z, one of CLINGS, size, turn].
 */
export const CROWN = {
  range: [262, 65535],
  rock: [[-136, -482, 2, 0.42, 112, 0.4], [-127, -473, 2, 0.34, 108, 2.1], [-139, -466, 1, 0.17, 111, 1.3], [-130, -459, 2, 0.46, 114, 4.0], [-140, -452, 2, 0.30, 107, 5.2], [-144, -473, 2, 0.36, 109, 3.3], [-143, -459, 1, 0.13, 107, 2.7], [-134, -488, 2, 0.26, 106, 0.9]],
  green: [[-131, -480, "head-a", 0.52, 0.3], [-140, -474, "head-b", 0.46, 2.2], [-133, -468, "head-a", 0.60, 4.1], [-126, -465, "head-c", 0.44, 1.1], [-137, -458, "head-a", 0.48, 5.3], [-126, -454, "head-b", 0.50, 3.0], [-133, -451, "head-c", 0.52, 0.9], [-126, -482, "head-c", 0.46, 3.6], [-141, -484, "head-c", 0.40, 1.9], [-142, -467, "head-c", 0.42, 0.2], [-143, -479, "head-b", 0.42, 5.9], [-140, -447, "head-c", 0.46, 2.4], [-134, -475, "head-c", 0.44, 3.1]],
};

/** The finest level of all pieces of one of the family, as one mesh with its head at 0. */
function whole(pack, id, share) {
  const [M, V, T, C] = ["meshes", "vertices", "tris", "clusters"].map((k) => pack.words(k));
  const F = new Float32Array(M.buffer, M.byteOffset, M.length);
  const P = [];
  const Q = [];
  const K = [];
  const D = [];
  const A = [];
  const I = [];
  pack.head.meshes.forEach((m, i) => {
    if (m.name.replace(/-\d+$/, "") !== id) return;
    const r = i * 44;
    const [ox, oy, oz, step] = F.subarray(r, r + 4);
    for (let c = M[r + 20]; c < M[r + 20] + M[r + 21]; c++) {
      const [v0, t0, n] = [C[c * 8 + 5], C[c * 8 + 6], C[c * 8 + 7]];
      const base = P.length / 3;
      for (let k = 0; k < (n & 255); k++) {
        const w = (v0 + k) * 6;
        P.push(ox + step * (V[w] & 65535), oy + step * (V[w] >>> 16), oz + step * (V[w + 1] & 65535));
        const [u, v] = [((V[w + 2] & 4095) / 4095) * 2 - 1, (((V[w + 2] >>> 12) & 4095) / 4095) * 2 - 1];
        const z = 1 - Math.abs(u) - Math.abs(v);
        const q = z >= 0 ? [u, v, z] : [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1), z];
        const l = Math.hypot(...q);
        Q.push(...q.map((x) => x / l));
        A.push(V[w + 2] >>> 24);
        K.push((V[w + 1] >>> 16) & 255, (V[w + 4] >>> 8) & 255, (V[w + 4] >>> 16) & 255, V[w + 4] >>> 24);
        D.push(V[w + 5] & 255, (V[w + 5] >>> 8) & 255, (V[w + 5] >>> 16) & 255, V[w + 5] >>> 24);
      }
      for (let t = t0; t < t0 + ((n >> 8) & 255); t++) I.push(base + (T[t] & 255), base + ((T[t] >> 8) & 255), base + ((T[t] >> 16) & 255));
    }
  });
  // The pieces' seams close again, and what lies deep in the hill is left out.
  const place = new Map();
  const to = new Uint32Array(P.length / 3);
  const keep = [];
  for (let v = 0; v < to.length; v++) {
    const key = `${Math.round(P[v * 3] * 40)},${Math.round(P[v * 3 + 1] * 40)},${Math.round(P[v * 3 + 2] * 40)},${A[v]}`;
    if (!place.has(key)) {
      place.set(key, keep.length);
      keep.push(v);
    }
    to[v] = place.get(key);
  }
  const pick = (list, w, Type) => Type.from(keep.flatMap((v) => list.slice(v * w, v * w + w)));
  const positions = pick(P, 3, Float32Array);
  let idx = Uint32Array.from(I, (v) => to[v]);
  const deep = [];
  for (let t = 0; t < idx.length; t += 3) if ([0, 1, 2].some((k) => positions[idx[t + k] * 3 + 1] > -160)) deep.push(idx[t], idx[t + 1], idx[t + 2]);
  idx = MeshoptSimplifier.simplify(Uint32Array.from(deep), positions, 3, Math.floor((deep.length * share) / 3) * 3, 0.02, [])[0];
  return { name: `out-${id}`, positions, normals: pick(Q, 3, Float32Array), materials: pick(A, 1, Uint8Array), masks: pick(K, 4, Uint8Array), tint: pick(D, 4, Uint8Array), indices: idx };
}

/** Returns { meshes, instances, map }: map is the land with them on it. */
export function outcrops({ dir, land, sight, say }) {
  const pack = readPack(`${dir}/rock-range.spk`);
  const raw = TAKEN.map((k) => whole(pack, k.id, k.share));
  const meshes = raw.map((m) => buildMesh(m, { levels: 5, ratio: 0.52, weightNormal: 0.12 }));
  raw.forEach((m, i) => say(`  ${m.name}: ${meshes[i].lods.map((l) => `${l.tris} (${l.error.toFixed(2)})`).join(" / ")} triangles, ${meshes[i].counts.vertices} vertices`));
  const rng = chance(417);
  const instances = [];
  const maps = land.map((l) => l.map.slice());
  const stand = [];
  land.forEach((l, n) => {
    const y = heightOf(l.map);
    const seen = seenAt(sight[n]);
    const { crest } = cover(l.map);
    const near = (x, z) => land.some((o) => together(o, l) && heightOf(o.map)(x, z) > y(x, z));
    const all = l.to < 65535 ? [] : stand;
    const set = (k, x, z, s, top, turn) => {
      // Any nearer and phones would have to keep the finest level of all of its kind for this one.
      if (seen(x, z)?.near < (TAKEN[k].id === "kin-stump" ? 96 : 170) * s) return;
      const [c, q] = [Math.cos(turn) * s, Math.sin(turn) * s];
      const tone = rng.range(0.8, 1.02);
      const m = [c, 0, q, x, 0, s, 0, top, -q, 0, c, z].map((v, i) => (i % 4 === 3 ? Math.round(v * 16) / 16 : v));
      all.push([x, z, s]);
      instances.push({ mesh: k, matrix: m, range: [l.from, l.to], tint: [tone * 1.02, tone, tone * 0.97] });
      drop(raw[k], m, maps[n]);
    };
    // Where a spur of the feet broke off, its bare face stands out of the wood.
    let faces = 0;
    if (l.feet) for (const o of spurs(l.only)) for (const [i, q] of o.broken.entries()) {
      if (o.step[i] < 5) continue;
      let best = [2.5, 0];
      for (let s = q - 14; s < q + 16; s += 2) {
        const f = y(o.x + o.u[0] * s, o.z + o.u[1] * s) - y(o.x + o.u[0] * (s + 9), o.z + o.u[1] * (s + 9));
        if (f > best[0]) best = [f, s];
      }
      if (!best[1]) continue;
      const [x, z] = [o.x + o.u[0] * (best[1] - 1), o.z + o.u[1] * (best[1] - 1)];
      const v = seen(x, z);
      const k = Math.floor(rng() * TAKEN.length);
      const s = rng.range(0.26, 0.44) * (TAKEN[k].id === "kin-stump" ? 1.4 : 1);
      const top = y(x - o.u[0] * 6, z - o.u[1] * 6) + rng.range(1, 9);
      if (!v || near(x, z) || gapOf([x, top, z]) < 42 || blocks([x, top - 6, z], 30 * s, 8) || [0, -14].some((d) => crosses([x, top + d, z], 30 * s))) continue;
      set(k, x, z, s, top, Math.round(((Math.atan2(o.u[0], o.u[1]) + rng.bell(0.3)) / 6.28318) * 48) * (6.28318 / 48));
      faces++;
    }
    if (l.feet) say(`${faces} faces on the feet`);
    for (let tries = 0; tries < 26000; tries++) {
      const [x, z] = [rng.range(-1700, 1650), rng.range(-2750, -250)];
      const v = seen(x, z);
      if (!v || v.near > 1700) continue;
      const h = y(x, z);
      if (n && near(x, z)) continue;
      const E = 22;
      const [gx, gz] = [(y(x + E, z) - y(x - E, z)) / (2 * E), (y(x, z + E) - y(x, z - E)) / (2 * E)];
      const slope = Math.hypot(gx, gz);
      // They stand out where the flank is steep and where a spur ends, not in the gullies.
      if (slope < (l.feet ? 0.85 : 0.68) || crest(x, z) < -1.5) continue;
      const k = Math.floor(rng() * TAKEN.length);
      const kind = TAKEN[k];
      // At the flight's feet they are the broken noses of the spurs: small, and never near a way or the flight.
      const s = rng.range(...kind.size) * (l.feet ? 0.42 : 1);
      if (l.feet && (gapOf([x, h + kind.tall * s, z]) < 42 || [0, 0.5, 1].some((q) => crosses([x, h + kind.tall * s * q, z], 40 * s)) || blocks([x, h, z], 34 * s, kind.tall * s + 6))) continue;
      if (all.some((o) => Math.hypot(o[0] - x, o[1] - z) < (l.feet ? 14 : rng() < 0.4 ? 26 : 62) + 44 * (o[2] + s))) continue;
      // Its long side along the slope, its foot in the hill.
      const turn = Math.round(((Math.atan2(-gx, -gz) + rng.bell(0.25)) / 6.28318) * 48) * (6.28318 / 48);
      const top = h + kind.tall * s * rng.range(0.5, 1);
      set(k, x, z, s, top, turn);
    }
  });
  for (const [x, z, k, s, top, turn] of CROWN.rock) {
    const [c, q] = [Math.cos(turn) * s, Math.sin(turn) * s];
    instances.push({ mesh: k, matrix: [c, 0, q, x, 0, s, 0, top, -q, 0, c, z], range: CROWN.range, tint: [0.98, 0.95, 0.92] });
  }
  say(`${instances.length} cliffs stand out of the woods`);
  return { meshes, instances, maps };
}

/** Puts the top of a placed mesh into a height map. */
export function drop({ positions: P, indices: J }, m, map, { n, cell, x0, z0 } = GRID) {
  const X = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) {
    X[i] = (m[0] * P[i] + m[1] * P[i + 1] + m[2] * P[i + 2] + m[3] - x0) / cell;
    X[i + 1] = m[4] * P[i] + m[5] * P[i + 1] + m[6] * P[i + 2] + m[7];
    X[i + 2] = (m[8] * P[i] + m[9] * P[i + 1] + m[10] * P[i + 2] + m[11] - z0) / cell;
  }
  for (let t = 0; t < J.length; t += 3) {
    const [a, b, c] = [J[t] * 3, J[t + 1] * 3, J[t + 2] * 3];
    const area = (X[b] - X[a]) * (X[c + 2] - X[a + 2]) - (X[b + 2] - X[a + 2]) * (X[c] - X[a]);
    if (Math.abs(area) < 1e-9) continue;
    const [i0, i1] = [Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]))), Math.min(n - 1, Math.floor(Math.max(X[a], X[b], X[c])))];
    const [j0, j1] = [Math.max(0, Math.ceil(Math.min(X[a + 2], X[b + 2], X[c + 2]))), Math.min(n - 1, Math.floor(Math.max(X[a + 2], X[b + 2], X[c + 2])))];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = ((X[b] - i) * (X[c + 2] - j) - (X[b + 2] - j) * (X[c] - i)) / area;
      const v = ((X[c] - i) * (X[a + 2] - j) - (X[c + 2] - j) * (X[a] - i)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = u * X[a + 1] + v * X[b + 1] + (1 - u - v) * X[c + 1];
      if (y > map[j * n + i]) map[j * n + i] = y;
    }
  }
}
