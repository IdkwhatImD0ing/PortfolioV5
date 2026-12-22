import type { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { bankHeight, stairBank } from "./stair-bank";

describe("west stair bank", () => {
  it("interpolates the surveyed pine roots and the break at the parapet", () => {
    expect(bankHeight(-17, 78)).toBeCloseTo(10.317, 1);
    expect(bankHeight(-18, 55)).toBeCloseTo(23.27, 1);
    expect(bankHeight(-14, 77)).toBeCloseTo(15.732, 1);
    expect(bankHeight(-12.5, 74)).toBeCloseTo(19.746);
  });

  it.each([true, false])("embeds stones, forked roots and sprays within the verge, low=%s", low => {
    const wood = [0, 0, 0], bark = [0, 0, 0], faces: number[] = [];
    const roots: Vector3[][] = [], tips: Vector3[] = [];
    const steps = [...stairBank(low, wood, bark, faces, path => roots.push(path), p => tips.push(p))];
    expect(steps.length).toBeGreaterThan(10);
    expect(roots).toHaveLength(20);
    for (const path of roots) {
      const end = path[path.length - 1];
      expect(end.y).toBeLessThan(bankHeight(end.x, end.z));
    }
    expect(faces.every(i => i > 0 && i < wood.length / 3)).toBe(true);
    expect(wood.length).toBe(bark.length);
    expect(wood.every(Number.isFinite)).toBe(true);
    expect(tips.length).toBe(low ? 104 : 520);
    expect(tips.every(p => p.x < -13 && p.y <= bankHeight(p.x, p.z))).toBe(true);
    for (let k = 3; k < wood.length; k += 33) {
      expect(wood[k + 1]).toBeLessThan(bankHeight(wood[k], wood[k + 2]));
      expect(wood[k + 31]).toBeGreaterThan(bankHeight(wood[k + 30], wood[k + 32]));
    }
  });
});
