// Sets the plants out. Heroes stand where the camera needs them; everything else follows the ground: pines on rims and
// ledges in groups with gaps, small ones out of cracks, moss, fern and scrub where rock is folded or meets stone, and
// clumps of grass, fern and bush with bare soil between them where nobody walks. Trees shrink with their distance from
// the path: beyond 150 m they are two to three metres tall, and that is what makes the peaks look like mountains.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { eachTriangle, Ground, landHeight } from "./ground.mjs";
import { add, chance, clamp, cross, dot, len, matrix, mix, mul, noise, ramp, square, sub, unit } from "./lib.mjs";
import { Bed } from "./stock.mjs";

const OUT = "public/sect/stage";
const UP = [0, 1, 0];
const { BRIDGE, CLOUDS, BLOSSOM, NEEDLE, SUN_KEYS } = await import(pathToFileURL(path.resolve("src/stage/scene/layout.ts")).href);
const camera = JSON.parse(fs.readFileSync(`${OUT}/camera.json`, "utf8")).frames;
const SEEN = [27, 262];
/** Metres round the flight that stay empty. */
const CLEAR = 2.5;

const eyes = [];
for (let f = SEEN[0]; f <= SEEN[1]; f += 2) {
  const { p, q } = camera[f - 1];
  const [x, y, z, w] = q;
  eyes.push({ f, p, d: [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))] });
}
const pathGap = (p) => eyes.reduce((s, e) => Math.min(s, len(sub(e.p, p))), 1e9);
/** In how many of the sampled frames p is in the picture or close to its rim, and from how near. */
function views(p, r = 0) {
  let n = 0;
  let near = 1e9;
  for (const e of eyes) {
    const v = sub(p, e.p);
    const l = len(v);
    if (l < r || dot(v, e.d) / l > Math.cos(0.62 + r / l)) {
      n++;
      near = Math.min(near, l);
    }
  }
  return { n, near };
}
/**
 * What the low sun has to reach: place, radius and the frame it matters at. A tree that would stand in the way is
 * made small enough for the light to pass over it, or left out.
 */
const LIT = [
  [[BLOSSOM[0], BLOSSOM[1] + 5, BLOSSOM[2]], 6, 210], [[-101, 77, -208.5], 6, 210], [[-102.5, 74, -180], 7, 205], [[-90, 70.5, -178], 14, 205],
  [[-78, 70.5, -160], 12, 205], [[-66, 70.5, -196], 12, 215], [[-59, 79, -177], 5, 217], [mix(BRIDGE[0], BRIDGE[1], 0.5), 14, 138], [add(NEEDLE.top, [0, 4, 0]), 8, 155], [mix(BRIDGE[1], BRIDGE[2], 0.5), 14, 165], [[0, 52, 12], 13, 93],
].map(([p, r, f]) => {
  const k = Math.max(1, SUN_KEYS.findIndex((s) => s[0] >= f));
  const [a, b] = [SUN_KEYS[k - 1], SUN_KEYS[k]];
  const t = clamp((f - a[0]) / (b[0] - a[0]));
  const [turn, high] = [1, 2].map((i) => (mix(a[i], b[i], t) * Math.PI) / 180);
  return { p, r, s: [Math.sin(turn) * Math.cos(high), Math.sin(high), -Math.cos(turn) * Math.cos(high)] };
});
/** How tall something of width w may be at p before it takes the sun from one of them. */
function headroom(p, w) {
  let best = 1e9;
  for (const { p: q, r, s } of LIT) {
    const v = sub(p, q);
    const flat = Math.hypot(s[0], s[2]);
    const t = (v[0] * s[0] + v[2] * s[2]) / flat;
    if (t < r) continue;
    if (Math.abs(v[0] * s[2] - v[2] * s[0]) / flat > r + w) continue;
    best = Math.min(best, q[1] - r * 0.5 + (t * s[1]) / flat - p[1]);
  }
  return best;
}
/**
 * Looks that no crown may cross: from the mirror's stop to the board on the pavilion, the zigzag bridge and the mirror;
 * on the way there to the needle and both arches.
 */
const down = (y) => [NEEDLE.top[0], y, NEEDLE.top[2]];
const LOOKS = [
  [[200, 208, 217], [[-100.3, 73.8, -175.8], [-94.5, 70, -165], [-99, 70, -172], [-101, 76, -208], [-90, 74, -221]]],
  [[118, 126, 134, 142, 150, 158], [NEEDLE.top, down(44), down(34), down(24), mix(BRIDGE[0], BRIDGE[1], 0.35), mix(BRIDGE[0], BRIDGE[1], 0.7), mix(BRIDGE[1], BRIDGE[2], 0.35), mix(BRIDGE[1], BRIDGE[2], 0.7)]],
].flatMap(([from, to]) => from.flatMap((f) => to.map((p) => [eyes.find((e) => e.f >= f).p, p])));
const crosses = (p, r) =>
  LOOKS.some(([a, b]) => {
    const d = sub(b, a);
    const t = clamp(dot(sub(p, a), d) / dot(d, d), 0, 0.94);
    return len(sub(p, add(a, d, t))) < r;
  });
/** How high the cloud stands here, roughly: in front of the gate, in the gorge, out at sea. */
const cloudTop = (x, z) => (z > 40 ? CLOUDS.front : z < -40 && z > -205 && x > -60 && x < 70 ? CLOUDS.gorge : z < -225 ? 52 : CLOUDS.far);

