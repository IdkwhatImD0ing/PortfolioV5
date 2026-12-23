// What the flight sees of the floating islands: whether clear air is under them, how much of them is in the picture. For
// src/stage/scene/isles.sight.test.ts and for placing them. Reads the packs, so it asks what is really there.
import fs from "node:fs";
import path from "node:path";
import { fovForAspect, sampleCamera } from "../../../src/lib/sect/camera-path.ts";
import { composeLook } from "../../../src/lib/sect/free-look.ts";
import { framingAt, framingFrame, framingSide, framingTable } from "../../../src/lib/sect/framing.ts";
import { HEIGHTS } from "../../../src/stage/passes/air/standin.ts";
import { ICE_FIRE, showsFrom } from "../../../src/stage/scene/layout.ts";
import { readPack, readPlain } from "../pack-lib.mjs";

const turned = ([x, y, z, w], v) => {
  const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
};
/** flight-rig.ts: an upright screen shows its picture shifted up by this share of its height. */
export const PORTRAIT_SHIFT = 0.2;
/**
 * Where the page's camera stands at a path frame on a screen of `w` x `h`, a stop's own framing included. `tall`: tangent of
 * half the picture's height, `wide`: width over height, `up`: how far the picture is shifted up.
 */
export function eyeAt(camera, f, w = 16, h = 9) {
  const table = framingTable(w, h);
  const s = sampleCamera(camera.frames, framingFrame(camera.holds, f, table));
  const side = framingSide(camera.holds, f, table);
  const right = turned(s.q, [1, 0, 0]);
  const q = composeLook(s.q, framingAt(camera.holds, f, table));
  const tall = Math.tan((fovForAspect(s.fovY, camera.refAspect, w / h) * Math.PI) / 360);
  return { p: s.p.map((v, k) => v + right[k] * side), q, back: [-q[0], -q[1], -q[2], q[3]], tall, wide: w / h, up: h > w * 1.15 ? PORTRAIT_SHIFT : 0 };
}
/** A place in the eye's picture: shares from the left and from the top, and how far off. Null behind the eye. */
export function inPicture(eye, p) {
  const v = turned(eye.back, p.map((c, k) => c - eye.p[k]));
  if (v[2] > -0.1) return null;
  return [0.5 + (0.5 * v[0]) / -v[2] / eye.tall / eye.wide, 0.5 - (0.5 * v[1]) / -v[2] / eye.tall - eye.up, Math.hypot(...v)];
}

/** Points and faces of every placed mesh of a pack in the world, at a level of detail that will do. `want(name)`, `most` triangles. */
export function* placed(file, want, most) {
  const pack = readPack(file);
  const [V, T, C, M, I] = ["vertices", "tris", "clusters", "meshes", "instances"].map((k) => pack.words(k));
  const [Mf, If] = [M, I].map((x) => new Float32Array(x.buffer, x.byteOffset, x.length));
  const shapes = new Map();
  const shape = (k) => {
    if (shapes.has(k)) return shapes.get(k);
    const m = k * 44;
    const size = (l) => Array.from({ length: M[m + 21 + l * 4] }, (_, c) => (C[(M[m + 20 + l * 4] + c) * 8 + 7] >>> 8) & 255).reduce((a, b) => a + b, 0);
    let l = 0;
    while (l + 1 < M[m + 12] && size(l) > most) l++;
    const P = [];
    const faces = [];
    for (let c = M[m + 20 + l * 4]; c < M[m + 20 + l * 4] + M[m + 21 + l * 4]; c++) {
      const [v0, t0, n] = [C[c * 8 + 5], C[c * 8 + 6], C[c * 8 + 7]];
      const base = P.length / 3;
      for (let v = v0; v < v0 + (n & 255); v++) P.push(...[V[v * 6] & 0xffff, V[v * 6] >>> 16, V[v * 6 + 1] & 0xffff].map((x, a) => Mf[m + a] + Mf[m + 3] * x));
      for (let t = t0; t < t0 + ((n >>> 8) & 255); t++) faces.push(base + (T[t] & 255), base + ((T[t] >>> 8) & 255), base + ((T[t] >>> 16) & 255));
    }
    shapes.set(k, { P, faces });
    return shapes.get(k);
  };
  for (let i = 0; i < I.length; i += 20) {
    const name = pack.head.meshes[I[i + 12]]?.name ?? "";
    // Neither what is hidden for good nor what only throws a shadow.
    if (I[i + 13] & 6 || !want(name, Mf[I[i + 12] * 44 + 7] * If[i + 17])) continue;
    const { P, faces } = shape(I[i + 12]);
    const Q = new Float32Array(P.length);
    for (let v = 0; v < P.length; v += 3) for (let r = 0; r < 3; r++) Q[v + r] = If[i + r * 4] * P[v] + If[i + r * 4 + 1] * P[v + 1] + If[i + r * 4 + 2] * P[v + 2] + If[i + r * 4 + 3];
    yield { name, P: Q, faces, range: [I[i + 15] & 0xffff, I[i + 15] >>> 16] };
  }
}

