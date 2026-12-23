import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { ANSWERS, answerCode, answerOf } from "../scene/answers";
import { BREATH_S, BREATHS, HAND, Stroke, TAPS, Touches } from "./touch";

const EYE: Vec3 = [0, 0, 0];
/** Looking down -z, turned by so many radians to the right and up. */
const look = (right: number, up = 0): Vec3 => {
  const d = [Math.tan(right), Math.tan(up), -1];
  return d.map((v) => v / Math.hypot(...d)) as Vec3;
};
/** A pointer as the page tells of it, every 60 ms. */
const move = (t: Touches, seconds: number, at: (s: number) => Vec3, from = 0) => {
  for (let s = 0; s <= seconds + 1e-6; s += 0.06) t.breathe(EYE, at(s), from + s);
};

describe("the touch table", () => {
  it("is empty while nobody touches anything", () => {
    const t = new Touches();
    t.breathe(EYE, look(0), 1);
    expect(t.rows(1).touched).toEqual([0, 0, 0, 0]);
  });
  it("answers at the second word of a moving pointer, knows its way and how fast it went, and forgets it", () => {
    const t = new Touches();
    t.breathe(EYE, look(0), 0);
    t.breathe(EYE, look(0.06), 0.06);
    const r = t.rows(0.06);
    expect(r.touched[0]).toBe(1);
    expect(r.breathTo[0]).toBeGreaterThan(r.breathFrom[0]);
    // A metre a second at one metre.
    expect(r.breathTo[3]).toBeCloseTo(1, 1);
    expect(r.breathAxis[3]).toBe(HAND);
    expect(t.rows(0.06 + BREATH_S - 0.01).touched[0]).toBe(1);
    expect(t.rows(0.06 + BREATH_S + 0.01).touched[0]).toBe(0);
  });
  it("takes a leap, or a pause, for no wind", () => {
    const t = new Touches();
    t.breathe(EYE, look(-0.5), 1);
    t.breathe(EYE, look(0.5), 1.06);
    t.breathe(EYE, look(0.55), 1.8);
    expect(t.rows(1.8).touched[0]).toBe(0);
  });
  it("holds the last taps and lets each go when it is over", () => {
    const t = new Touches();
    for (let i = 0; i < 6; i++) t.tap("MIRROR", [i, 0, 0], i * 0.1);
    expect(t.rows(0.6).touched[1]).toBe(TAPS);
    expect(t.rows(0.6).tapKind[0]).toBe(answerCode("MIRROR"));
    expect(t.all("MIRROR")).toHaveLength(TAPS);
    const taps = t.hands(1)!.taps("MIRROR");
    expect(taps.at(-1)!.at[0]).toBe(5);
    expect(taps.map((x) => x.turn)).toEqual([2, 3, 4, 5]);
    expect(t.rows(60).touched[1]).toBe(0);
    expect(t.hands(60)).toBeNull();
  });
  it("lets a bell ring from its mouth, and only once the log has struck it", () => {
    const t = new Touches();
    const { from, wait, wave } = ANSWERS[answerCode("BELL") - 1];
    t.tap("BELL", [0, 0, 0], 10);
    expect(t.rows(10).taps.slice(0, 4)).toEqual([...from!, 10 + wait!]);
    expect(t.hands(10)!.taps("BELL")[0].age).toBeCloseTo(-wait!);
    // Close by, its wave has gone by a moment after the blow and not before.
    const beside = from!.map((v, k) => v + (k ? 0 : 4)) as Vec3;
    expect(t.reaches(beside, 1, 10 + wait! / 2)).toBe(false);
    expect(t.reaches(beside, 1, 10 + wait! + 4 / wave!.speed)).toBe(true);
  });
  it("answers nothing with reduced motion", () => {
    const t = new Touches();
    t.tap("BELL", [0, 0, 0], 0);
    move(t, 0.5, (s) => look(s * 0.5));
    expect(t.rows(0.5, true).touched).toEqual([0, 0, 0, 0]);
  });
  it("wakes what lies under the hand, near or far, and what a wave has reached", () => {
    const t = new Touches();
    move(t, 0.6, (s) => look(-0.3 + s));
    const under = (z: number): Vec3 => [0, 0, -z];
    expect([5, 60, 900].map((z) => t.reaches(under(z), 0, 0.6))).toEqual([true, true, true]);
    expect(t.reaches([0, 30, -60], 0, 0.6)).toBe(false);
    const w = new Touches();
    w.tap("SWORD", [0, 0, 0], 0);
    const { from, wait, wave } = ANSWERS[answerCode("SWORD") - 1];
    const off = (m: number): Vec3 => [from![0] + m, from![1], from![2]];
    expect(w.reaches(off(40), 1, wait! + 0.2)).toBe(false);
    expect(w.reaches(off(40), 1, wait! + 40 / wave!.speed)).toBe(true);
    expect(w.reaches(off(wave!.reach + 9), 1, 5)).toBe(false);
  });
});

