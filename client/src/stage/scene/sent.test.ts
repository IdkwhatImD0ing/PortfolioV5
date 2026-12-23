import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { light, SENT_MOST, SENT_S, SentLanterns, sentPlace } from "./sent";

const EYE: Vec3 = [-18.3, 328.4, -1426.6];
const LOW = (-4.4 * Math.PI) / 180;
const toward = (turn: number, height: number): Vec3 => {
  const [t, h] = [(turn * Math.PI) / 180, (height * Math.PI) / 180];
  return [Math.sin(t) * Math.cos(h), Math.sin(h), -Math.cos(t) * Math.cos(h)];
};

describe("a visitor's lanterns", () => {
  it("rise through the place that was tapped, out of the foot of the picture", () => {
    for (const [turn, height] of [[-20, 25], [10, 8], [30, 18], [-35, 1]]) {
      const dir = toward(turn, height);
      const s = light(EYE, dir, LOW, 100);
      const at = (t: number) => sentPlace(s, 100 + t).map((v, k) => v - EYE[k]);
      const [x, y, z] = at(s.pass);
      if (height > 3) expect((Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI).toBeCloseTo(height, 1);
      expect((Math.atan2(x, -z) * 180) / Math.PI).toBeCloseTo(turn, 1);
      const [x0, y0, z0] = at(0);
      expect(Math.atan2(y0, Math.hypot(x0, z0))).toBeLessThan(LOW);
      expect(Math.hypot(x0, z0)).toBeLessThan(42);
    }
  });
  it("never jump, and end up small and far", () => {
    const s = light(EYE, toward(-10, 20), LOW, 0);
    let last = sentPlace(s, 0, [0.94, 0.35]);
    for (let t = 0; t < SENT_S; t += 0.1) {
      const p = sentPlace(s, t, [0.94, 0.35]);
      expect(Math.hypot(...p.map((v, k) => v - last[k]))).toBeLessThan(0.8);
      last = p;
    }
    expect(Math.hypot(...last.map((v, k) => v - EYE[k]))).toBeGreaterThan(120);
  });
  it("fly a dozen at once; the oldest makes room and none is cut off", () => {
    const list = new SentLanterns();
    for (let i = 0; i < SENT_MOST; i++) list.send(EYE, toward(i, 15), LOW, i);
    expect(list.settle(12)).toBe(SENT_MOST);
    list.send(EYE, toward(0, 20), LOW, 13);
    expect(list.settle(13.1)).toBe(SENT_MOST + 1);
    expect(list.settle(16)).toBe(SENT_MOST);
    expect(list.settle(200)).toBe(0);
  });
  it("throw light on the stones only while they are near them", () => {
    const list = new SentLanterns();
    list.send(EYE, toward(0, 20), LOW, 0);
    expect(list.lamps(1.5)).toHaveLength(1);
    expect(list.lamps(30)).toHaveLength(0);
  });
});
