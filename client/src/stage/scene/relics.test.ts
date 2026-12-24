import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { createSolids } from "./meta";
import { MOVERS, moverRows, ridePlace, WHEEL } from "./movers";
import { meetsRelic, relicBox, RELICS, rideOf } from "./relics";
import { turnOn } from "./wheel";

const eye: Vec3 = [94.48, 109.51, -287.82];
const toward = (p: Vec3): Vec3 => {
  const d = p.map((v, k) => v - eye[k]);
  return d.map((v) => v / Math.hypot(...d)) as unknown as Vec3;
};
const moments = Array.from({ length: 24 }, (_, i) => (i * WHEEL.period) / 24);

describe("the qi wheel", () => {
  it("goes round once in a period, sunwise, lowest before the visitor", () => {
    const ride = { ring: WHEEL, start: 0 };
    ridePlace(ride, WHEEL.period).forEach((v, k) => expect(v).toBeCloseTo(ridePlace(ride, 0)[k], 6));
    // From the east (+x) to the south (+z).
    expect(ridePlace(ride, WHEEL.period / 4)[2]).toBeCloseTo(WHEEL.at[2] + WHEEL.radius, 6);
    const lowest = moments.map((t) => ridePlace(ride, t)).reduce((a, b) => (b[1] < a[1] ? b : a));
    expect(Math.hypot(lowest[0] - eye[0], lowest[2] - eye[2])).toBeLessThan(30);
  });

  it("carries a thing's middle to its place, whatever it does by itself", () => {
    for (const name of ["forge-talktuahbank", "forge-dispatchai"]) {
      const m = MOVERS.find((x) => x.name === name)!;
      const ride = m.moves.at(-1) as Extract<(typeof m.moves)[number], { kind: "ride" }>;
      const r = moverRows(m, 31);
      const at = [0, 4, 8].map((k) => r[k] * ride.at[0] + r[k + 1] * ride.at[1] + r[k + 2] * ride.at[2] + r[k + 3]);
      const to = ridePlace(ride, 31);
      expect(Math.hypot(at[0] - to[0], at[2] - to[2])).toBeLessThan(1e-6);
      // It only breathes.
      expect(Math.abs(at[1] - to[1])).toBeLessThan(0.3);
    }
  });

  it("keeps neighbours apart", () => {
    const starts = RELICS.map((r) => rideOf(r).start).sort((a, b) => a - b);
    starts.forEach((s, i) => expect((i + 1 < starts.length ? starts[i + 1] : 1 + starts[0]) - s).toBeGreaterThan(0.07));
  });

  it("runs down within a second and a bit, and starts again", () => {
    let c = { seconds: 10, pace: 1 };
    for (let i = 0; i < 60; i++) c = turnOn(c, 1 / 60, true);
    expect(c.pace).toBe(0);
    expect(c.seconds - 10).toBeLessThan(0.3);
    const stood = c.seconds;
    c = turnOn(c, 1 / 60, true);
    expect(c.seconds).toBe(stood);
    for (let i = 0; i < 240; i++) c = turnOn(c, 1 / 60, false);
    expect(c.pace).toBeGreaterThan(0.95);
    // The clock at rest (reduced motion) moves nothing.
    expect(turnOn(c, 0, false)).toEqual(c);
  });
});

describe("relics under the pointer", () => {
  it("are hit where the wheel has carried them", () => {
    const seen = new Map<string, number>();
    for (const t of moments)
      for (const r of RELICS) {
        const hit = meetsRelic(eye, toward(relicBox(r, t).center), t, new Set([`project:${r.id}`]));
        expect(hit?.id).toBe(`project:${r.id}`);
        // In front of its middle, by no more than half of the largest of them.
        const far = Math.hypot(...relicBox(r, t).center.map((v, k) => v - eye[k]));
        expect(Math.abs(far - hit!.distance)).toBeLessThan(4);
        if (meetsRelic(eye, toward(relicBox(r, t).center), t)?.id === `project:${r.id}`) seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
      }
    // Now and then one passes before another, but each has its middle free most of the time.
    for (const r of RELICS) expect((seen.get(r.id) ?? 0) / moments.length).toBeGreaterThan(0.75);
  });

  it("stand in an upright box that holds them", () => {
    const slips = RELICS.find((r) => r.id === "adapted")!;
    const { size } = relicBox(slips, 0);
    expect(size[1]).toBeGreaterThan(3.9);
    expect(size[1]).toBeLessThan(4.4);
  });

  it("answer the page's ray by the wheel's clock, and nothing stands where they were built", () => {
    const now = { seconds: 0, wheel: 0, frame: 352, moonDir: [0, 1, 0] as Vec3 };
    const rest = { id: "project:adapted", area: "forge", label: "AdaptEd", center: [94.99, 106.59, -335.61] as Vec3, size: [4.8, 3.91, 1.52] as Vec3 };
    const ray = createSolids([rest], null, () => now);
    for (now.wheel of [0, 20, 55]) expect(ray(eye, toward(relicBox(RELICS.find((r) => r.id === "adapted")!, now.wheel).center))?.id).toBe("project:adapted");
    expect(ray(eye, toward(rest.center))).toBeNull();
  });
});
