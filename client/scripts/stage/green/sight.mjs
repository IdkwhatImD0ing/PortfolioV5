// What of the green country a visitor can ever see, and in which frames: from every sixth frame rays go out over the land
// like the hand of a clock, and what rises over everything nearer is in sight. The view turns all the way round (press and
// drag, src/lib/sect/free-look.ts), so the hand goes all the way round too; what only a turned view shows is marked, and
// made a little plainer.
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { GRID, heightOf } from "./land.mjs";

const L = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
// The page's own files leave ".ts" away where they ask for each other.
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".")) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const { seaNow } = await import(pathToFileURL(path.resolve("src/stage/scene/sea.ts")).href);
const { HEIGHTS } = await import(pathToFileURL(path.resolve("src/stage/passes/air/standin.ts")).href);
export const camera = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "camera.json"), "utf8")).frames;

/** The rock map as it is on disk: heights of the first stretch and of the later flight. */
export function rockMaps(file) {
  const raw = fs.readFileSync(file);
  const b = raw[0] === 0x1f ? gunzipSync(raw) : raw;
  return new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
/**
 * Top of the cloud at a place, at a frame: the very sea the page draws (scene/sea.ts), with its swell and without its lumps.
 * It climbs slowly between two frames (layout.ts, SEA_CLIMB) and then with the flight (SEA_CAP). Asked a hundred million
 * times, so it is laid down once a cell of eight metres at the frames where its course bends, and read between them.
 */
export function cloudTop(x, z, f) {
  const [i, j] = [Math.floor((x - GRID.x0) / 8), Math.floor((z - GRID.z0) / 8)];
  if (i < 0 || j < 0 || i >= SEA.n || j >= SEA.n) return seaNow(x, z, f);
  let k = 1;
  while (k < SEA.frames.length - 1 && SEA.frames[k] < f) k++;
  const t = Math.min(1, Math.max(0, (f - SEA.frames[k - 1]) / (SEA.frames[k] - SEA.frames[k - 1])));
  const c = j * SEA.n + i;
  const a = seaAt(k - 1)[c];
  return t ? a + (seaAt(k)[c] - a) * t : a;
}
const [CLIMBS, CLIMBED] = L.SEA_CLIMB;
const SEA = { n: (GRID.n - 1) / 2, frames: [...Array.from({ length: 9 }, (_, i) => CLIMBS + ((CLIMBED - CLIMBS) * i) / 8), ...L.SEA_CAP.map(([f]) => f).filter((f) => f > CLIMBED)], maps: [], swell: null };
function seaAt(k) {
  if (SEA.maps[k]) return SEA.maps[k];
  const { n } = SEA;
  const each = (of) => Float32Array.from({ length: n * n }, (_, c) => of(GRID.x0 + ((c % n) + 0.5) * 8, GRID.z0 + (Math.floor(c / n) + 0.5) * 8, c));
  // The swell is the same in every frame, and by far the most work.
  SEA.swell ??= each((x, z) => seaNow(x, z, 0) - seaNow(x, z, 0, false));
  return (SEA.maps[k] = each((x, z, c) => seaNow(x, z, SEA.frames[k], false) + SEA.swell[c]));
}

/** The rock map with the green country on it, packed as the page reads it. The first half gets what shows from the start. */
export function raised(file, layers, maps) {
  const words = rockMaps(file);
  const { size, texel, x, z, step, base } = HEIGHTS;
  layers.forEach((l, n) => {
    const y = heightOf(maps[n]);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const h = y(x + (i + 0.5) * texel, z + (j + 0.5) * texel);
      if (h < 6) continue;
      const w = Math.round((Math.round(h * 4) / 4 - base) / step);
      for (const half of l.from ? [1] : [0, 1]) {
        const k = (half * size + j) * size + i;
        if (w > words[k]) words[k] = w;
      }
    }
  });
  return gzipSync(Buffer.from(words.buffer), { level: 9 });
}
/** Which half of the rock map counts at a frame: the first stretch, the later flight, or (0.5) what both have. */
export const halfAt = (f) => (f < 200 ? 0 : f > 264 ? 1 : 0.5);

/** Cells of eight metres. */
export const SIGHT = { n: (GRID.n - 1) / 2, cell: GRID.cell * 2 };
/** How far the trees stand up over the ground. */
const CROWN = 9;
/**
 * What the page itself shows, in degrees beside the path's heading: half the width of a wide screen, or of a phone on its
 * side, whose view turns to the left at the stops besides (lib/sect/opening.ts SHORT_TURN_NEW_DEG, at most 26).
 */
const AHEAD = 42;
const TURNED = 26;

