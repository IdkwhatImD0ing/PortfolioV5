import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { LIFE, type LifeEntry, type LifeKind } from "../../scene/life";
import { BACK_FROM, FIRST_UNTIL } from "../../scene/layout";
import { HEIGHTS } from "../air/standin";
import { buildShapes } from "./shapes";
import { buildTables, densityAt, fadeAt, KINDS, lanternAt, MAX_SOURCES, numbersOf, placeThings, shownAt, SOURCE_BYTES, THING_BYTES } from "./tables";

const tables = buildTables(LIFE);
const entry = (more: Partial<LifeEntry> & { kind: LifeKind }): LifeEntry => ({ at: [0, 0, 0], size: [1, 1, 1], frames: [100, 200], count: 10, ...more });
const shownOf = (kind: LifeKind, frame: number, share = 1, calm = false) =>
  tables.groups.filter((g) => g.entry.kind === kind && fadeAt(g.entry, frame) > 0).reduce((s, g) => s + shownAt(g, frame, share, calm), 0);

describe("the tables of the living things", () => {
  it("come out the same every time and fit the card's lists", () => {
    const again = buildTables(LIFE);
    expect(new Uint32Array(again.things)).toEqual(new Uint32Array(tables.things));
    expect(tables.things.byteLength).toBe(tables.count * THING_BYTES);
    expect(tables.sources.byteLength).toBe(LIFE.length * SOURCE_BYTES);
    expect(tables.sources.every(Number.isFinite)).toBe(true);
    expect(() => buildTables(Array.from({ length: MAX_SOURCES + 1 }, () => entry({ kind: "dust" })))).toThrow();
  });

  it("gives every thing its entry and its number in it", () => {
    const f = new Float32Array(tables.things);
    const u = new Uint32Array(tables.things);
    let next = 0;
    for (const g of tables.groups) {
      expect(g.first).toBe(next);
      expect(g.count).toBe(g.entry.count);
      for (let i = 0; i < g.count; i++) {
        const o = (g.first + i) * 8;
        expect(u[o + 3]).toBe(g.source);
        expect(f[o + 7]).toBe(i);
      }
      next += g.count;
    }
    expect(next).toBe(tables.count);
  });

  it("numbers the kinds apart and keeps each kind together", () => {
    const codes = Object.values(KINDS).map((k) => k.code);
    expect(new Set(codes).size).toBe(codes.length);
    const order = tables.groups.map((g) => KINDS[g.entry.kind].code);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("weighs nothing to download and little on the card", () => {
    const shapes = buildShapes();
    expect(tables.things.byteLength + tables.sources.byteLength + shapes.points.byteLength + shapes.index.byteLength).toBeLessThan(700_000);
    for (const s of Object.values(shapes.at)) expect(s.indices % 3).toBe(0);
    expect(shapes.points.every(Number.isFinite)).toBe(true);
    // Half a wing span is 1 and a petal is one long.
    const reach = (name: "bird" | "crane" | "butterfly", to: number) => {
      let out = 0;
      for (let i = shapes.at[name].firstPoint; i < to; i++) out = Math.max(out, Math.abs(shapes.points[i * 8]));
      return out;
    };
    expect(reach("bird", shapes.at.crane.firstPoint)).toBeCloseTo(1, 1);
    expect(Math.abs(reach("crane", shapes.at.butterfly.firstPoint) - 1.1)).toBeLessThan(0.12);
  });

  it("piles fallen petals where the table says, inside their place", () => {
    const e = entry({ kind: "fallen", size: [10, 0, 10], count: 400, spots: [[8, 0, 1, 3], [-5, -5, 2, 1]] });
    const placed = placeThings(e, 1);
    expect(placed.length).toBe(400);
    expect(placed.every(([x, , z]) => Math.abs(x) <= 10 && Math.abs(z) <= 10)).toBe(true);
    expect(placed.filter(([x]) => x > 5).length / 400).toBeCloseTo(0.75, 1);
  });
});

describe("what shows when", () => {
  it("comes and goes softly at the ends of a range", () => {
    const e = entry({ kind: "birds" });
    expect([90, 100, 105, 110, 150, 190, 195, 200, 210].map((f) => Number(fadeAt(e, f).toFixed(2)))).toEqual([0, 0, 0.5, 1, 1, 1, 0.5, 0, 0]);
    // No step anywhere, for every entry: nothing pops.
    for (const g of tables.groups) {
      let [worst, before] = [0, 0];
      for (let f = 0; f <= 1740; f += 0.25) {
        const now = fadeAt(g.entry, f) * densityAt(g.entry, f);
        if (f) worst = Math.max(worst, Math.abs(now - before));
        before = now;
      }
      expect(worst, `${g.entry.kind} of frame ${g.entry.frames[0]}`).toBeLessThan(0.1);
    }
  });

  it("has petals at the stair, more at the court, most at the terrace, none over the gorge", () => {
    const [stair, court, gorge, terrace] = [62, 100, 168, 212].map((f) => shownOf("drift", f));
    expect(stair).toBeGreaterThan(5);
    expect(court).toBeGreaterThan(stair * 2);
    expect(terrace).toBeGreaterThan(court * 1.5);
    expect(gorge).toBe(0);
  });

  it("has fireflies only before sunrise", () => {
    expect(shownOf("fireflies", 36)).toBeGreaterThan(20);
    expect(shownOf("fireflies", 58)).toBe(0);
    expect(shownOf("fireflies", 93)).toBe(0);
  });

  it("thins by tier, but never breaks up a pair of cranes", () => {
    for (const f of [40, 93, 125, 217])
      for (const g of tables.groups) {
        const [high, mid, low] = [1, 0.6, 0.35].map((s) => shownAt(g, f, s, false));
        expect(mid).toBeLessThanOrEqual(high);
        expect(low).toBeLessThanOrEqual(mid);
        if (g.entry.kind === "cranes") expect(low).toBe(Math.min(2, g.count));
        // The lights of the sect at night belong to its buildings: every level shows them all.
        if (["lights", "falls", "riser", "dips", "drips"].includes(g.entry.kind)) expect(low).toBe(high);
        else if (g.count > 30 && high > 0) expect(low / high).toBeCloseTo(0.35, 2);
      }
  });

  it("shows what a tap sets free only after one, and has room for two", () => {
    const freed = tables.groups.filter((g) => g.entry.tap && g.entry.lift);
    expect(freed.length).toBeGreaterThan(3);
    for (const g of freed) {
      const each = g.entry.lift!;
      expect(g.count).toBe(each * 2);
      expect([0, 1, 2, 3].map((taps) => shownAt(g, 516, 0.35, false, taps))).toEqual([0, each, g.count, g.count]);
      expect(shownAt(g, 516, 1, true, 1)).toBe(0);
    }
  });
  it("throws the sparks of a stoked fire only when it is stoked, fewer on a weaker card", () => {
    const sprays = tables.groups.filter((g) => g.entry.kind === "spray");
    expect(sprays.map((g) => g.entry.tap)).toEqual(["FIRE", "CENSER"]);
    for (const g of sprays) expect([0, 1, 2].map((taps) => shownAt(g, 230, 0.35, false, taps))).toEqual([0, g.count * 0.35, g.count * 0.35]);
  });

  it("leaves only what lies still, and a few motes, with reduced motion", () => {
    const moving: LifeKind[] = ["falls", "riser", "dips", "drips", "petals", "drift", "birds", "cranes", "butterflies", "embers", "sparks", "smoke", "swallows", "flush", "gusts"];
    for (const f of [40, 93, 125, 217, 352, 516, 619, 772, 974, 1091, 1208, 1380, 1639]) for (const k of moving) expect(shownOf(k, f, 1, true)).toBe(0);
    expect(shownOf("fallen", 125, 1, true)).toBe(shownOf("fallen", 125));
    // The lanterns hang still.
    expect(shownOf("lanterns", 1639, 1, true)).toBe(shownOf("lanterns", 1639));
    expect(shownOf("dust", 125, 1, true)).toBeLessThan(shownOf("dust", 125) * 0.3);
  });
});

// The camera and the rock's heights come from the scene's folder: on a checkout without them (or with only their pointers)
// there is nothing to ask.
const read = (file: string) => (existsSync(file) ? readFileSync(file) : null);
const packed = read("public/sect/stage/height.bin");
const rock = packed?.[0] === 0x1f && packed[1] === 0x8b ? gunzipSync(packed) : packed;
const path = read("public/sect/stage/camera.json");
const camera: { f: number; p: [number, number, number] }[] | null = path?.[0] === 0x7b ? JSON.parse(path.toString()).frames : null;
const flying = LIFE.filter((e) => e.kind === "birds" || e.kind === "cranes").map((e, i) => [`${e.as ?? e.kind} ${i} of frame ${e.frames[0]}`, e] as const);
/** Places over the ground a flock or a crane comes by, over its whole way and width. */
function groundOf(e: LifeEntry): [number, number][] {
  const spots: [number, number][] = [];
  for (let k = 0; k <= 400; k++) {
    if (e.kind === "cranes") {
      const a = (k / 400) * Math.PI * 2;
      for (const r of [0.9, 1, 1.12]) spots.push([e.at[0] + Math.cos(a) * e.size[0] * r, e.at[2] + Math.sin(a) * e.size[2] * r]);
      continue;
    }
    const h = ((e.heading ?? 0) * Math.PI) / 180;
    const x = (k / 200 - 1) * e.size[0] * 0.94;
    // Its bends, its other laps and the width of the flock.
    const wide = 11 + e.size[2] + 9 + e.count * 0.7;
    for (const s of [-1, -0.5, 0, 0.5, 1]) spots.push([e.at[0] + Math.sin(h) * x + Math.cos(h) * s * wide, e.at[2] - Math.cos(h) * x + Math.sin(h) * s * wide]);
  }
  return spots;
}

describe.skipIf(rock?.byteLength !== HEIGHTS.size ** 2 * 4)("birds and cranes", () => {
  // Two maps: the rock of the first stretch, and what stands from BACK_FROM on.
  const rockAt = (x: number, z: number, map: number) => {
    const [i, j] = [(x - HEIGHTS.x) / HEIGHTS.texel, (z - HEIGHTS.z) / HEIGHTS.texel].map(Math.floor);
    if (i < 0 || j < 0 || i >= HEIGHTS.size || j >= HEIGHTS.size) return HEIGHTS.base;
    return rock!.readUInt16LE((map * HEIGHTS.size ** 2 + j * HEIGHTS.size + i) * 2) * HEIGHTS.step + HEIGHTS.base;
  };
  it.each(flying)("%s keep clear of the rock", (_, e) => {
    const low = e.at[1] - e.size[1] - 7;
    const maps = [...(e.frames[0] < FIRST_UNTIL ? [0] : []), ...(e.frames[1] > BACK_FROM.all ? [1] : [])];
    const hits = maps.flatMap((m) => groundOf(e).filter(([x, z]) => rockAt(x, z, m) > low).map(([x, z]) => `${x.toFixed(0)},${z.toFixed(0)}: rock ${rockAt(x, z, m).toFixed(0)} over ${low}`));
    expect(hits.slice(0, 6)).toEqual([]);
  });
});

describe.skipIf(!camera)("the way of the flight", () => {
  const eyes = (e: LifeEntry) => camera!.filter(({ f }) => f % 4 === 1 && f >= e.frames[0] && f <= e.frames[1]);
  it.each(flying)("%s never fly into the lens", (_, e) => {
    const near = eyes(e).filter(({ p }) => Math.abs(p[1] - e.at[1]) < e.size[1] + 9 && groundOf(e).some(([x, z]) => Math.hypot(x - p[0], z - p[2]) < 7));
    expect(near.map((c) => c.f)).toEqual([]);
  });
  it("has something alive in every stretch of 40 frames, on every tier", () => {
    for (const share of [1, 0.35])
      for (let f = 30; f < 1700; f += 40) {
        const seen = tables.groups.filter((g) => [0, 10, 20, 30, 40].some((d) => fadeAt(g.entry, f + d) * shownAt(g, f + d, share, false) >= 1));
        expect(seen.length, `frame ${f}`).toBeGreaterThan(1);
      }
  });
  it("lets no lantern before the moon, the pavilion or the lens", () => {
    for (const g of tables.groups.filter((g) => g.entry.keep)) {
      const { life } = numbersOf(g.entry);
      const placed = placeThings(g.entry, LIFE.indexOf(g.entry));
      expect(placed.length).toBe(g.entry.count);
      const eye = camera![1639 - 1].p;
      const bad = placed.filter((p) => Array.from({ length: 40 }, (_, i) => lanternAt(g.entry, p, (life * i) / 39)).some((q) => Math.hypot(q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]) < 20));
      expect(bad.length).toBe(0);
    }
  });
});
