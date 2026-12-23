import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseCameraData } from "@/lib/sect/parse";
import { buildScrollMap, frameToU } from "@/lib/sect/scroll-map";
import { createDrawClock, createPace, drawStep, IDLE_DIM_FPS, IDLE_FPS, IDLE_VEILED_FPS, type DrawClock } from "./draw-rule";
import { createStore, wake, wakeHover, type SectStore } from "./store";

const camera = parseCameraData(JSON.parse(readFileSync(path.resolve(__dirname, "../../../../public/sect/full/camera.json"), "utf8")));
const map = buildScrollMap(camera.startFrame, camera.frameEnd, camera.holds);

describe("createPace", () => {
  /** The cap after `seconds` on a screen of `hz`, with pictures of `ms` card time. */
  const after = (hz: number, ms: number, seconds = 1, pace = createPace(), from = 0) => {
    let cap = 0;
    for (let i = 0; i < hz * seconds; i++) cap = pace(from + (i * 1000) / hz, ms);
    return cap;
  };
  it("leaves an ordinary screen alone", () => {
    for (const hz of [60, 75, 120, 144, 165]) expect(after(hz, 3)).toBe(0);
  });
  it("draws every third frame of a 360 Hz screen, and fewer when the card needs longer", () => {
    expect(after(360, 5)).toBeCloseTo(120, 0);
    expect(after(240, 5)).toBeCloseTo(120, 0);
    expect(after(360, 7.5)).toBeCloseTo(90, 0);
    expect(after(144, 8)).toBeCloseTo(72, 0);
  });
  it("never skips below about 60: a slow card draws smaller instead", () => {
    expect(after(60, 30)).toBe(0);
    expect(after(360, 40)).toBeGreaterThanOrEqual(59);
  });
  it("slows down at once and quickens only after a calm while", () => {
    const pace = createPace();
    expect(after(360, 7.5, 1, pace)).toBeCloseTo(90, 0);
    expect(after(360, 3, 0.5, pace, 1000)).toBeCloseTo(90, 0);
    expect(after(360, 3, 3, pace, 1500)).toBeCloseTo(120, 0);
  });
});

describe("drawStep", () => {
  let store: SectStore;
  let clock: DrawClock;
  beforeEach(() => {
    vi.useFakeTimers({ now: 100_000 });
    store = createStore(map, camera, frameToU(map, 93), null, false);
    clock = createDrawClock(store, performance.now());
  });
  afterEach(() => void vi.useRealTimers());
  /** What `seconds` of a 60 Hz screen draws. */
  const run = (seconds: number, o: { maxFps?: number; veiled?: boolean; input?: boolean; easy?: boolean } = {}) => {
    const n = { full: 0, capped: 0, idle: 0 };
    for (let i = 0; i < seconds * 60; i++) {
      vi.advanceTimersByTime(1000 / 60);
      const now = performance.now();
      if (o.input) clock.lastInput = now;
      const s = drawStep(clock, store, now, { maxFps: o.maxFps ?? 0, veiled: o.veiled ?? false, easy: o.easy });
      if (s) n[s]++;
    }
    return n;
  };

  it("draws every display frame while the camera moves or something wakes it", () => {
    store.targetU += 30;
    expect(run(1).full).toBe(60);
    store.targetU = store.u;
    wake(store, 500);
    expect(run(0.4).full).toBe(24);
  });

  it("idles at 30 a second, 20 after a while with no input, 10 behind the loading screen, 2 with reduced motion", () => {
    expect(run(2, { input: true }).idle).toBeCloseTo(2 * IDLE_FPS, -1);
    expect(run(2, { veiled: true, input: true }).idle).toBeCloseTo(2 * IDLE_VEILED_FPS, -1);
    vi.advanceTimersByTime(30_000);
    expect(run(2).idle).toBeCloseTo(2 * IDLE_DIM_FPS, -1);
    store.reducedMotion = true;
    expect(run(4).idle).toBe(8);
  });

  it("idles at the full 60 where the card has time to spare, 30 after a while", () => {
    expect(run(2, { input: true, easy: true }).idle).toBeGreaterThan(115);
    vi.advanceTimersByTime(30_000);
    expect(run(2, { easy: true }).idle).toBeCloseTo(2 * IDLE_FPS, -1);
  });

  it("goes on beside a reader that leaves part of the picture clear", () => {
    store.modal = true;
    expect(drawStep(clock, store, 100_000, { maxFps: 0, veiled: false })).toBeNull();
    store.reading = true;
    expect(drawStep(clock, store, 100_100, { maxFps: 0, veiled: false })).toBe("idle");
  });
  it("draws nothing under a reader, unless a highlight wakes it", () => {
    store.modal = true;
    expect(run(2)).toEqual({ full: 0, capped: 0, idle: 0 });
    wake(store, 400);
    expect(run(0.3).full).toBeGreaterThan(15);
    // The highlight itself: its fade at the full rate, then nothing (no pulse under a reader).
    vi.advanceTimersByTime(1000);
    store.focused = "mirror-pond";
    const n = run(2);
    expect(n.full).toBeGreaterThan(10);
    expect(n.full).toBeLessThan(25);
    expect(n.idle).toBe(0);
  });

  it("draws nothing while the page view covers the flight, whatever moves", () => {
    store.paused = true;
    store.targetU += 100;
    wake(store, 5000);
    expect(run(1)).toEqual({ full: 0, capped: 0, idle: 0 });
  });

  it("keeps the pointer's pick at the idle rate, never a full one", () => {
    store.reducedMotion = true;
    wakeHover(store, 1100);
    const n = run(1);
    expect(n.full).toBe(0);
    expect(n.idle).toBeCloseTo(IDLE_FPS, -1);
  });

  it("holds a render-rate cap while moving", () => {
    store.targetU += 30;
    const n = run(1, { maxFps: 30 });
    expect(n.full).toBe(0);
    expect(n.capped).toBeCloseTo(30, -1);
  });
});