/**
 * layers: [{ from, map }]. Returns for each of them { first, last, near, aside } a cell: frames (0 = never), the least
 * distance in metres, and whether one has to turn the view to see it.
 */
export function survey(dir, layers, file) {
  const eyes = camera(dir);
  const rock = rockMaps(file);
  const { n, cell } = SIGHT;
  const out = layers.map(() => ({ first: new Uint16Array(n * n), last: new Uint16Array(n * n), near: new Float32Array(n * n).fill(1e9), aside: new Uint8Array(n * n).fill(1) }));
  const H = HEIGHTS;
  const stone = (x, z, half) => {
    // The island floats: one sees the country under it.
    if (Math.hypot(x - L.ICE_FIRE.center[0], z - L.ICE_FIRE.center[2]) < 190) return -300;
    const [i, j] = [Math.floor((x - H.x) / H.texel), Math.floor((z - H.z) / H.texel)];
    if (i < 0 || j < 0 || i >= H.size || j >= H.size) return -300;
    const k = j * H.size + i;
    // While the mountains of the first stretch make way for the later ones, only what is there before and after hides.
    return (half === 0.5 ? Math.min(rock[k], rock[H.size * H.size + k]) : rock[half * H.size * H.size + k]) * H.step + H.base;
  };
  for (let f = 27; f <= 1729; f += 6) {
    const { p, q } = eyes[f - 1];
    const turn = Math.atan2(-2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] ** 2 + q[1] ** 2));
    const live = layers.map((l) => f >= l.from && f <= l.to);
    const stop = L.STOPS.some((s) => Math.abs(s.hold - f) < 9) || Math.abs(f - 217) < 9;
    const round = (f - 27) % 12 === 0;
    // Finely where the page looks by itself, more coarsely behind the visitor's back.
    for (let a = round ? -180 : -AHEAD; a < (round ? 180 : AHEAD + (stop ? TURNED : 0)); a += Math.abs(a) > AHEAD + 30 ? 0.3 : 0.15) {
      const own = a >= -AHEAD && a <= AHEAD + (stop ? TURNED : 0);
      // To the left a turn counts as positive, and the hand goes to the right.
      const w = turn - (a * Math.PI) / 180;
      const [dx, dz] = [Math.sin(w), -Math.cos(w)];
      let top = -9;
      for (let d = 30; d < 4200; d += Math.max(5, d * 0.0055)) {
        const [x, z] = [p[0] + dx * d, p[2] + dz * d];
        const [i, j] = [Math.floor((x - GRID.x0) / cell), Math.floor((z - GRID.z0) / cell)];
        const s = stone(x, z, halfAt(f));
        let high = s > 0 ? s : -300;
        if (i >= 0 && j >= 0 && i < n && j < n) {
          const g = (j * 2 + 1) * GRID.n + i * 2 + 1;
          const sea = cloudTop(x, z, f) - 14;
          for (let k = 0; k < layers.length; k++) {
            if (!live[k]) continue;
            const y = layers[k].map[g];
            if (y > 4 && y + CROWN > sea && (y + CROWN + 3 - p[1]) / d > top) {
              const c = j * n + i;
              const o = out[k];
              if (!o.first[c]) o.first[c] = f;
              o.last[c] = f;
              if (d < o.near[c]) o.near[c] = d;
              if (own) o.aside[c] = 0;
            }
            high = Math.max(high, y);
          }
        }
        top = Math.max(top, (high - p[1]) / d);
      }
    }
  }
  // What stands beside something seen counts too.
  return out.map((o) => {
    const [first, last, near, aside] = [o.first.slice(), o.last.slice(), o.near.slice(), o.aside.slice()];
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const m = c + b * n + a;
        if (!o.first[m]) continue;
        first[c] = first[c] ? Math.min(first[c], o.first[m]) : o.first[m];
        last[c] = Math.max(last[c], o.last[m]);
        near[c] = Math.min(near[c], o.near[m]);
        aside[c] = Math.min(aside[c], o.aside[m]);
      }
    }
    return { first, last, near, aside };
  });
}
/** What the survey says about a place. */
export const seenAt = (o) => (x, z) => {
  const [i, j] = [Math.floor((x - GRID.x0) / SIGHT.cell), Math.floor((z - GRID.z0) / SIGHT.cell)];
  if (i < 0 || j < 0 || i >= SIGHT.n || j >= SIGHT.n) return null;
  const c = j * SIGHT.n + i;
  return o.first[c] ? { first: o.first[c], last: o.last[c], near: o.near[c], aside: o.aside[c] === 1 } : null;
};
