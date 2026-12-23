import { describe, expect, it } from "vitest";
import { DRIFT, driftOn, momentAt } from "./day";
import { SUN_KEYS } from "./layout";
import type { Moment } from "../stage";

const numbers = (m: Moment) => Object.values(m).flat() as number[];
const seen = (m: Moment) => m.sunLight.map((v) => v * m.exposure);

describe("the light along the path", () => {
  it("is a number everywhere", () => {
    for (let f = 1; f <= 1729; f++) for (const v of numbers(momentAt(f))) expect(Number.isFinite(v)).toBe(true);
  });

  it("never jumps, not even when the moon takes over from the sun", () => {
    let last = momentAt(1);
    for (let f = 1.5; f <= 1729; f += 0.5) {
      const now = momentAt(f);
      expect(Math.abs(Math.log2(now.exposure / last.exposure)), `exposure at ${f}`).toBeLessThan(0.35);
      seen(now).forEach((v, i) => expect(Math.abs(v - seen(last)[i]), `sunlight at ${f}`).toBeLessThan(0.6));
      const turned = now.sunDir.reduce((s, v, i) => s + v * last.sunDir[i], 0) < 0.99;
      // The key light may only swing round to the moon while it gives nothing to see.
      if (turned) expect(Math.max(...seen(now), ...seen(last))).toBeLessThan(0.01);
      last = now;
    }
  });

  it("brings the first sun to the gate at about frame 54", () => {
    expect(momentAt(44).sunLight[1] * momentAt(44).exposure).toBeLessThan(0.1);
    expect(momentAt(56).sunLight[0]).toBeGreaterThan(5000);
  });

  it("takes the sun across the sky from left to right and never back", () => {
    // But once: from the pond to the arena it goes back, so that the great sword's shadow falls across the yin-yang disc.
    const back = (f: number) => f > 217 && f <= 440;
    for (let i = 1; i < SUN_KEYS.length; i++) if (!back(SUN_KEYS[i][0])) expect(SUN_KEYS[i][1], `at ${SUN_KEYS[i][0]}`).toBeGreaterThanOrEqual(SUN_KEYS[i - 1][1]);
  });

  it("keeps the sword's shadow on the arena's disc on arrival and moves it over in about a minute of rest", () => {
    const turn = (f: number, ahead = 0) => {
      const d = momentAt(f, ahead).sunDir;
      return (Math.atan2(d[0], -d[2]) * 180) / Math.PI;
    };
    expect(turn(516)).toBeCloseTo(-45, 3);
    expect(turn(516, DRIFT.rate * 30) - turn(516)).toBeGreaterThan(5);
    expect(turn(516, DRIFT.rate * 60) - turn(516)).toBeLessThan(25);
  });

  it("ends in a night whose sky is dark beside what the moon strikes", () => {
    const m = momentAt(1647);
    expect(m.sunDir).toEqual(m.moonDir);
    const [sky, key] = [m.skyLight, m.sunLight].map((c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) * m.exposure);
    expect(key / sky).toBeGreaterThan(12);
  });
});

describe("the day that goes on while the visitor rests", () => {
  it("creeps ahead, slows down and stops", () => {
    let lead = 0;
    for (let i = 0; i < 60 * 300; i++) lead = driftOn(lead, 0, i / 60, 1 / 60);
    expect(lead).toBeGreaterThan(DRIFT.most * 0.9);
    expect(lead).toBeLessThanOrEqual(DRIFT.most);
  });
  it("is caught up with by scrolling on: the sun waits and never turns back", () => {
    let [lead, at] = [40, 500];
    for (let i = 0; i < 100; i++) {
      const before = at + lead;
      at += 1;
      lead = driftOn(lead, 1, 0, 1 / 60);
      expect(at + lead).toBeGreaterThanOrEqual(before);
    }
    expect(lead).toBe(0);
  });
});