describe("a stroke", () => {
  /** What each stretch did at a time, as a list to compare: where it lies and when it was drawn. */
  const wander = (at: (s: number) => number[], slack: number) => {
    const s = new Stroke(BREATHS, BREATH_S);
    let before: { from: readonly number[]; to: readonly number[]; since: number; second: number }[] = [];
    for (let i = 0; i < 400; i++) {
      const now = i * 0.06;
      s.add(at(now), now, EYE, slack, 1e9);
      const rows = s.settle(now);
      expect(rows.length).toBeLessThanOrEqual(BREATHS);
      for (const b of before) {
        if (now - b.second >= BREATH_S) continue;
        // Whatever was drawn is still there, but for a hair's breadth: nothing jumps.
        const same = rows.find((r) => r.since === b.since);
        expect(same, `the stretch of second ${b.since.toFixed(2)} at ${now.toFixed(2)}`).toBeDefined();
        const [a, c] = [same!.from, same!.to];
        const way = c.map((v, k) => v - a[k]);
        const long = way.reduce((q, v) => q + v * v, 0) || 1;
        const k = Math.max(0, Math.min(1, way.reduce((q, v, j) => q + v * (b.to[j] - a[j]), 0) / long));
        expect(Math.hypot(...way.map((v, j) => a[j] + v * k - b.to[j]))).toBeLessThanOrEqual(slack + 1e-9);
      }
      before = rows.map((r) => ({ ...r }));
    }
    return before;
  };
  it("hangs together along a long even way", () => {
    const rows = wander((s) => [s, 0], 0.02);
    expect(rows.length).toBeGreaterThan(BREATHS / 2);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].from).toEqual(rows[i - 1].to);
      expect(rows[i].since).toBe(rows[i - 1].second);
    }
  });
  it("never takes back what still moves, however wildly the pointer goes", () => {
    wander((s) => [Math.sin(s * 19), Math.cos(s * 13) * 0.6], 0.02);
    wander((s) => [Math.sin(s * 3), Math.sin(s * 41) * 0.05], 0.02);
  });
});

describe("what answers a tap", () => {
  it("never keeps a part of the portfolio from opening", () => {
    for (const a of ANSWERS) for (const id of a.ids) expect(id).not.toMatch(/^(project|role|hackathon|skills|school|arch|fact|resume|moon)/);
    expect(answerOf("project:tft")).toBeNull();
    expect(answerOf("mission-bell")?.say).toBe("Ring the bell");
  });
  it("lets no wave be cut off before it has run out", () => {
    // Half the reach is where one still sees it; there it needs its whole time to die away.
    for (const a of ANSWERS) if (a.wave) expect((a.wave.reach * 0.5) / a.wave.speed + BREATH_S * 0.6, a.name).toBeLessThan(a.lasts);
  });
});
