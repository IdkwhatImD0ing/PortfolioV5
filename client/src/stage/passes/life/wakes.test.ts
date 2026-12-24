import { describe, expect, it } from "vitest";
import { STIR_S, STIRS } from "../../wgsl/water-events";
import { Wakes } from "./wakes";

describe("the pointer's wake", () => {
  it("overwrites no ring that still shows, however fast the finger", () => {
    const w = new Wakes();
    let shown: number[] = [];
    for (let t = 0; t < 8; t += 0.016) {
      w.stir(t, 0, t, 0);
      const n = w.settle(t);
      const born = Array.from({ length: n }, (_, i) => w.stirs[i * 4 + 2]);
      // Whatever was there a moment ago is still there, unless it has run its time.
      for (const b of shown) if (t - b < STIR_S - 0.02) expect(born.some((x) => Math.abs(x - b) < 1e-4)).toBe(true);
      expect(n).toBeLessThanOrEqual(STIRS);
      shown = born;
    }
  });

  it("is nothing once the pointer rests", () => {
    const w = new Wakes();
    w.stir(1, 2, 10, 1);
    expect(w.forLife(10.5)).toMatchObject({ startleCount: 1 });
    expect(w.settle(20)).toBe(0);
    expect(w.forLife(20)).toMatchObject({ startleCount: 0 });
  });
});
