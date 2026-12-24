// The ground of the green country as a mesh: large triangles where it is even or far away, small ones where a gully or a
// cliff wants them, and larger ones still where one has to turn the view to see it. What no one ever sees is there all the
// same if it stands over the cloud, in a few rough triangles: so the land has no edge and no hole from anywhere.
import { buildMesh } from "../pack-lib.mjs";
import { cover, ramp } from "./cover.mjs";
import { GRID, wave, waves } from "./land.mjs";
import { cloudTop, SIGHT } from "./sight.mjs";

const { n: N, cell: C, x0: X0, z0: Z0 } = GRID;
const TILE = 256;

/** Right-angled triangles split where the ground would be off by more than `slack(k)` metres (as in Mapbox's Martini). */
function triangles(map, slack) {
  const T = N - 1;
  const errors = new Float32Array(N * N);
  const count = T * T * 2 - 2;
  const parents = count - T * T;
  const box = (i) => {
    let id = i + 2;
    let [ax, ay, bx, by, cx, cy] = [0, 0, 0, 0, 0, 0];
    if (id & 1) bx = by = cx = T;
    else ax = ay = cy = T;
    while ((id >>= 1) > 1) {
      const [mx, my] = [(ax + bx) >> 1, (ay + by) >> 1];
      if (id & 1) [bx, by, ax, ay] = [ax, ay, cx, cy];
      else [ax, ay, bx, by] = [bx, by, cx, cy];
      [cx, cy] = [mx, my];
    }
    return [ax, ay, bx, by];
  };
  for (let i = count - 1; i >= 0; i--) {
    const [ax, ay, bx, by] = box(i);
    const [mx, my] = [(ax + bx) >> 1, (ay + by) >> 1];
    const [cx, cy] = [mx + my - ay, my + ax - mx];
    const m = my * N + mx;
    const e = Math.abs((map[ay * N + ax] + map[by * N + bx]) / 2 - map[m]) / slack(m);
    errors[m] = Math.max(errors[m], e);
    if (i < parents) errors[m] = Math.max(errors[m], errors[((ay + cy) >> 1) * N + ((ax + cx) >> 1)], errors[((by + cy) >> 1) * N + ((bx + cx) >> 1)]);
  }
  const out = [];
  const go = (ax, ay, bx, by, cx, cy) => {
    const [mx, my] = [(ax + bx) >> 1, (ay + by) >> 1];
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && errors[my * N + mx] > 1) {
      go(cx, cy, ax, ay, mx, my);
      go(bx, by, cx, cy, mx, my);
    } else out.push(ay * N + ax, by * N + bx, cy * N + cx);
  };
  go(0, 0, T, T, T, 0);
  go(T, T, 0, 0, 0, T);
  return out;
}

