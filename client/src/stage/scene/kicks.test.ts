import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { Touches } from "../wgsl/touch";
import { ANSWERS, type AnswerName } from "./answers";
import { FORGE_FIRE, FX } from "./fx";
import { brushed, calledRing, flare, fxKick, kickOf, lampKick, logSwing, pushOf, ringTurn, rowUnder, slipKick } from "./kicks";
import { stopOf, stopPoint } from "./layout";
import { MOVERS, moverRows, type Rows } from "./movers";
import { turnOn } from "./wheel";

/** Before the row of slips, and the way from there to a place. */
const EYE: Vec3 = [-100, 222, -1005];
const to = (eye: Vec3, p: Vec3): Vec3 => {
  const d = p.map((v, k) => v - eye[k]);
  return d.map((v) => v / Math.hypot(...d)) as Vec3;
};
const KICKED = MOVERS.filter((m) => /^(mission-|scroll-slip|library-spiral|abode-)/.test(m.name));
const ANSWER: [RegExp, AnswerName][] = [[/^mission/, "BELL"], [/^scroll/, "CHIMES"], [/^library/, "BOOKS"], [/^abode/, "CRANE"]];
const nameOf = (mover: string) => ANSWER.find(([r]) => r.test(mover))![1];
const put = (m: Rows, p: Vec3) => [0, 4, 8].map((r) => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
/** A point of the thing about a wing's or a slip's length off its hook, so that a turn shows. */
const spot = (name: string): Vec3 => {
  const first = MOVERS.find((m) => m.name === name)!.moves.find((v) => v.kind !== "drift");
  const at = first && "at" in first ? first.at : ([-124.4, 149.4, -644] as Vec3);
  return [at[0] + 0.6, at[1] - 2, at[2] + 0.4];
};
const placed = (name: string, t: Touches, second: number) => {
  const m = MOVERS.find((x) => x.name === name)!;
  const p = put(moverRows(m, second), spot(name)) as Vec3;
  const hands = t.hands(second);
  const kick = hands && kickOf(m, hands);
  return { still: p, moved: kick ? (put(kick, p) as Vec3) : p };
};

describe("what a tap does to things that move by themselves", () => {
  it.each(KICKED.map((m) => m.name))("moves %s without a jump and lets it find its place again", (name) => {
    const kind = nameOf(name);
    const { lasts, wait = 0 } = ANSWERS.find((a) => a.name === kind)!;
    const t = new Touches();
    const at: Vec3 = kind === "CHIMES" ? [-130, 218, -1033] : [0, 0, 0];
    t.tap(kind, at, 10);
    let [last, most, far] = [placed(name, t, 10), 0, 0];
    for (let s = 10; s < 10 + wait + lasts + 0.5; s += 1 / 60) {
      const p = placed(name, t, s);
      const off = [0, 1, 2].map((k) => p.moved[k] - p.still[k]);
      const was = [0, 1, 2].map((k) => last.moved[k] - last.still[k]);
      most = Math.max(most, Math.hypot(...off));
      // Never faster than a bird: a jump would be hundreds of metres a second.
      far = Math.max(far, Math.hypot(...off.map((v, k) => v - was[k])) * 60);
      last = p;
    }
    expect(most).toBeGreaterThan(0.05);
    expect(far).toBeLessThan(name.startsWith("library") ? 60 : 16);
    const end = placed(name, t, 10 + wait + lasts - 1 / 60);
    expect(Math.hypot(...[0, 1, 2].map((k) => end.moved[k] - end.still[k]))).toBeLessThan(0.02);
  });
  it("draws the log back before it strikes", () => {
    expect(logSwing(-0.6)).toBe(0);
    expect(logSwing(-0.2)).toBeLessThan(-20);
    expect(logSwing(-1e-6)).toBeCloseTo(logSwing(1e-6), 2);
    expect(logSwing(0)).toBeGreaterThan(5);
    expect(Math.abs(logSwing(7.99))).toBeLessThan(0.05);
  });
  it("runs along the slips from where they were touched", () => {
    const t = new Touches();
    t.tap("CHIMES", [-137.7, 218, -1027], 0);
    const hands = t.hands(0.5)!;
    expect(slipKick([-137.707, 222.6, -1027.017], hands).turn).not.toBe(0);
    expect(slipKick([-122.397, 222.6, -1041.244], hands).turn).toBe(0);
  });
  it("is one sheet to the pointer, gaps and all", () => {
    expect(rowUnder(EYE, to(EYE, [-130, 217, -1034.5]))!.at[1]).toBeCloseTo(217, 0);
    expect(rowUnder(EYE, to(EYE, [-130, 230, -1034.5]))).toBeNull();
    expect(rowUnder(EYE, to(EYE, [-150, 217, -1015]))).toBeNull();
    expect(rowUnder(EYE, to(EYE, [-60, 217, -980]))).toBeNull();
  });
  it("feels the pointer go by, slip by slip", () => {
    const t = new Touches();
    for (let i = 0; i <= 12; i++) t.breathe(EYE, to(EYE, [-137.7 + i * 0.7325, 218, -1027.0 - i * 0.6807]), i * 0.1);
    const { strokes, seconds } = t.hands(1.4)!;
    const hooks = MOVERS.filter((m) => /^scroll-slip-[2-6]$/.test(m.name)).map((m) => (m.moves[0] as { at: Vec3 }).at);
    const since = hooks.map((h) => Math.max(...strokes.map((s) => brushed(h, s, seconds)?.since ?? -1)));
    expect(since.every((s) => s >= 0)).toBe(true);
    for (let i = 1; i < since.length; i++) expect(since[i]).toBeLessThanOrEqual(since[i - 1]);
    // Over their heads it touches none.
    const over = new Touches();
    for (let i = 0; i <= 12; i++) over.breathe(EYE, to(EYE, [-137.7 + i * 0.7325, 227, -1027.0 - i * 0.6807]), i * 0.1);
    expect(hooks.every((h) => over.hands(1.4)!.strokes.every((s) => !brushed(h, s, 1.4)))).toBe(true);
  });
});

describe("a stroke along the jade", () => {
  /** Seconds the hand takes from end to end. */
  it.each([0.5, 1.3, 4])("never moves a slip by a jump (%s s)", (long) => {
    const t = new Touches();
    const last = new Map<string, number>();
    let [most, far, told] = [0, 0, -1];
    for (let s = 0; s < long + 2.7; s += 1 / 60) {
      // The page tells of the pointer at most every 60 ms.
      if (s < long && s - told >= 0.06) {
        told = s;
        t.breathe(EYE, to(EYE, [-137.9 + (15.7 * s) / long, 218, -1026.8 - (14.6 * s) / long]), s);
      }
      t.rows(s);
      const hands = t.hands(s);
      for (const m of MOVERS.filter((x) => x.name.startsWith("scroll-slip-"))) {
        const { turn } = hands ? slipKick((m.moves[0] as { at: Vec3 }).at, hands) : { turn: 0 };
        far = Math.max(far, Math.abs(turn - (last.get(m.name) ?? 0)));
        most = Math.max(most, Math.abs(turn));
        last.set(m.name, turn);
      }
    }
    expect(most).toBeGreaterThan(long > 2 ? 6 : 12);
    // A slip struck hard turns about four degrees from picture to picture at its fastest.
    expect(far).toBeLessThan(5);
    for (const turn of last.values()) expect(Math.abs(turn)).toBeLessThan(0.01);
  });
});

describe("fire, lamps and the wheel", () => {
  it("lets the fire roar up at once and sink again", () => {
    expect(flare(0)).toBe(0);
    expect(flare(0.5)).toBeGreaterThan(0.8);
    expect(flare(5.9)).toBe(0);
  });
  it("starts at the melt in the ding", () => expect(ANSWERS.find((a) => a.name === "FIRE")!.from).toEqual(FORGE_FIRE));
  it("lights only the lamps that belong to what was tapped", () => {
    const t = new Touches();
    t.tap("FIRE", [0, 0, 0], 0);
    const hands = t.hands(0.6)!;
    expect(lampKick([FORGE_FIRE[0], FORGE_FIRE[1] + 2, FORGE_FIRE[2]], hands)).toBeGreaterThan(1.6);
    expect(lampKick([0, 45, 0], hands)).toBe(1);
    expect(lampKick([196, 262, -1360], hands)).toBe(1);
    expect(FX.filter((e) => fxKick(e, hands)[0] > 0).every((e) => Math.hypot(e.at[0] - FORGE_FIRE[0], e.at[2] - FORGE_FIRE[2]) < 60)).toBe(true);
  });
  it("gives the wheel a push that runs down again", () => {
    const t = new Touches();
    t.tap("FIRE", [0, 0, 0], 0);
    let c = { seconds: 0, pace: 1 };
    let fastest = 0;
    for (let i = 1; i <= 60 * 14; i++) {
      c = turnOn(c, 1 / 60, false, pushOf(t.hands(i / 60)));
      fastest = Math.max(fastest, c.pace);
    }
    expect(fastest).toBeGreaterThan(4);
    expect(c.pace).toBe(1);
    expect(c.seconds).toBeGreaterThan(20);
    expect(c.seconds).toBeLessThan(45);
  });
  it("sends the formation's light both ways round from the station that was touched", () => {
    const F = stopOf("formation");
    const station = (k: number) => stopPoint(F, 29 * Math.cos(((22.5 + 45 * k) * Math.PI) / 180), 29 * Math.sin(((22.5 + 45 * k) * Math.PI) / 180));
    for (let k = 0; k < 8; k++) expect(ringTurn(station(k)) % 8).toBeCloseTo(k, 4);
    const tap = { age: 1, at: station(3), turn: 0 };
    expect(calledRing(tap, 3)).toBeCloseTo(1);
    expect(calledRing(tap, 2)).toBeCloseTo(calledRing(tap, 4));
    expect(calledRing(tap, 7)).toBeLessThan(0);
    expect(calledRing({ age: 1, at: station(0), turn: 0 }, 7.99)).toBeCloseTo(1, 1);
  });
});