/** Trees stand so much over the ground. */
const CROWN = 8;
const N = 600;
const CELL = 8;
const [X0, Z0] = [-2400, -3700];
/**
 * The land's heights as the flight sees them, for the first stretch and for the later flight: the cloud's map of the rock,
 * and beyond its border the green ranges and the needles among them, from their packs.
 */
export function landOf(dir) {
  const words = (() => {
    const b = readPlain(path.join(dir, "height.bin"));
    return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  })();
  const far = [0, 1].map(() => new Float32Array(N * N).fill(-300));
  const raise = (map, x, z, y) => {
    const [i, j] = [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)];
    if (i >= 0 && j >= 0 && i < N && j < N) map[j * N + i] = Math.max(map[j * N + i], y);
  };
  for (const id of ["rock-green", "rock-range", "rock-far", "rock-first", "rock-later", "rock-arena", "rock-mission"]) {
    const green = id === "rock-green";
    for (const { name, P, faces, range } of placed(path.join(dir, `${id}.spk`), (_, r) => r > 9, 700)) {
      const wood = green && !name.startsWith("out-") ? CROWN : 0;
      const maps = [...(Math.max(range[0], showsFrom(id)) < 200 ? [far[0]] : []), ...(range[1] > 330 ? [far[1]] : [])];
      for (let t = 0; t < faces.length; t += 3) {
        const [a, b, c] = [faces[t] * 3, faces[t + 1] * 3, faces[t + 2] * 3];
        const n = Math.max(1, Math.min(40, Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 2] - P[c + 2]), Math.hypot(P[b] - P[c], P[b + 2] - P[c + 2])) / (CELL * 0.8))));
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
          const [u, v, w] = [i / n, j / n, (n - i - j) / n];
          for (const map of maps) raise(map, P[a] * w + P[b] * u + P[c] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v + wood);
        }
      }
    }
  }
  const { size, texel, x: hx, z: hz, step, base } = HEIGHTS;
  /** The bare ground by the cloud's own map, to two metres; nothing beyond its border. half: 0 the first stretch, 1 the later flight. */
  const ground = (x, z, half) => {
    const [i, j] = [Math.floor((x - hx) / texel), Math.floor((z - hz) / texel)];
    // Under the Ice-Fire Island that map has a mound for its shade.
    if (i < 0 || j < 0 || i >= size || j >= size || (half && Math.hypot(x - ICE_FIRE.center[0], z - ICE_FIRE.center[2]) < 190)) return -300;
    return words[(half * size + j) * size + i] * step + base;
  };
  /** The same with the trees on it, and all round. */
  const land = (x, z, half) => {
    let y = ground(x, z, half);
    const [k, l] = [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)];
    if (k >= 0 && l >= 0 && k < N && l < N) y = Math.max(y, far[half][l * N + k]);
    return y;
  };
  return Object.assign(land, { ground });
}

