import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { MOVERS, type Rows } from "./movers";
import { swayOf } from "./sway";

const WIND = [0.8, 0.3, 0.6];
const put = (r: Rows, p: Vec3) => [0, 4, 8].map((k) => r[k] * p[0] + r[k + 1] * p[1] + r[k + 2] * p[2] + r[k + 3]) as Vec3;
const hung = MOVERS.filter((m) => m.hang);

describe("lanterns in the wind", () => {
  it("stay on their hooks and swing gently, more with the wind than against it", () => {
    for (const m of hung) {
      const { at, long } = m.hang!;
      let [most, with_] = [0, 0];
      for (let t = 0; t < 120; t += 0.25) {
        const r = swayOf(m, t, WIND)!;
        put(r, at).forEach((v, k) => expect(v).toBeCloseTo(at[k], 6));
        const end = put(r, [at[0], at[1] - long, at[2]]);
        most = Math.max(most, Math.hypot(end[0] - at[0], end[2] - at[2]) / long);
        with_ += (end[0] - at[0]) * 0.8 + (end[2] - at[2]) * 0.3;
      }
      expect(most, m.name).toBeGreaterThan(0.03);
      expect(most, m.name).toBeLessThan(0.16);
      expect(with_, m.name).toBeGreaterThan(0);
    }
  });
  it("move without a jolt and not all together", () => {
    const end = (i: number, t: number) => put(swayOf(hung[i], t, WIND)!, [hung[i].hang!.at[0], hung[i].hang!.at[1] - 3, hung[i].hang!.at[2]])[0] - hung[i].hang!.at[0];
    for (let t = 0; t < 60; t += 1 / 60) expect(Math.abs(end(6, t + 1 / 60) - end(6, t))).toBeLessThan(0.012);
    expect(Math.abs(end(1, 10) - end(2, 10)) + Math.abs(end(1, 11) - end(2, 11))).toBeGreaterThan(0.01);
  });
  it("leaves everything else alone", () => {
    expect(swayOf(MOVERS[0], 3, WIND)).toBeNull();
  });
});
