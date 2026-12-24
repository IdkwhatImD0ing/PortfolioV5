import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { CLOUDS, seaCap, STOPS } from "./layout";
import { seaNow, seaUnder, swell } from "./sea";

describe("the sea of cloud, for the pointer", () => {
  it("stands as high as each stop wants it, and no higher than the flight lets it", () => {
    for (const s of STOPS) {
      const free = seaNow(20, s.at[2], 1700, false);
      expect(free, s.id).toBeGreaterThan(s.sea - 6);
      expect(free, s.id).toBeLessThan(s.sea + 4);
      expect(seaNow(20, s.at[2], s.hold, false), s.id).toBeLessThanOrEqual(seaCap(s.hold) + 3);
    }
  });
  it("lies low before the gate, and is the open sea far out", () => {
    expect(Math.abs(seaNow(0, 60, 93, false) - CLOUDS.front)).toBeLessThan(6);
    expect(seaNow(9000, 9000, 93, false)).toBe(CLOUDS.far);
  });
  it("heaves slowly, as the card's does", () => {
    let [most, step] = [0, 0];
    for (let x = -1200; x < 1200; x += 40) {
      most = Math.max(most, Math.abs(swell(x, -700)));
      step = Math.max(step, Math.abs(swell(x + 10, -700) - swell(x, -700)));
    }
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThan(30);
    expect(step).toBeLessThan(3);
  });
  it("is found where a ray goes into it, and not above it", () => {
    const eye: Vec3 = [-44, 275, -1104];
    const dir = [0.75, -0.186, -0.63].map((v) => v / Math.hypot(0.75, 0.186, 0.63)) as Vec3;
    const far = seaUnder(eye, dir, 1208)!;
    const at = eye.map((v, i) => v + dir[i] * far);
    expect(Math.abs(at[1] - seaNow(at[0], at[2], 1208))).toBeLessThan(9.1);
    expect(seaUnder(eye, [0, 0.3, -0.954], 1208)).toBeNull();
    // From below it there is none to touch.
    expect(seaUnder([20, 40, -905], [0, -0.6, -0.8], 1700)).toBeNull();
  });
});