/** Upright at p, its x axis turned to the direction (dx, dz). */
const facing = (p, [dx, dz], s) => {
  const l = Math.hypot(dx, dz) || 1;
  const x = [dx / l, 0, dz / l];
  return matrix(x, UP, cross(x, UP), s, p);
};
/** Lying on the slope n, turned by a. */
const lying = (p, n, a, s) => {
  const y = unit(n);
  const [x0] = square(y, [Math.cos(a), 0, Math.sin(a)]);
  return matrix(x0, y, cross(x0, y), s, p);
};
/** Hanging on a wall that faces n: x along it, z away from it. */
const against = (p, n, s) => {
  const z = unit([n[0], 0, n[2]]);
  return matrix(cross(UP, z), UP, z, s, p);
};
/** Upright, but its foot follows the slope n: for stands that cover several metres of a hillside. */
const draped = (p, n, a, s) => {
  const y = Math.max(0.45, n[1]);
  const [sx, sz] = [clamp(-n[0] / y, -0.9, 0.9), clamp(-n[2] / y, -0.9, 0.9)];
  const [c, k] = [Math.cos(a) * s, Math.sin(a) * s];
  return [c, 0, -k, p[0], c * sx + k * sz, s, -k * sx + c * sz, p[1], k, 0, c, p[2]];
};
/** Where the low sun stands while we fly here: rock that faces it is dry, rock that turns away is damp. */
const SUN = [-0.7, 0.12, -0.7];
const patch = (x, z, size, seed = 0) => noise(x / size + seed, 3.7 + seed, z / size) * 0.7 + noise(x / size * 2.7, seed, z / size * 2.7) * 0.3;

const PAVED = /paving|step|carved|ashlar/;