/** One layer's meshes, one for each square of 256 metres. `under`: a map that hides this one where it lies higher. */
export function skin({ name, map, feet, from }, sight, { rock, wood, under }) {
  const cell = (k) => Math.min(SIGHT.n - 1, ((k / N) | 0) >> 1) * SIGHT.n + Math.min(SIGHT.n - 1, (k % N) >> 1);
  const near = (k) => (sight.first[cell(k)] ? sight.near[cell(k)] : 0);
  // The cloud lies lowest while the flight is low, and climbs with it.
  const dry = (k) => {
    const [x, z] = [X0 + (k % N) * C, Z0 + ((k / N) | 0) * C];
    return map[k] > Math.min(cloudTop(x, z, 1500), cloudTop(x, z, Math.max(27, from))) - 16;
  };
  // Some nine pixels' worth, for trees stand on it. Not at the crests: theirs would hang in the air before the sky.
  const { bare, crest, open } = cover(map);
  const slack = (k) => {
    const d = near(k);
    if (!d) return dry(k) ? 9 : 400;
    const sharp = Math.min(1, Math.max(0.3, 1 - 0.14 * crest(X0 + (k % N) * C, Z0 + ((k / N) | 0) * C)));
    const plain = sight.aside[cell(k)] ? 2 : 1;
    return Math.min(7 * plain, Math.max(feet ? 1.8 : 1.0, d * 0.0041) * plain) * sharp;
  };
  const all = triangles(map, slack);
  const tiles = new Map();
  for (let t = 0; t < all.length; t += 3) {
    const v = [all[t], all[t + 1], all[t + 2]];
    const [mi, mj] = [0, 1].map((k) => v.reduce((s, q) => s + (k ? (q / N) | 0 : q % N), 0) / 3);
    const wide = Math.max(...v.map((q) => Math.hypot((q % N) - mi, ((q / N) | 0) - mj)));
    let seen = false;
    // Large triangles are asked in several places.
    const step = Math.max(1, Math.floor(wide / 3));
    for (let a = -1; a <= 1 && !seen; a++) for (let b = -1; b <= 1 && !seen; b++) {
      const k = Math.min(N - 1, Math.max(0, Math.round(mj + a * step))) * N + Math.min(N - 1, Math.max(0, Math.round(mi + b * step)));
      seen = near(k) > 0 || dry(k);
    }
    if (!seen || v.every((q) => map[q] < 3) || (under && v.every((q) => map[q] < under[q] - 3))) continue;
    const key = `${Math.floor((mi * C) / TILE)}-${Math.floor((mj * C) / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(...v);
  }
  const out = [];
  for (const [key, list] of tiles) {
    const place = new Map();
    const P = [];
    const Q = [];
    const K = [];
    const T = [];
    const M = [];
    const I = [];
    const vertex = (k, stone) => {
      const id = k * 2 + stone;
      if (place.has(id)) return place.get(id);
      const [i, j] = [k % N, (k / N) | 0];
      const at = (a, b) => map[Math.min(N - 1, Math.max(0, j + b)) * N + Math.min(N - 1, Math.max(0, i + a))];
      const g = [at(-1, 0) - at(1, 0), 2 * C, at(0, -1) - at(0, 1)];
      const l = Math.hypot(...g);
      const [x, z] = [X0 + i * C, Z0 + j * C];
      const b = bare(x, z);
      // Bare rock near the flight is broken, not smooth like the ground it stands in.
      const rough = feet && stone ? b : 0;
      const [j0, j1, j2] = [0, 1, 2].map((q) => rough * wave(x / 9 + q * 37.1, z / 9 + map[k] / 11, 71 + q));
      P.push(x + j0 * 1.7, map[k] + j1 * 1.4, z + j2 * 1.7);
      const n = [g[0] / l + 0.5 * j2, g[1] / l + 0.35 * j0, g[2] / l + 0.5 * j1];
      const nl = Math.hypot(...n);
      Q.push(...n.map((v) => v / nl));
      // Under the trees it is dark; the meadows are lighter, some of them yellow; bare rock stands in the open. From afar, where
      // a stand is fewer and plainer trees, the ground between them takes the colour of the wood. At the flight's feet one
      // looks straight down between the crowns: moss and fern there, and not a black hole.
      const away = feet ? 0.45 : ramp(300, 900, near(k) || 900);
      const m = feet ? 0 : open(x, z) * (1 - b);
      const tone = 1 + 0.18 * wave(x / 60, z / 60, 31);
      const dry = 0.5 + 0.5 * waves(x / 130, z / 130, 32);
      K.push(Math.round(255 * Math.max(feet ? 0.42 : 0.2 + 0.2 * away, 0.80 * m, 0.84 * b)), Math.round(255 * 0.3 * b), Math.round(255 * (1 - 0.85 * b)), 0);
      T.push(...(stone ? [1.04, 1, 0.94] : [0.30 + 0.30 * away + 0.46 * m * dry, 0.56 + 0.66 * away + (0.50 - 0.56 * away) * m, 0.22 + 0.20 * away]).map((c) => Math.round(128 * Math.min(1.99, c * tone))), 128);
      M.push(stone ? rock : wood);
      place.set(id, P.length / 3 - 1);
      return P.length / 3 - 1;
    };
    for (let t = 0; t < list.length; t += 3) {
      const v = list.slice(t, t + 3);
      const b = v.reduce((s, q) => s + bare(X0 + (q % N) * C, Z0 + ((q / N) | 0) * C), 0) / 3;
      const s = b > 0.12 ? 1 : 0;
      // The map's rows run to +z: turned so that the faces look up.
      I.push(vertex(v[0], s), vertex(v[2], s), vertex(v[1], s));
    }
    const mesh = { name: `${name}-${key}`, positions: Float32Array.from(P), normals: Float32Array.from(Q), masks: Uint8Array.from(K), tint: Uint8Array.from(T), materials: Uint8Array.from(M), indices: Uint32Array.from(I) };
    // Up or down? The first triangle tells.
    const [a, b, c] = I.slice(0, 3).map((q) => q * 3);
    if ((P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]) < 0) for (let t = 0; t < mesh.indices.length; t += 3) [mesh.indices[t + 1], mesh.indices[t + 2]] = [mesh.indices[t + 2], mesh.indices[t + 1]];
    // The second level is for phones; its rim is that of the first, so nothing gapes between two squares.
    out.push(buildMesh(mesh, { levels: feet ? 1 : 2, ratio: 0.35, lockBorder: true, weightNormal: 0.05, targetError: 0.05, step: 1 / 64 }));
  }
  return out;
}
