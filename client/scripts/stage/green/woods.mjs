// Where the stands grow: broad wood in the gullies and on the flanks, bamboo where water gathers, pines and firs on the
// crests, meadows here and there, and nothing on bare rock but a few pines that hold on to its ledges and heads. Every
// stand is held against the ground tree by tree, so that none stands in the air, and near the flight what is left open
// between them is closed with undergrowth.
import { chance, mul } from "../plants/lib.mjs";
import { blocks, crosses, gapOf } from "../plants/stops.mjs";
import { clamp, cover, ramp } from "./cover.mjs";
import { FLOOR, heightOf, together, wave, waves } from "./land.mjs";
import { cloudTop, seenAt } from "./sight.mjs";
import { ROOT } from "./trees.mjs";

/**
 * Metres between two stands, and their size, by how near the flight comes. At its feet (near) the stands of NEAR_STANDS grow,
 * trees of every size with old crowns over them; from farther off a wood is what one sees, and plainer stands make it.
 */
const CLASSES = [
  { from: 430, to: 1e9, step: 12.6, size: 1 },
  { from: 120, to: 430, step: 9.8, size: 1, close: true },
  { from: 0, to: 120, step: 8.4, size: 0.84, close: true },
  // Far off where one has to turn the view to look, the trees stand further apart and are larger.
  { from: 0, to: 1e9, step: 16, size: 1.3, aside: true },
];
const ASIDE_FROM = 420;

/** Metres from the flight as far as which only the small makes of the near woods grow, and bushes alone within 35. */
const BESIDE = 66;

/** Nearer to the flight than this one looks between the trees. */
const CLOSED = 330;

/** Rows in which they are drawn, metres to the flight. */
const NEAR = [120, 215, 320, 480, 700, 1000, 1500, 2100, 1e9];