/** Height over the eye as a tangent, against the turn: bins of an eighth of a degree. */
const BIN = Math.PI / 1440;
/** How much air there has to be between an island's foot and a crest under it, as a share of the picture's height. */
const AIR = 0.012;
/** An island may hang before a hillside that is so many times as far away, if its foot ends this far under the crest. */
const BEYOND = 1.4;
const BEFORE = 0.045;
/**
 * How an island stands at a frame. P: points of its stone in the world, land: landOf(), r: half its width.
 *   seen    share of its outline that no land hides
 *   inside  share of its points that lie in the picture
 *   fault   share of its foot (what hangs in its lowest quarter) that seems to stand on something: that ends on a crest, or
 *           goes down behind land that hides nothing else of it
 *   air     least way from its foot to the highest land behind it, as a share of the picture's height
 *   box     left, right, top, bottom of it in the picture
 */
export function standing(eye, P, land, half, at, r) {
  const bins = new Map();
  let [low, high] = [1e9, -1e9];
  let [n, inside] = [0, 0];
  const box = [9, -9, 9, -9];
  for (let v = 0; v < P.length; v += 3) {
    const d = [P[v] - eye.p[0], P[v + 1] - eye.p[1], P[v + 2] - eye.p[2]];
    const flat = Math.hypot(d[0], d[2]);
    const s = inPicture(eye, [P[v], P[v + 1], P[v + 2]]);
    n++;
    if (!s) continue;
    if (s[0] > 0 && s[0] < 1 && s[1] > 0 && s[1] < 1) inside++;
    box[0] = Math.min(box[0], s[0]);
    box[1] = Math.max(box[1], s[0]);
    box[2] = Math.min(box[2], s[1]);
    box[3] = Math.max(box[3], s[1]);
    const a = Math.round(Math.atan2(d[0], -d[2]) / BIN);
    const t = d[1] / flat;
    const b = bins.get(a) ?? bins.set(a, [1e9, -1e9, d[0] / flat, d[2] / flat]).get(a);
    b[0] = Math.min(b[0], t);
    b[1] = Math.max(b[1], t);
    low = Math.min(low, t);
    high = Math.max(high, t);
  }
  if (!inside) return null;
  const away = Math.hypot(at[0] - eye.p[0], at[2] - eye.p[2]);
  const picture = 2 * eye.tall;
  let [seen, all, air, feet, bad] = [0, 0, 9, 0, 0];
  for (const [bottom, top, dx, dz] of bins.values()) {
    // The land before it, the land behind it, and where one looks past its foot.
    let [before, behind, past] = [-9, -9, 0];
    for (let q = 25; q < 3600; q += Math.max(4, q * 0.005)) {
      const h = (land(eye.p[0] + dx * q, eye.p[2] + dz * q, half) - eye.p[1]) / q;
      if (q < away - r * 0.8) before = Math.max(before, h);
      else {
        behind = Math.max(behind, h);
        if (!past && h > bottom - AIR * picture) past = q;
      }
    }
    all += top - bottom;
    seen += Math.max(0, top - Math.max(bottom, before));
    if (bottom > low + 0.25 * (high - low)) continue;
    feet++;
    const rim = (bottom - behind) / picture;
    air = Math.min(air, rim);
    if (before > bottom - AIR * picture) {
      // What a wall hides nearly from top to bottom says nothing about how it hangs.
      if (before < bottom + 0.7 * (top - bottom)) bad++;
    } else if (rim < AIR && (rim > -BEFORE || past < away * BEYOND)) bad++;
  }
  return { seen: seen / Math.max(all, 1e-9), inside: inside / n, fault: bad / Math.max(feet, 1), air, box, away };
}
export const cameraOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "camera.json"), "utf8"));
