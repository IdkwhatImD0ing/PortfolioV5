import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { fallUnder } from "./falls";
import { FALL } from "./layout";

const to = (a: Vec3, b: Vec3): Vec3 => {
  const d = b.map((v, k) => v - a[k]);
  const l = Math.hypot(...d);
  return d.map((v) => v / l) as Vec3;
};

describe("the falling water under the pointer", () => {
  const eye: Vec3 = [150, 265, -1290];
  const middle = FALL.lip.map((v, k) => (v + FALL.pool[k]) / 2) as Vec3;
  it("is met where one points at it", () => {
    const hit = fallUnder(eye, to(eye, middle))!;
    expect(Math.hypot(...hit.point.map((v, k) => v - middle[k]))).toBeLessThan(2);
  });
  it("is not beside, above or behind", () => {
    expect(fallUnder(eye, to(eye, [middle[0] + 14, middle[1], middle[2] + 14]))).toBeNull();
    expect(fallUnder(eye, to(eye, [FALL.lip[0], FALL.lip[1] + 12, FALL.lip[2]]))).toBeNull();
    expect(fallUnder(eye, to(middle, eye))).toBeNull();
  });
});