export function plantWoods({ land, maps, sight, kinds, say }) {
  const rng = chance(2212);
  /** The make of a stand that fits a slope best. */
  const makeFor = (id, slope) => kinds.reduce((best, k, i) => (k.id === id && (best < 0 || Math.abs(k.slope - slope) < Math.abs(kinds[best].slope - slope)) ? i : best), -1);
  const out = [];
  const count = {};
  const heights = land.map((l) => heightOf(l.map));
  land.forEach((l, n) => {
    const y = heights[n];
    const stone = heightOf(maps[n]);
    const seen = seenAt(sight[n]);
    const { bare, crest, open } = cover(l.map);

    // What the crowns cover of the ground, metre by metre.
    const SIDE = 4096;
    const shade = l.feet ? new Uint8Array(SIDE * SIDE) : null;
    const cast = (x, z, r) => {
      if (!shade) return;
      for (let j = Math.ceil(z + 3300 - r); j <= z + 3300 + r; j++) for (let i = Math.ceil(x + 2048 - r); i <= x + 2048 + r; i++) if (i >= 0 && j >= 0 && i < SIDE && j < SIDE && Math.hypot(i - x - 2048, j - z - 3300) <= r) shade[j * SIDE + i] = 1;
    };

    /**
     * Sets one stand, if the ground carries it. It is let down until no tree hangs higher than its trunk is long, and where
     * that would bury the others it is turned, or a smaller handful is set.
     */
    const place = (id, x, z, s, tint, v, ground = y) => {
      const h = ground(x, z);
      const E = 8;
      const own = ground === y;
      const [gx, gz] = own ? [(y(x + E, z) - y(x - E, z)) / (2 * E), (y(x, z + E) - y(x, z - E)) / (2 * E)] : [0, 0];
      const slope = Math.hypot(gx, gz);
      const steep = Math.min(1, 1.6 / Math.max(slope, 0.01));
      const make = makeFor(id, slope);
      const { slope: rise, trees } = kinds[make];
      const [ax, az] = [gx * steep, gz * steep];
      let best = null;
      for (let t = 0; t < (own ? 4 : 1); t++) {
        // Its own rise points up the slope, give or take; the little that is left over is pushed and not tipped, so that
        // trees stand upright.
        const turn = rise ? Math.atan2(-az, ax) + rng.range(-0.45, 0.45) : rng.range(0, 6.2832);
        const [bx, bz] = [ax - rise * Math.cos(turn), az + rise * Math.sin(turn)];
        const [c, k] = [Math.cos(turn) * s, Math.sin(turn) * s];
        const m = [c, 0, k, x, bx * c - bz * k, s, bx * k + bz * c, 0, -k, 0, c, z];
        // Metres between each tree's foot and the ground, if the middle lay on it.
        const gaps = trees.map(({ p, size }) => {
          const q = [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
          return { q, up: h + q[1] - (own ? y(q[0], q[2]) : ground(q[0], q[2])), size };
        });
        const list = gaps.map((g) => g.up).sort((a, b) => b - a);
        // Two feet of trunk may show at the most; one tree in twelve may not count, it goes under.
        const down = Math.max(0.15 * s, list[0] - 0.45 * ROOT * s);
        const sunk = gaps.reduce((n, g) => n + Math.max(0, down - g.up - 1.2 * s), 0) / gaps.length;
        if (!best || sunk < best.sunk) best = { sunk, down, m, gaps };
      }
      const small = /few|round|brush/.test(id);
      const few = /^near/.test(id) ? (/spires|pines/.test(id) ? "near-few-a" : "near-few-b") : id === "firs" || id === "bamboos" ? "few-b" : "few-a";
      if (own && best.sunk > (small ? 1.5 : 1.0) * s) return small ? false : place(few, x, z, s * 0.95, tint, v);
      const Y = h - best.down;
      best.m[7] = Y;
      // Only while its ground lies clear of the cloud: heads without a wood below them would float on it. At the flight's feet
      // one looks down into the thin upper cloud, so there a slope that rises out of it is wooded some metres into it, but not
      // a valley's floor, nor a hill that is under it as a whole.
      const frames = [];
      const feet = best.gaps.map((g) => Y + g.q[1]).sort((a, b) => a - b);
      const low = l.feet ? feet[Math.floor(feet.length / 4)] - 0.5 : h + 14;
      const under = l.feet && /^near|brush/.test(id) ? 6 * ramp(-3.5, -0.5, crest(x, z)) - 1 : 0;
      const shore = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((q) => y(x + 24 * Math.cos(q * 0.7854), z + 24 * Math.sin(q * 0.7854)))) - 2;
      for (let f = v.first; f <= v.last; f += 12) {
        const sea = cloudTop(x, z, f);
        if (sea < low + Math.min(0, under) || (sea < low + under && sea < shore)) frames.push(f);
      }
      if (!frames.length) return !small && l.feet ? place(few, x, z, s * 0.9, tint, v) : false;
      const first = Math.max(l.from, frames[0] - 24 - Math.floor(rng() * 17));
      const last = Math.min(l.to, frames[frames.length - 1] + (frames[frames.length - 1] > v.last - 12 ? 30 + Math.floor(rng() * 17) : 0));
      for (const [i, g] of best.gaps.entries()) if (g.up > best.down - 2 * s) cast(g.q[0], g.q[2], trees[i].half * s * 0.86);
      out.push({
        mesh: make, flags: 0, phase: 0, range: [Math.max(0, first), last > 1690 ? 65535 : last],
        matrix: best.m.map((q, i) => (i % 4 === 3 ? Math.round(q * 16) / 16 : Math.round(q * 64) / 64)),
        tint: tint.map((q) => clamp(Math.round(q * 32) / 32, 0, 1.99)), near: v.near,
      });
      count[id] = (count[id] ?? 0) + 1;
      return true;
    };
    /** Which stand of the near woods grows where one of the far ones would: spires and canes keep together, old trees in the hollows. */
    const nearly = (id, x, z, c, r) => {
      if (/^few/.test(id)) return id === "few-b" ? "near-few-b" : "near-few-a";
      const dark = waves(x / 46, z / 46, 511) + 0.012 * c;
      if (dark > (id === "firs" ? 0.02 : 0.36)) return "near-spires";
      if (id === "bamboos") return "near-canes";
      if (/^pines/.test(id)) return r[1] < 0.62 ? "near-pines" : "near-mixed";
      const age = waves(x / 38, z / 38, 512);
      return age > 0.12 ? (r[1] < 0.6 ? "near-old-a" : "near-old-b") : r[1] < 0.34 ? "near-mixed" : r[1] < 0.64 ? "near-old-b" : "near-old-a";
    };
    /** Slow changes of green from slope to slope, and a warm or a cool stand here and there; the crowns on a ridge stand in
     * the light, those in a gully are deep and cool. Near the flight all of it changes on a smaller scale. */
    const greenAt = (px, pz, near, c, r) => {
      const g = near < 300 ? 0.42 : 1;
      const lit = clamp(c / 7, -1, 1);
      const l0 = (0.98 + (g < 1 ? 0.5 : 0.36) * waves(px / (170 * g), pz / (170 * g), 505) + 0.24 * (r[3] - 0.5)) * (1 + (lit > 0 ? 0.24 : 0.22) * lit);
      const w = (g < 1 ? 0.24 : 0.20) * waves(px / (260 * g), pz / (260 * g), 506) + 0.10 * (r[4] - 0.5) + 0.05 * lit;
      // The farthest ridges are a little lighter and bluer than the air alone makes them, or the last two run into one.
      const pale = 0.5 * ramp(1500, 2500, near);
      return [l0 * (1 + w), l0, l0 * (1 - 1.3 * w)].map((q, i) => q + (q * [1.12, 1.2, 1.5][i] - q) * pale);
    };

    for (const { from, to, step: STEP, size, aside = false, close = false } of CLASSES) {
    let row = 0;
    for (let z = -3290; z < 780; z += STEP * 0.866, row++)
      for (let x = -2040 + (row % 2) * STEP * 0.5; x < 2040; x += STEP) {
        const [px, pz] = [x + rng.bell(STEP * 0.2), z + rng.bell(STEP * 0.2)];
        const v = seen(px, pz);
        const h = y(px, pz);
        const r = [rng(), rng(), rng(), rng(), rng()];
        if (!v || h < FLOOR + 8 || (v.aside && v.near > ASIDE_FROM) !== aside || v.near < from || v.near >= to) continue;
        if (n && heights.some((o, i) => together(l, land[i]) && o(px, pz) > h + 5)) continue;
        const slope = Math.hypot(y(px + 9, pz) - y(px - 9, pz), y(px, pz + 9) - y(px, pz - 9)) / 18;
        const c = crest(px, pz);
        const meadow = l.feet ? 0 : open(px, pz);
        const g = v.near < 300 ? 0.42 : 1;
        const green = greenAt(px, pz, v.near, c, r);
        const s = (0.86 + 0.36 * r[2]) * size;
        const top = stone(px, pz);
        if (top > h + 2.5) {
          // A cliff that stands out of the wood: some trees on its heads and shelves, none on its faces.
          const flat = Math.hypot(stone(px + 4, pz) - stone(px - 4, pz), stone(px, pz + 4) - stone(px, pz - 4)) / 8;
          if (flat < 0.9 && r[0] < 0.75) place(`${close ? "near-" : ""}${r[1] < 0.7 ? "few-a" : "few-b"}`, px, pz, (0.62 + 0.3 * r[2]) * size, green, v, (a, b) => stone(a, b) - 0.6);
          continue;
        }
        const high = ramp(2, 8, c);
        const damp = clamp(0.5 - c / 9) + 0.4 * waves(px / (160 * g), pz / (160 * g), 502);
        let id;
        // From near an open meadow is a bald smooth cap: bushes and a few trees stand about in it.
        if (close && r[0] < meadow * 0.86) id = r[1] < 0.24 ? "near-few-b" : r[1] < 0.36 ? "near-few-a" : r[1] < 0.9 ? "brush" : "near-round";
        else if (bare(px, pz) > 0.45) id = r[0] < (l.feet ? 0.66 : 0.4) ? (r[1] < 0.6 ? "few-a" : "few-b") : null;
        else if (r[0] < meadow * 0.86) id = r[1] < 0.22 ? "few-b" : r[1] < 0.32 ? "few-a" : null;
        else if (waves(px / (120 * g), pz / (120 * g), 503) + 0.3 * damp > 0.42 && slope < 1.1 && c < 3) id = "bamboos";
        else if (waves(px / (140 * g), pz / (140 * g), 504) + 0.10 * high > 0.27) id = c > 6 ? "few-c" : "firs";
        else if (r[0] < 0.12 + 0.68 * high) id = c > 5 ? (r[1] < 0.6 ? "pines-b" : "few-c") : r[1] < 0.5 ? "pines-a" : "pines-b";
        else id = r[1] < 0.36 ? "wood-a" : r[1] < 0.66 ? "wood-b" : "wood-c";
        if (!id) continue;
        if (close && !/^near|brush/.test(id)) id = nearly(id, px, pz, c, r);
        // The feet of the mountains come near stairs, bridges and the flight.
        const gap = l.feet ? gapOf([px, h + 6, pz]) : 1e9;
        // Right under the flight only small makes: a phone keeps for all of a make the finest level that any one of it needs.
        const beside = close && gap < BESIDE;
        if (beside && gap < 35) continue;
        if (l.feet && (gap < 30 || blocks([px, h, pz], 9 * size, 9 * size) || crosses([px, h + 5 * size, pz], 8 * size))) {
          // Where a wood would stand in the way, a handful may still grow.
          if (close && gap > 44 && !beside && !blocks([px, h, pz], 4, 5) && !crosses([px, h + 2.5, pz], 4)) place("near-few-b", px, pz, 0.55 + 0.2 * r[2], green, v);
          continue;
        }
        // Every now and then the old trees of a place are half as tall again.
        const old = ramp(0.2, 0.5, waves(px / 65, pz / 65, 509));
        if (beside) {
          // The nearer, the smaller, so that Low's coarsest pixel stays the same.
          place(/few/.test(id) ? "near-few-b" : "near-close", px, pz, Math.min(0.78 + 0.14 * r[2], (gap - 9) / 36.5), green, v);
          continue;
        }
        place(id, px, pz, close && gap < 95 ? Math.min(1, s) : s * (1 + (close ? 0.2 : 0.32) * old), green, v);
        // Rare: a red or gold maple where the wood is broad, blossom at the meadows' edges; they keep together. Near the flight
        // one sees each of them, and there are more.
        const rare = close ? waves(px / 44, pz / 44, 513) : waves(px / 75, pz / 75, 507);
        if (rare > (close ? 0.34 : 0.37) && !/firs|bamboo|spires|canes|round/.test(id) && r[2] < 0.5) {
          const gold = close ? wave(px / 85, pz / 85, 508) : wave(px / 190, pz / 190, 508);
          // Seen from near a strong dye is a flat patch.
          const dye = (gold > 0.15 ? [1.95, 1.2 + 0.2 * r[3], 0.42] : gold > -0.45 ? [1.9, 0.66 + 0.2 * r[3], 0.40] : [1.99, 1.05, 1.99]).map((q) => q * (close ? 0.72 : 1));
          place(close ? "near-round" : "round", px + rng.bell(4 * size), pz + rng.bell(4 * size), (1.0 + 0.3 * r[1]) * size, dye, v);
        }
      }
    }
    if (!shade) return;
    // What is left open near the flight: bushes, where there is any soil for them.
    const GAP = 2.4;
    for (let z = -2300; z < 200; z += GAP) for (let x = -900; x < 900; x += GAP) {
      const [px, pz] = [x + rng.bell(0.5), z + rng.bell(0.5)];
      const r = [rng(), rng(), rng(), rng(), rng()];
      const v = seen(px, pz);
      if (!v || v.aside || v.near > CLOSED) continue;
      const covered = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].reduce((k, [a, b]) => k + shade[Math.round(pz + 3300 + b * 1.1) * SIDE + Math.round(px + 2048 + a * 1.1)], 0);
      const h = y(px, pz);
      if (covered > 2 || h < FLOOR + 8 || bare(px, pz) > 0.8 + 0.2 * r[1] || stone(px, pz) > h + 1) continue;
      if (blocks([px, h, pz], 3.4, 3) || crosses([px, h + 1.2, pz], 3) || gapOf([px, h + 1, pz]) < 16) continue;
      place("brush", px, pz, (0.55 + 0.3 * r[0]) * (v.near < 120 ? 0.85 : 1.1), mul(greenAt(px, pz, v.near, crest(px, pz), r), 0.92), v);
    }
  });
  say(`${out.length} stands`, JSON.stringify(count));
  // What comes nearest to the flight is drawn first, so that it hides the rest before that is painted.
  return NEAR.flatMap((d, i) => out.filter((o) => o.near < d && o.near >= (NEAR[i - 1] ?? 0)));
}