export function place(say) {
  const rng = chance(9001);
  const first = new Bed();
  const land = landHeight(OUT);
  const court = new Ground(OUT, [-50, 24, -64, 50, 43.5, 62], 0.2);
  const stair = new Ground(OUT, [-40, -24, 44, 40, 46, 150], 0.2);
  const terrace = new Ground(OUT, [-156, 58, -244, -36, 77.5, -126], 0.2);
  const needle = new Ground(OUT, [-32, 44, -106, -4, 59, -78], 0.2);
  const on = (x, z) => (z < -78 && z > -106 && x > -32 ? needle.at(x, z) : z < -120 ? terrace.at(x, z) : z > 46 ? stair.at(x, z) : court.at(x, z));
  say("ground read");
  const count = {};
  const note = (k) => (count[k] = (count[k] ?? 0) + 1);
  /** Nothing else may stand here. */
  const taken = [];
  const free = (p, r) => taken.every((t) => Math.hypot(t[0] - p[0], t[2] - p[2]) > (t[3] + r) * 0.75 || Math.abs(t[1] - p[1]) > 6);
  const claim = (p, r) => taken.push([...p, r]);
  const FLAT = { flags: 0 };

  const roots = JSON.parse(fs.readFileSync(`${OUT}/roots.json`, "utf8")).map(([x, y, z, nx, ny, nz, kind, size]) => ({ p: [x, y, z], n: [nx, ny, nz], kind, size, r: rng() }));

  // ---- the ones the picture is built on
  const hero = (id, x, z, dir, s, sink = 0.15, y0) => {
    const g = on(x, z);
    const y = y0 ?? g?.y ?? land(x, z);
    first.tree(id, facing([x, y - sink, z], dir, s), { phase: x });
    claim([x, y, z], 2.4 * s);
    note("hero");
    say(id, "at", x, y.toFixed(1), z, g?.kind ?? "land");
  };
  /** The highest firm ground within r of (x, z), the nearer the better. */
  const high = (x, z, r) => {
    let best = [x, z];
    let y = -1e9;
    for (let dx = -r; dx <= r; dx += 0.4) for (let dz = -r; dz <= r; dz += 0.4) {
      const q = on(x + dx, z + dz);
      const d = Math.hypot(dx, dz);
      if (q && d < r && q.up > 0.5 && !PAVED.test(q.kind) && q.y - d * 0.3 > y) [y, best] = [q.y - d * 0.3, [x + dx, z + dz]];
    }
    return best;
  };
  // Left of the great stair: its long bough reaches into the top of the picture while we climb (frames 60 to 90).
  hero("hero-tall", ...high(-16.5, 50, 4), [1, -0.1], 1.3);
  // Right of the stair: a dark bough on that side of the picture at 60 to 80, held out towards us.
  hero("hero-bough", ...high(21.5, 50, 4), [-0.2, 1], 0.92);
  /** The outermost firm ground from (x, z) in the direction d, no further than `far`. */
  const rim = (x, z, [dx, dz], far) => {
    const l = Math.hypot(dx, dz);
    let best = [x, z];
    for (let t = 0; t < far; t += 0.2) {
      const q = on(x + (dx / l) * t, z + (dz / l) * t);
      if (!q || q.up < 0.5) continue;
      if (on(best[0], best[1]) && q.y < on(best[0], best[1]).y - 2.5) break;
      best = [x + (dx / l) * t, z + (dz / l) * t];
    }
    return best;
  };
  // On the needle, out of a ledge under the bridge's footing: leans over the drop with the falling cloud behind it. Its
  // crown stays below the arch, whose own outline is the picture there.
  {
    const [x, y, z, nx, , nz] = roots
      .map((r) => [...r.p, ...r.n])
      .filter(([x, y, z, nx]) => Math.hypot(x - NEEDLE.top[0], z - NEEDLE.top[2]) < 11 && y > NEEDLE.top[1] - 22 && y < NEEDLE.top[1] - 12 && x > NEEDLE.top[0] + 3 && nx > 0.3)
      .sort((a, b) => b[1] + b[0] - a[1] - a[0])[0];
    hero("hero-abyss", x, z, [1, clamp(nz / nx, -0.3, 0.3)], 0.72, 0.15, y);
  }
  // The terrace's prow, right of where the bridge lands.
  {
    const [x, z] = rim(BRIDGE[2][0] - 2, BRIDGE[2][2] - 11, [0.95, 0.3], 9);
    hero("hero-abyss", x, z, [0.8, 0.6], 1.0);
  }
  // Over the terrace's edge, dark against the sea of cloud (200 to 230).
  hero("hero-bough", ...rim(-74, -177, [0.95, -0.25], 14), [0.92, -0.38], 1.2);
  // Behind the pond, with the light behind it.
  hero("hero-wide", -122, -172, [0.55, -0.83], 1.25);
  // The old cherry beside the mirror, two young ones at the court's sides.
  hero("cherry-old", BLOSSOM[0], BLOSSOM[2], [0.8, 0.6], 1.12);
  hero("cherry-small", -29.3, -18, [0.7, 0.7], 1.15);
  hero("cherry-small", 29.4, -8, [-0.9, 0.3], 1.1);

  // Companions, so that no hero stands alone.
  for (const [id, x, z, dir, s] of [
    ["mid-c", -30.6, 33, [-0.8, 0.5], 1.0], ["mid-e", -29.6, 27.5, [-1, 0.1], 0.95], ["mid-e", 14.4, 47.6, [-0.2, 1], 0.9],
    ["mid-f", 15, -42.6, [0.75, -0.65], 0.95], ["mid-e", -21.5, -43, [-0.4, -0.9], 0.9], ["mid-c", 29.5, -26, [0.9, -0.4], 1.0],
    ["mid-b", -76, -223, [0.8, -0.3], 1.1], ["mid-e", -71.5, -220.5, [0.6, -0.6], 1.0], ["mid-a", -128, -166.5, [0.2, -0.9], 1.0],
    ["mid-d", -121, -220, [-0.4, -0.8], 1.15], ["mid-f", -127, -213, [-0.8, 0.2], 1.0], ["mid-e", -134.5, -186, [-0.9, 0.3], 1.1], ["mid-b", -131, -200, [-0.7, -0.4], 0.95],
  ]) {
    // The fine map has holes where a rim is steep; the coarse one will do there, if it is not the drop beside it.
    const y = on(x, z)?.y ?? land(x, z);
    if (z < -120 ? y < 64 || y > 80 : y < 31 || y > 46) {
      say("no ground for", id, x, z, y.toFixed(1));
      continue;
    }
    if (pathGap([x, y + 5, z]) < 6 || crosses([x, y + 5 * s, z], 3.4 * s)) {
      say("left out, in the way:", id, x, z);
      continue;
    }
    first.tree(id, facing([x, y - 0.15, z], dir, s), { phase: x * 3 });
    claim([x, y, z], 1.8 * s);
    note("companion");
  }

  // ---- cliffs and ledges
  const tone = (s = 0.14) => {
    const l = rng.range(1 - s, 1 + s);
    const w = rng.bell(0.06);
    return [l * (1 + w), l, l * (1 - w)];
  };
  /** A little lighter, for walls that stand in their own shade. */
  const shaded = () => tone().map((v, i) => v * [1.35, 1.5, 1.15][i]);
  /** The needle carries one pine; more would blur its outline. */
  const onNeedle = (p) => Math.hypot(p[0] - NEEDLE.top[0], p[2] - NEEDLE.top[2]) < 13 && p[1] > 5;
  // A few wide old pines held out from the walls we fly past, each where its rock faces us.
  const featured = [];
  for (const [f, many, ids] of [[128, 2, ["mid-f", "mid-c"]], [152, 4, ["hero-abyss", "mid-c", "mid-f", "mid-a"]], [172, 4, ["mid-f", "hero-abyss", "mid-c", "mid-e"]], [196, 2, ["mid-c", "mid-f"]]]) {
    const { p: eye, d } = eyes.find((e) => e.f >= f);
    const fit = roots
      .filter((r) => r.kind !== "ground" && r.size > 1 && Math.hypot(r.n[0], r.n[2]) > 0.12)
      .map((r) => {
        const v = sub(r.p, eye);
        const l = len(v);
        const face = -(v[0] * r.n[0] + v[2] * r.n[2]) / Math.hypot(v[0], v[2]) / Math.hypot(r.n[0], r.n[2]);
        return { r, l, ok: l > 28 && l < 105 && dot(v, d) / l > Math.cos(0.42) && face > 0.1 && pathGap(add(r.p, UP, 4)) > 11 && cloudTop(r.p[0], r.p[2]) < r.p[1], score: r.r + face * 0.8 + Math.min(r.size, 4) * 0.12 };
      })
      .filter((c) => c.ok)
      .sort((a, b) => b.score - a.score);
    let n = 0;
    for (const { r } of fit) {
      if (n === many) break;
      const s = rng.range(0.85, 1.25);
      if (featured.some((q) => len(sub(q, r.p)) < 17) || headroom(r.p, 3) < 5 || onNeedle(r.p) || crosses(add(r.p, UP, 4), 4.5)) continue;
      first.tree(ids[n % ids.length], facing(add(r.p, UP, -0.2), [r.n[0], r.n[2]], s), { tint: shaded(), phase: r.p[0], bare: true });
      featured.push(r.p);
      claim(r.p, 3 * s);
      n++;
      note("feature pine");
    }
  }
  const cliffPines = ["cliff-a", "cliff-b", "cliff-c", "cliff-d", "cliff-e"];
  const mids = ["mid-a", "mid-b", "mid-c", "mid-d", "mid-e", "mid-f"];
  const forest = ["forest-a", "forest-b", "forest-c", "forest-e", "forest-d"];
  const rounds = ["round-tree-a", "round-tree-b"];
  const bushes = ["rhodo-a", "rhodo-b", "rhodo-a", "scrub-a", "azalea-b", "box-a"];
  /** How tall a tree may be this far from the path, against one beside it. */
  /** The summit with the pond: trees there stay few and full-sized, seen across the water. */
  const onTerrace = ([x, y, z]) => y > 64 && y < 82 && x > -156 && x < -40 && z < -146 && z > -244;
  const taper = (gap) => mix(1, 0.5, ramp(45, 92, gap));
  roots.sort((a, b) => b.size * (0.5 + b.r) - a.size * (0.5 + a.r));
  for (const r of roots) {
    if (r.kind === "ground") continue;
    const [x, y, z] = r.p;
    const deep = cloudTop(x, z) - y;
    if (deep > 9) continue;
    const seen = views(r.p, 4);
    const gap = pathGap(r.p);
    if (seen.n < 2 || onNeedle(r.p) || gap < CLEAR + 1.5 || gap > (onTerrace(r.p) ? 150 : 92)) continue;
    // The stair's lamps and banners stay in sight.
    if (z > 46 && Math.abs(x) < 15.5) continue;
    const out = [r.n[0] + rng.bell(0.25), r.n[2] + rng.bell(0.25)];
    // Groups and bare stretches; higher and flatter places carry more.
    const group = patch(x + y * 0.4, z - y * 0.3, 26) + 0.1 * ramp(1, 5, r.size);
    const top = Math.abs(land(x, z) - y) < 3;
    const fade = 1 - ramp(0, 9, deep);
    const small = onTerrace(r.p) ? 1 : taper(gap);
    if (r.kind === "crack") {
      if (group < 0.02 || rng() > (0.35 + group) * fade) continue;
      const s = rng.range(0.9, 1.6) * small;
      const p = add(r.p, r.n, -0.12);
      if (rng() > 0.4 || !free(p, 2.4 * s) || crosses(p, 2.4 * s)) continue;
      first.tree(rng.pick(cliffPines), facing(p, out, s), { tint: shaded(), phase: x, bare: seen.near > 40 });
      claim(p, 1.2 * s);
      note("cliff pine");
      continue;
    }
    // Rims and ledges.
    const wants = (top ? 0.32 : -0.03) + group * 1.4 + (r.kind === "edge" ? 0.05 : 0);
    if (r.r > wants * fade * (onTerrace(r.p) ? 0.35 : 1) || r.size < 0.8) continue;
    const big = r.size > 2.6 && top && gap < 75;
    const high = headroom(r.p, big ? 3 : 1.5);
    const s = Math.min((big ? rng.range(0.7, 1.15) : rng.range(0.9, 1.8)) * small, high / (big ? 6.5 : 2.4));
    const reach = big ? 2.6 * s : 1.7 * s;
    if (s < 0.4 || gap < CLEAR + reach + 2.5 || crosses(add(r.p, UP, big ? 5 * s : 1.8 * s), reach + 0.8) || !free(r.p, reach * (onTerrace(r.p) ? 1.7 : 1))) continue;
    first.tree(rng.pick(big ? mids : cliffPines.filter((id) => id !== "cliff-a" || r.n[1] < 0.6)), facing(add(r.p, UP, -0.12), out, s), { tint: top && !(y < 62 && z < -60) ? tone() : shaded(), phase: x, bare: seen.near > 40 });
    claim(r.p, reach);
    note(big ? "ledge pine" : "cliff pine");
  }
  say("cliff pines set");

  // ---- the rock itself, triangle by triangle
  const unevenly = (p, size, seed) => patch(p[0] + p[1] * 0.5, p[2] - p[1] * 0.4, size, seed);
  const spots = (names, box, perMetre, each) =>
    eachTriangle(OUT, names, box, (ax, ay, az, bx, by, bz, cx, cy, cz, m, open) => {
      const n = cross([bx - ax, by - ay, bz - az], [cx - ax, cy - ay, cz - az]);
      const l = len(n);
      if (n[1] < -0.1 * l) return;
      for (let i = Math.floor((l / 2) * perMetre + rng()); i > 0; i--) {
        let [u, v] = [rng(), rng()];
        if (u + v > 1) [u, v] = [1 - u, 1 - v];
        each([ax + u * (bx - ax) + v * (cx - ax), ay + u * (by - ay) + v * (cy - ay), az + u * (bz - az) + v * (cz - az)], mul(n, 1 / l), open);
      }
    });

  // Far peaks: small trees packed into folds, ledges and summits, bare rock between.
  spots(/^rock-/, [-420, -20, -640, 420, 900, 300], 0.9, (p, n, open) => {
    if (n[1] < 0.22) return;
    const gap = pathGap(p);
    if (gap < 82 || onTerrace(p) || cloudTop(p[0], p[2]) - p[1] > 6) return;
    const flat = ramp(0.3, 0.72, n[1]);
    const fold = 1 - ramp(0.25, 0.75, open);
    const want = (flat * 0.75 + fold * 0.45) * ramp(-0.02, 0.3, unevenly(p, 34, 2) + 0.35 * unevenly(p, 9, 4) + 0.18 * fold);
    if (rng() > want * (gap > 260 ? 0.75 : 0.72)) return;
    const { n: seen } = views(p, 5);
    if (seen < 2 && rng() < 0.75) return;
    const l = rng.range(0.62, 0.95);
    const s = rng.range(0.18, 0.34) * mix(1.35, 1, ramp(85, 150, gap)) * (rng() < 0.08 ? 1.25 : 1);
    first.plant(rng() < 0.3 ? rng.pick(rounds) : rng.pick(flat > 0.6 ? forest : ["forest-b", "forest-d", "forest-a"]), facing(add(p, UP, -0.18), [n[0] + rng.bell(0.3), n[2] + rng.bell(0.3)], s), { tint: [l * rng.range(0.96, 1.1), l, l * rng.range(0.88, 1)], phase: p[0] });
    note("far tree");
  });
  // The country beyond, by the stand.
  spots(/^rock-/, [-1900, 24, -2600, 1900, 900, 500], 1 / 27, (p, n, open) => {
    if (n[1] < 0.35 || (Math.abs(p[0]) < 420 && p[2] > -640 && p[2] < 300)) return;
    if (p[1] < CLOUDS.far + 2) return;
    const fold = 1 - ramp(0.25, 0.75, open);
    if (rng() > (ramp(0.35, 0.8, n[1]) * 0.8 + fold * 0.4) * ramp(-0.05, 0.3, unevenly(p, 70, 6) + 0.3 * unevenly(p, 20, 8) + 0.15 * fold)) return;
    const { n: seen } = views(p, 8);
    if (seen < 2) return;
    const l = rng.range(0.55, 0.85);
    first.plant(rng.pick(["grove-a", "grove-b", "grove-c"]), draped(p, n, rng.range(0, 6.28), rng.range(0.8, 1.25)), { tint: [l * 1.03, l, l * 0.95], phase: p[0], flags: 0 });
    note("far stand");
  });
  say("far peaks planted");

  // Near rock: what lives in its cracks and on its ledges. Damp and green where it turns from the sun, dry grass and
  // low scrub where it faces it.
  spots(/^rock-/, [-190, -20, -330, 130, 160, 170], 0.8, (p, n, open) => {
    const gap = pathGap(p);
    if (gap > 100 || gap < CLEAR + 0.6 || cloudTop(p[0], p[2]) - p[1] > 7) return;
    const flat = ramp(0.35, 0.78, n[1]);
    const fold = 1 - ramp(0.12, 0.62, open);
    const sunny = clamp(dot(n, SUN) * 1.3 + 0.25);
    const g = ramp(-0.12, 0.35, unevenly(p, 11, 12) + 0.4 * unevenly(p, 3, 14) + 0.3 * fold);
    const want = (flat * 0.55 + fold * (0.14 + 0.45 * ramp(-0.05, 0.3, n[1]))) * g * mix(1, 0.5, sunny) * mix(1, 0.55, ramp(35, 100, gap));
    if (rng() > want) return;
    const { n: seen, near } = views(p, 2);
    if (seen < 1) return;
    const steep = n[1] < 0.5;
    const roll = rng();
    const a = rng.range(0, 6.28);
    const lie = (id, s, o = {}) => first.plant(id, lying(add(p, n, -0.03), mix(n, UP, steep ? 0.45 : 0.6), a, s), { tint: tone(), phase: a, ...o });
    const grown = mix(1, 2.1, ramp(25, 75, gap));
    // Straw against grey stone; in the shade a leaf has to be a little lighter than its picture to be seen at all.
    const straw = { tint: [1.65, 1.4, 0.95].map((v) => v * rng.range(0.85, 1.05)) };
    const leafy = { tint: steep || gap > 40 ? shaded() : mul(tone(), 1.25) };
    if (steep) {
      if (sunny < 0.45 && roll < 0.34) { first.plant("fern-wall", against(p, n, rng.range(0.6, 1.2) * grown), { tint: shaded(), phase: a }); note("rock fern"); }
      else if (roll < 0.62) { lie(rng.pick(["tussock-dry", "tuft-dry", "tuft-dry"]), rng.range(0.5, 0.95) * grown, straw); note("rock grass"); }
      else if (roll < 0.9) { lie(rng.pick(["scrub-a", "rhodo-a", "rhodo-b"]), rng.range(0.4, 0.85) * grown, leafy); note("rock bush"); }
      else if (gap < 45) { lie(rng.pick(["moss-a", "moss-b"]), rng.range(0.6, 1.3), FLAT); note("moss"); }
      return;
    }
    if (roll < (sunny > 0.5 ? 0.12 : 0.26)) { if (near < 50) { lie(rng.pick(["moss-a", "moss-b", "moss-c"]), rng.range(0.7, 1.9), FLAT); note("moss"); } }
    else if (roll < 0.58) { lie(rng.pick(sunny > 0.4 ? ["tussock-dry", "tuft-dry", "tussock-dry", "tuft-b"] : ["tussock-a", "tuft-a", "tussock-dry", "tussock-dry"]), rng.range(0.5, 1.0) * grown, straw); note("rock grass"); }
    else if (roll < 0.86) { lie(rng.pick(bushes), rng.range(0.5, 1.15) * grown, leafy); note("rock bush"); }
    else if (sunny < 0.6) { lie(rng.pick(["fern-a", "fern-c", "fern-b"]), rng.range(0.6, 1.1)); note("rock fern"); }
    // Something that hangs where the ledge ends.
    if (roll > 0.9 && near < 60 && fold < 0.3 && Math.hypot(n[0], n[2]) > 0.35) { first.plant(rng.pick(["roots-hang", "ivy-hang-b"]), against(add(p, [n[0], 0, n[2]], 0.1), n, rng.range(0.8, 1.5)), { tint: tone(), phase: a }); note("over the lip"); }
  });
  say("rock grown over");

  // ---- soil: clumps with bare ground and moss between them
  /** Each clump is mostly of one kind: what stands in its middle, what at its rim, how far it reaches. */
  const CLUMPS = [
    { core: ["silver-a"], rim: ["tussock-b", "tussock-a", "tuft-dry"], r: 1.5, share: 0.26, s: [0.85, 1.3] },
    { core: ["fern-b", "fern-a"], rim: ["fern-c", "fern-a", "moss-a"], r: 1.3, share: 0.2, s: [0.85, 1.35], damp: true },
    { core: ["azalea-b", "rhodo-a", "azalea-a"], rim: ["rhodo-a", "box-a", "fern-c", "tuft-a"], r: 1.4, share: 0.18, s: [0.8, 1.35] },
    { core: ["tussock-a", "tussock-b"], rim: ["tuft-a", "tussock-dry", "tuft-b"], r: 1.1, share: 0.22, s: [0.7, 1.15] },
    { core: ["tussock-dry"], rim: ["tuft-dry", "tuft-a"], r: 0.9, share: 0.08, s: [0.65, 1.05] },
    { core: ["azalea-bloom", "azalea-b"], rim: ["rhodo-a", "tuft-a"], r: 1.0, share: 0.05, s: [0.8, 1.15] },
    { core: ["scrub-a", "grey-a"], rim: ["tussock-dry", "tuft-a"], r: 1.0, share: 0.05, s: [0.8, 1.1] },
  ];
  const soil = (g, [x0, z0, x1, z1], range, thick = 1, drifts = []) => {
    const near = { range };
    const paved = (x, z, r) => {
      for (let a = 0; a < 8; a++) {
        const q = g.at(x + Math.cos(a * 0.7854) * r, z + Math.sin(a * 0.7854) * r);
        if (q && PAVED.test(q.kind)) return a * 0.7854;
      }
      return -1;
    };
    const ground = (x, z) => {
      const q = g.at(x, z);
      return q && !q.busy && q.up > 0.62 && /soil|turf|gravel/.test(q.kind) ? q : null;
    };
    const put = (id, q, x, z, s, o = {}) => {
      const p = [x, q.y - 0.03, z];
      if (pathGap(p) < CLEAR + 1) return false;
      const a = rng.range(0, 6.28);
      first.plant(id, lying(p, mix(q.n, UP, 0.35), a, s), { ...near, tint: tone(), phase: a, ...(/moss|sward|weeds|litter/.test(id) ? FLAT : {}), ...o });
      return true;
    };
    const middles = [];
    const tries = ((x1 - x0) * (z1 - z0)) / 0.9;
    for (let i = 0; i < tries; i++) {
      // Drifts of tall silver grass first, where the low sun comes through them.
      const drift = drifts[i];
      const [x, z] = drift ?? [rng.range(x0, x1), rng.range(z0, z1)];
      const q = ground(x, z);
      if (!q) continue;
      const tight = 1 - ramp(0.2, 2.2, q.wall);
      const wild = patch(x, z, 13, 5);
      if (!drift && rng() > thick * (0.10 + 0.9 * ramp(-0.15, 0.35, wild) + tight * 0.5)) continue;
      let pick = rng();
      const kind = drift ? CLUMPS[0] : (CLUMPS.find((c) => (pick -= c.share * (c.damp ? 0.5 + tight : 1)) < 0) ?? CLUMPS[3]);
      const r = kind.r * (drift ? 1.4 : rng.range(0.6, 1.25));
      // Clumps keep off each other, so the ground shows between them.
      if (middles.some((m) => Math.hypot(m[0] - x, m[1] - z) < (m[2] + r) * 0.72 + 0.2)) continue;
      if (!drift && paved(x, z, r * 0.55) >= 0) continue;
      middles.push([x, z, r]);
      const n = Math.max(2, Math.round(r * r * (kind.core[0] === "silver-a" ? 4.2 : 4.8)));
      const long = rng.range(0, 3.14);
      for (let k = 0; k < n; k++) {
        const a = k * 2.39996 + long;
        const d = r * Math.sqrt((k + 0.2) / n);
        // Longer one way than the other.
        const [u, v] = [Math.cos(a) * d * 1.25, Math.sin(a) * d * 0.75];
        const [px, pz] = [x + u * Math.cos(long) - v * Math.sin(long) + rng.bell(0.08), z + u * Math.sin(long) + v * Math.cos(long) + rng.bell(0.08)];
        const w = ground(px, pz);
        if (!w || paved(px, pz, 0.35) >= 0) continue;
        const outer = d / r > 0.62;
        put(rng.pick(outer ? kind.rim : kind.core), w, px, pz, rng.range(...kind.s) * mix(1.1, 0.72, d / r));
      }
      note("clump");
    }
    // The ground between: moss, needles, a few weeds. And grass that creeps over the paving's edges.
    for (let gz = z0; gz < z1; gz += 0.55) for (let gx = x0; gx < x1; gx += 0.55) {
      const [x, z] = [gx + rng() * 0.55, gz + rng() * 0.55];
      const q = ground(x, z);
      if (!q) continue;
      const side = paved(x, z, 0.42);
      if (side >= 0) {
        if (pathGap([x, q.y, z]) < CLEAR + 0.6 || patch(x, z, 3, 41) < -0.25 || rng() < 0.25) continue;
        // Walk to the stone's edge.
        let t = 0;
        while (t < 0.5 && !PAVED.test(g.at(x + Math.cos(side) * t, z + Math.sin(side) * t)?.kind ?? "paving")) t += 0.05;
        const e = [x + Math.cos(side) * (t - 0.04), z + Math.sin(side) * (t - 0.04)];
        const stone = g.at(e[0] + Math.cos(side) * 0.2, e[1] + Math.sin(side) * 0.2);
        first.plant(rng.pick(["rim-a", "rim-b", "rim-b"]), against([e[0], Math.max(q.y, Math.min(q.y + 0.12, stone?.y ?? q.y)) - 0.02, e[1]], [Math.cos(side), 0, Math.sin(side)], rng.range(0.5, 1.0)), { ...near, ...FLAT, tint: tone(), phase: x });
        note("over the stone's edge");
        continue;
      }
      const open = patch(x, z, 5, 51);
      const tight = 1 - ramp(0.1, 1.4, q.wall);
      const roll = rng();
      if (roll < 0.05 + 0.12 * ramp(0, 0.35, open) + tight * 0.12) { put(rng.pick(["moss-a", "moss-b", "moss-c", "moss-c"]), q, x, z, rng.range(0.7, 1.7)); note("moss"); }
      else if (roll < 0.26 + 0.1 * open) { put(rng.pick(["sward-a", "weeds-b", "weeds-a", "tuft-a"]), q, x, z, rng.range(0.4, 0.8), FLAT); note("thin growth"); }
      else if (roll > 0.955) { put(rng.pick(["litter-a", "litter-b"]), q, x, z, rng.range(0.7, 1.1)); note("litter"); }
    }
    // Stones lie in it: something grows at their feet.
    for (let gz = z0; gz < z1; gz += 0.7) for (let gx = x0; gx < x1; gx += 0.7) {
      const [x, z] = [gx + rng() * 0.7, gz + rng() * 0.7];
      const q = ground(x, z);
      if (!q || q.wall > 0.5 || rng() > 0.32 || patch(x, z, 6, 61) < -0.1 || paved(x, z, 0.4) >= 0) continue;
      put(rng.pick(["fern-a", "fern-c", "tuft-a", "tussock-a", "rhodo-a", "moss-a", "moss-b"]), q, x, z, rng.range(0.55, 1.05));
      note("at a stone's foot");
    }
  };
  soil(terrace, [-146, -236, -46, -138], [100, 340], 1.5, [[-78, -203], [-82, -213], [-86, -216], [-116, -210], [-124, -198], [-123, -188], [-73, -187], [-80, -196], [-112, -156], [-120, -164], [-71, -168], [-105, -156]]);
  soil(court, [-46, -60, -27.6, 46], [27, 200]);
  soil(court, [27.6, -60, 46, 46], [27, 200]);
  soil(court, [-27, -60, 27, -41], [60, 200]);

  // ---- walls: ivy, ferns and roots over every drop that has soil or stone at its lip
  const hang = (g, range, share) => {
    const s = g.step;
    for (let j = 6; j < g.h - 6; j += 4) for (let i = 6; i < g.w - 6; i += 4) {
      const k = j * g.w + i;
      if (g.mat[k] === 255 || g.up[k] < 0.7) continue;
      const [x, z] = [g.box[0] + (i + 0.5) * s, g.box[2] + (j + 0.5) * s];
      // Not on the plinths and lamps of the court.
      if (g === court && Math.abs(x) < 26.6 && z > -39 && z < 44) continue;
      // The way down: the lowest of eight neighbours a pace off.
      let best = null;
      for (let a = 0; a < 8; a++) {
        const d = [Math.cos(a * 0.7854), Math.sin(a * 0.7854)];
        const q = g.at(x + d[0] * 0.9, z + d[1] * 0.9);
        const y = q ? q.y : g.y[k] - 6;
        if (!best || y < best.y) best = { y, d };
      }
      const drop = g.y[k] - best.y;
      if (drop < 1.5) continue;
      const w = patch(x, z, 7, 21);
      if (w < 0.08 || rng() > share * (0.4 + w * 1.6)) continue;
      const p = [x + best.d[0] * 0.35, g.y[k] - 0.02, z + best.d[1] * 0.35];
      if (pathGap(p) < CLEAR + 0.5 || views(p, 1).n < 1) continue;
      // Walk to the lip itself.
      let e = 0;
      while (e < 0.9 && (g.at(x + best.d[0] * e, z + best.d[1] * e)?.y ?? -1e9) > g.y[k] - 0.5) e += 0.1;
      const lip = [x + best.d[0] * (e - 0.02), g.y[k], z + best.d[1] * (e - 0.02)];
      const n = [best.d[0], 0, best.d[1]];
      const id = rng() < 0.7 ? rng.pick(["ivy-hang-a", "ivy-hang-b"]) : rng() < 0.5 ? "roots-hang" : "fern-wall";
      first.plant(id, against(lip, n, rng.range(0.8, 1.35) * Math.min(1, drop / 1.6)), { range, tint: tone(), phase: x });
      if (drop > 2.4 && rng() < 0.5) first.plant(rng.pick(["ivy-wall-a", "ivy-wall-b"]), against(add(lip, [n[0] * 0.03, -rng.range(0.6, 1.4), n[2] * 0.03]), n, rng.range(0.8, 1.3)), { range, tint: tone(), phase: x });
      note("over a wall");
    }
  };
  hang(stair, [27, 130], 0.5);
  hang(court, [27, 200], 0.22);
  hang(terrace, [90, 340], 0.16);

  // ---- stone floors: weeds in joints, moss and litter where feet do not go
  const floor = (g, [x0, z0, x1, z1], range, walk) => {
    const near = { range, ...FLAT };
    for (let gz = z0; gz < z1; gz += 0.8) for (let gx = x0; gx < x1; gx += 0.8) {
      const [x, z] = [gx + rng() * 0.8, gz + rng() * 0.8];
      const q = g.at(x, z);
      if (!q || q.busy || q.up < 0.85) continue;
      const p = [x, q.y - 0.01, z];
      const worn = walk(x, z);
      const tight = 1 - ramp(0.1, 1.3, q.wall);
      const w = patch(x, z, 6, 31);
      const a = rng.range(0, 6.28);
      const put = (id, s) => first.plant(id, lying(p, q.n, a, s), { ...near, tint: tone(), phase: a });
      if (/soil|turf|gravel/.test(q.kind)) {
        // Gaps the masons left: something always grows in them.
        if (rng() < 0.62 * (1 - worn * 0.7)) { put(rng.pick(["joint-b", "tuft-a", "weeds-a", "joint-a", "weeds-b"]), rng.range(0.5, 1.0)); note("joint"); }
      } else if (/paving|step|carved|ashlar/.test(q.kind)) {
        const chanceHere = (tight * 0.5 + 0.015) * (1 - worn) * clamp(0.5 + w * 1.6);
        const roll = rng();
        if (roll < chanceHere * 0.5) { put(rng.pick(["joint-a", "joint-b", "joint-a", "weeds-a"]), rng.range(0.6, 1.1)); note("joint"); }
        else if (roll < chanceHere * 0.72) { put(rng.pick(["moss-a", "moss-b"]), rng.range(0.4, 0.9)); note("moss"); }
        else if (roll < chanceHere * 0.95) { put(rng.pick(["litter-a", "litter-b", "litter-b"]), rng.range(0.6, 1.0)); note("litter"); }
        else if (tight > 0.7 && rng() < 0.05 * (1 - worn)) { put("fern-c", rng.range(0.6, 1.0)); note("fern in stone"); }
      }
    }
  };
  floor(court, [-27, -40, 27, 45], [27, 200], (x) => 1 - ramp(4, 9, Math.abs(x)));
  floor(stair, [-9.5, 45, 9.5, 126], [27, 110], (x) => 1 - ramp(5.5, 7.8, Math.abs(x)));
  floor(terrace, [-120, -216, -80, -196], [100, 340], () => 0.35);

  // Needles under the pines and petals round the cherries, on soil and stone alike.
  const fall = (id, x, z, r, n, range) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996;
      const d = r * Math.sqrt((i + 0.4) / n) * rng.range(0.8, 1.2);
      const q = on(x + Math.cos(a) * d, z + Math.sin(a) * d);
      if (!q || q.busy || q.up < 0.75) continue;
      first.plant(id, lying([x + Math.cos(a) * d, q.y + 0.005, z + Math.sin(a) * d], q.n, a, rng.range(0.8, 1.3)), { range, ...FLAT, tint: tone(0.08), phase: a });
      note("fallen");
    }
  };
  fall("petals-a", BLOSSOM[0] + 1, BLOSSOM[2] + 1, 9, 46, [100, 340]);
  fall("petals-a", -27.5, -18.5, 6.5, 22, [27, 200]);
  fall("petals-a", 27, -7.5, 6, 20, [27, 200]);
  fall("litter-b", -66, -178, 6, 16, [100, 340]);
  fall("litter-b", -122, -172, 7, 18, [100, 340]);
  fall("litter-b", -14, -40, 4.5, 10, [60, 200]);

  const e = first.write(`${OUT}/plants-all.spk`);
  const cluster = first.meshes.reduce((s, m) => s + m.counts.vertices, 0);
  say(JSON.stringify(count));
  say(`plants-all: ${(e.bytes / 1e6).toFixed(2)} MB, ${first.instances.length} instances of ${first.meshes.length} meshes, ${(cluster / 1e3).toFixed(0)}k vertices`);
}
