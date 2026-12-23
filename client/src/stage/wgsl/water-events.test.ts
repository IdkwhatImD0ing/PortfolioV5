import { describe, expect, it } from "vitest";
import { POND, POND_PAVILION } from "../scene/layout";
import { answerCode, ANSWERS } from "../scene/answers";
import { AFLOAT_S, chance, eventAt, FALL_S, FLURRY, FLURRY_FLOATS_S, flurryAt, flurrySeed, mix32, PETAL, PONDS, RING_S, RINGS, ringsAt, slotsOf, STREAMS, waterUnder } from "./water-events";

const many = Array.from({ length: 600 }, (_, n) => n - 100);

describe("what touches water", () => {
  it("draws the same numbers every time, spread over 0 to 1", () => {
    expect(mix32(0)).toBe(mix32(0));
    const drawn = many.map((n) => chance(3, n, 1));
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn)).toBeLessThan(1);
    expect(drawn.reduce((s, v) => s + v, 0) / drawn.length).toBeCloseTo(0.5, 1);
  });

  it("only ever lands in open water", () => {
    STREAMS.forEach((s, i) => {
      const p = PONDS[s.pond];
      for (const n of many) {
        const e = eventAt(i, n);
        expect(((e.x - p.center[0]) / p.half[0]) ** 2 + ((e.z - p.center[2]) / p.half[1]) ** 2, `stream ${i} event ${n}`).toBeLessThan(1);
        // Not on the roof of the pavilion that stands in the terrace pond.
        if (p.center[0] === POND.center[0]) expect(Math.hypot(e.x - POND_PAVILION[0], e.z - POND_PAVILION[2]), `stream ${i} event ${n}`).toBeGreaterThan(7.2);
      }
    });
  });

  it("keeps each event near its own time, and brings some petals down together", () => {
    STREAMS.forEach((s, i) => {
      for (const n of many) expect(Math.abs(eventAt(i, n).t - (n + s.phase + 0.3) * s.period)).toBeLessThan(1.5 * s.period);
    });
    const i = STREAMS.findIndex((s) => s.kind === PETAL);
    const close = many.filter((n) => eventAt(i, n).t - eventAt(i, n - 1).t < 1.2).length / many.length;
    expect(close).toBeGreaterThan(0.08);
    expect(close).toBeLessThan(0.4);
  });

  it("has enough petals to share a stream's events: none is taken back while it still shows", () => {
    for (const s of STREAMS) expect(slotsOf(s) * s.period).toBeGreaterThan(FALL_S + AFLOAT_S + s.period);
  });

  it("lists a ring from the moment its event touches, for the ponds near the eye only", () => {
    const out = new Float32Array(RINGS * 4);
    const e = eventAt(0, 40);
    const ringOf = (t: number) => {
      const n = ringsAt(t, PONDS[0].center, out);
      return Array.from({ length: n }, (_, i) => out.subarray(i * 4, i * 4 + 4)).find((r) => Math.hypot(r[0] - e.x, r[1] - e.z) < 0.01);
    };
    expect(ringOf(e.t - 0.01)).toBeUndefined();
    expect(ringOf(e.t + 0.01)?.[2]).toBeCloseTo(0.01, 3);
    expect(ringOf(e.t + 7)).toBeUndefined();
    expect(ringsAt(e.t, [0, 0, 5000], out)).toBe(0);
    // There is always room for all of them.
    for (let t = 0; t < 600; t += 0.37) for (const p of PONDS) expect(ringsAt(t, p.center, out)).toBeLessThan(RINGS);
  });

  it("sheds a flurry when the tree is shaken: some of it on open water, and there it rings", () => {
    const second = 41.2345;
    const all = Array.from({ length: FLURRY }, (_, i) => flurryAt(flurrySeed(i, second)));
    const wet = all.filter((e) => e.wet);
    const p = PONDS[0];
    expect(wet.length).toBeGreaterThan(20);
    expect(wet.length).toBeLessThan(RINGS * 1.6);
    for (const e of wet) {
      expect(((e.x - p.center[0]) / p.half[0]) ** 2 + ((e.z - p.center[2]) / p.half[1]) ** 2).toBeLessThan(1);
      expect(Math.hypot(e.x - POND_PAVILION[0], e.z - POND_PAVILION[2])).toBeGreaterThan(4);
    }
    for (const e of all) expect(e.leaves).toBeLessThan(e.t);
    // The table keeps the tap until the last of it has gone.
    const lasts = ANSWERS[answerCode("BLOSSOM") - 1].lasts;
    expect(Math.max(...wet.map((e) => e.t)) + Math.max(FLURRY_FLOATS_S, RING_S[PETAL])).toBeLessThan(lasts);
    const out = new Float32Array(RINGS * 4);
    const first = wet.reduce((a, b) => (b.t < a.t ? b : a));
    const ringed = (taps: number[]) => {
      const n = ringsAt(second + first.t + 0.05, p.center, out, taps);
      return Array.from({ length: n }, (_, i) => out.subarray(i * 4, i * 4 + 4)).some((r) => Math.hypot(r[0] - first.x, r[1] - first.z) < 0.01);
    };
    expect(ringed([])).toBe(false);
    expect(ringed([second])).toBe(true);
    // Another tap, another flurry.
    expect(flurryAt(flurrySeed(3, second + 1)).x).not.toBe(all[3].x);
  });

  it("finds the water under a ray", () => {
    const c = PONDS[0].center;
    const hit = waterUnder([c[0], c[1] + 10, c[2] + 10], [0, -Math.SQRT1_2, -Math.SQRT1_2]);
    expect(hit?.pond).toBe(0);
    expect(hit?.point[2]).toBeCloseTo(c[2], 3);
    expect(waterUnder([c[0], c[1] + 10, c[2]], [0, 0.1, -1])).toBeNull();
    expect(waterUnder([c[0] + 60, c[1] + 10, c[2]], [0, -1, 0])).toBeNull();
  });
});
