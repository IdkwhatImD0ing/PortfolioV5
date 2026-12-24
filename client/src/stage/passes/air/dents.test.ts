import { describe, expect, it } from "vitest";
import { DENT_MAP, FURROW_ROW, FURROW_S, FURROWS } from "../../wgsl/air/dents";
import { furrowRow, furrowWide } from "./dents";

describe("furrows in the cloud", () => {
  const row = (far: number, high: number) => furrowRow({ from: [-10, 0, -far], to: [10, 0, -far], since: 1, second: 1.2, eye: [0, high, 0] });
  it("fill their place in the uniform, and the map is made of whole tiles", () => {
    expect(row(300, 60)).toHaveLength(FURROW_ROW);
    expect((4 + FURROWS * FURROW_ROW) % 4).toBe(0);
    for (const s of DENT_MAP.size) expect(s % 8).toBe(0);
    expect(FURROW_S).toBeGreaterThan(3);
  });
  it("are as wide as a hand looks, but never lost among the lumps nor as wide as a valley", () => {
    expect(furrowWide(20)).toBe(7);
    expect(furrowWide(600)).toBeCloseTo(30);
    expect(furrowWide(9000)).toBe(62);
  });
  it("are drawn out away from an eye that looks from low down, and round under one that looks from above", () => {
    expect(row(600, 60)[10]).toBe(3);
    expect(row(5, 200)[10]).toBe(1);
    // The way it looked: straight ahead.
    expect(row(600, 60).slice(8, 10).map((v) => Math.round(v))).toEqual([0, -1]);
  });
});
