import { describe, expect, it } from "vitest";
import { blockOf, CLOTH_ROOM, CLOTHS, gridOf, HOLDS, LONGEST_S, MAX_CLOTHS, MOST_POINTS, stepsFor, threadAt, threadsOf, wakesAt } from "./cloths";

/** Lengths that hang in the scene, by kind (scripts/stage/cloth.mjs prints them). */
const LONG: Record<string, number[]> = { arena: [7.2, 9.6], gate: [5.6, 7], mission: [5.8, 6.6], court: [6.6], element: [8.6], command: [2.6], ribbon: [7.5, 15], "bell-ribbon": [7.2], streamer: [1.5, 2.5], rag: [1.2, 3.2] };
const grids = CLOTHS.flatMap((c) => LONG[c.name].map((l) => gridOf(c, l)));

describe("cloth", () => {
  it("fits a workgroup's memory on every card, whatever its length", () => {
    for (const c of CLOTHS)
      for (const l of [0.2, ...LONG[c.name], 60]) {
        const [nx, ny] = gridOf(c, l);
        expect(nx * ny).toBeLessThanOrEqual(MOST_POINTS);
        expect(ny).toBeGreaterThanOrEqual(8);
      }
    expect(MOST_POINTS * 32 + 32).toBeLessThanOrEqual(16384);
  });
  it("ties both ends of every edge", () => {
    for (const c of CLOTHS) expect((c.across - 1) % c.tied).toBe(0);
  });
  it("has room for all of it", () => {
    const size = (name: string, long: number) => blockOf(gridOf(CLOTHS.find((c) => c.name === name)!, long)).size;
    const all = 38 * size("arena", 9.6) + 12 * size("gate", 7) + 8 * size("mission", 6.6) + 5 * size("court", 6.6) + 5 * size("element", 8.6) + size("command", 2.6) + 5 * size("ribbon", 15) + size("bell-ribbon", 7.2) + 46 * size("streamer", 2.5) + 17 * size("rag", 3.2);
    expect(38 + 12 + 8 + 5 + 5 + 1 + 5 + 1 + 46 + 17).toBeLessThanOrEqual(MAX_CLOTHS);
    expect(all).toBeLessThanOrEqual(CLOTH_ROOM);
  });
  it("lays now, before and speed side by side", () => {
    const b = blockOf([3, 8]);
    expect(b).toEqual({ now: 0, before: 50, speed: 100, size: 124 });
  });

  it("pulls every thread once a round", () => {
    for (const [nx, ny] of [...grids, [3, 8], [4, 9], [5, 5]]) {
      const seen = new Map<string, number>();
      for (const h of HOLDS)
        for (let k = 0; k < threadsOf(h, nx, ny); k++) {
          const at = threadAt(h, k, nx, ny);
          if (at) seen.set(`${at}>${h.step}`, (seen.get(`${at}>${h.step}`) ?? 0) + 1);
        }
      const want = (nx - 1) * ny + nx * (ny - 1) + 2 * (nx - 1) * (ny - 1) + Math.max(nx - 2, 0) * ny + nx * Math.max(ny - 2, 0);
      expect(seen.size).toBe(want);
      expect(Math.max(...seen.values())).toBe(1);
    }
  });
  it("never pulls one point twice in a turn", () => {
    for (const [nx, ny] of [...grids, [4, 9]])
      for (const h of HOLDS) {
        const used = new Set<number>();
        for (let k = 0; k < threadsOf(h, nx, ny); k++) {
          const at = threadAt(h, k, nx, ny);
          if (!at) continue;
          for (const p of [at[1] * nx + at[0], (at[1] + h.step[1]) * nx + at[0] + h.step[0]]) {
            expect(used.has(p)).toBe(false);
            used.add(p);
          }
        }
      }
  });

  it("goes through the time in small even steps", () => {
    for (const fps of [30, 60, 90, 144, 165]) {
      const { count, step } = stepsFor(1 / fps);
      expect(count * step).toBeCloseTo(1 / fps, 9);
      expect(step).toBeLessThanOrEqual(1 / 240);
    }
    expect(stepsFor(1 / 60)).toEqual({ count: 8, step: 1 / 480 });
    expect(stepsFor(1 / 60, 240).count).toBe(4);
  });
  it("stands when the clock does, and falls behind it rather than tear", () => {
    expect(stepsFor(0)).toEqual({ count: 0, step: 0 });
    expect(stepsFor(-3).count).toBe(0);
    expect(stepsFor(NaN).count).toBe(0);
    const slow = stepsFor(2);
    expect(slow.count).toBe(12);
    expect(slow.count * slow.step).toBeCloseTo(LONGEST_S, 9);
  });
  it("moves the large ones from farther off", () => {
    expect(wakesAt(9)).toBeGreaterThan(400);
    expect(wakesAt(1.5)).toBeLessThan(90);
    expect(wakesAt(9, 0.4)).toBeCloseTo(wakesAt(9) * 0.4);
  });
});
