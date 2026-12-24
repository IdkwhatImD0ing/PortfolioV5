import { describe, expect, it } from "vitest";
import { AREAS } from "./areas";
import { READING_TURN, readingTurn, stepAside, type Aside } from "./reading-view";

const DEG = Math.PI / 180;

describe("the view while someone reads", () => {
  it("turns at every stop, and no further than the scene is built for", () => {
    for (const a of AREAS) {
      expect(READING_TURN[a.id], a.id).toBeGreaterThan(0);
      expect(READING_TURN[a.id], a.id).toBeLessThanOrEqual(24);
    }
  });
  it("leaves phones and upright screens alone, and nobody reading", () => {
    expect(readingTurn("forge", 390, 844)).toBe(0);
    expect(readingTurn("forge", 820, 1180)).toBe(0);
    expect(readingTurn(null, 1600, 900)).toBe(0);
    expect(readingTurn("forge", 1600, 900)).toBeCloseTo(READING_TURN.forge * DEG, 9);
    expect(readingTurn("forge", 2560, 1080)).toBeGreaterThan(readingTurn("forge", 1600, 900));
  });
  it("settles softly within a few seconds, never fast and never past its place", () => {
    const a: Aside = { yaw: 0, to: 0.3, speed: 0 };
    let [t, last] = [0, 0];
    let fastest = 0;
    while (stepAside(a, 1 / 60, false) && t < 5) {
      expect(a.yaw).toBeGreaterThanOrEqual(last - 1e-9);
      expect(a.yaw).toBeLessThanOrEqual(0.3 + 1e-6);
      fastest = Math.max(fastest, a.yaw - last);
      last = a.yaw;
      t += 1 / 60;
    }
    expect(a.yaw).toBe(0.3);
    expect(t).toBeLessThan(4);
    // Degrees a second at its fastest, for the widest turn there is: no more than the flight itself turns.
    expect((fastest * 60) / DEG / (0.3 / DEG / 22)).toBeLessThan(26);
    // The first step is a small one.
    const b: Aside = { yaw: 0, to: 0.3, speed: 0 };
    stepAside(b, 1 / 60, false);
    expect(b.yaw).toBeLessThan(fastest / 4);
  });
  it("is there at once for those who asked for less motion", () => {
    const a: Aside = { yaw: 0, to: 0.3, speed: 0 };
    expect(stepAside(a, 1 / 60, true)).toBe(true);
    expect(a.yaw).toBe(0.3);
    expect(stepAside(a, 1 / 60, true)).toBe(false);
  });
});
