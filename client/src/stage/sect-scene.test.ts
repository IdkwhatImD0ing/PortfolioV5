import { describe, expect, it } from "vitest";
import type { HotspotInfo, Quat, Vec3 } from "@/lib/sect/types";
import type { Collision, SolidHit } from "@/lib/sect/collision";
import { momentAt } from "./scene/day";
import { BIRDS, createSolids, moonDisc } from "./scene/meta";
import { drawSize, isCut, TIER_LOOKS } from "./sect-scene";

describe("drawSize", () => {
  it("uses the screen's own pixels up to the tier's budget, and keeps the shape", () => {
    expect(drawSize(1600, 900, 1, 1, TIER_LOOKS.high, 1)).toEqual([1600, 900]);
    expect(drawSize(2048, 1152, 1, 1.25, TIER_LOOKS.high, 1)).toEqual([2560, 1440]);
    const [w, h] = drawSize(3840, 2160, 1, 1, TIER_LOOKS.high, 1);
    expect(w * h).toBeLessThanOrEqual(TIER_LOOKS.high.maxPixels * 1.001);
    expect(w / h).toBeCloseTo(16 / 9, 2);
  });

  it("gives a phone more than one pixel a CSS pixel, and a taller canvas for the lifted picture", () => {
    const [w, h] = drawSize(390, 844, 1.4, 3, TIER_LOOKS.low, 1);
    expect(w).toBeGreaterThan(390 * 1.5);
    expect(h / w).toBeCloseTo((844 * 1.4) / 390, 2);
  });

  it("shrinks by the ladder's step", () => {
    expect(drawSize(1600, 900, 1, 1, TIER_LOOKS.high, 0.6)).toEqual([960, 540]);
  });
});

describe("isCut", () => {
  const at = (p: Vec3, frame = 100, q: Quat = [0, 0, 0, 1]) => ({ p, q, frame });
  const yaw = (deg: number): Quat => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)];

  it("is a jump to another place, or a turn no hand makes", () => {
    expect(isCut(at([0, 0, 0]), at([0, 0, 90]))).toBe(true);
    expect(isCut(at([0, 0, 0]), at([1, 0, 0], 300))).toBe(true);
    expect(isCut(at([0, 0, 0]), at([0, 0, 0], 100, yaw(90)))).toBe(true);
  });

  it("is not a flight, however fast, nor a drag", () => {
    expect(isCut(at([0, 0, 0]), at([6, 1, 9], 112))).toBe(false);
    expect(isCut(at([0, 0, 0]), at([0, 0, 0], 100, yaw(12)))).toBe(false);
    // The same turn written with the other sign.
    expect(isCut(at([0, 0, 0]), at([0, 0, 0], 100, [0, 0, 0, -1]))).toBe(false);
  });
});

describe("createSolids", () => {
  const spot = (id: string, center: Vec3, size: Vec3): HotspotInfo => ({ id, label: id, center, size });
  const spots = [spot("gate", [0, 5, -20], [20, 10, 4]), spot("hall", [0, 5, -60], [30, 20, 20]), spot("hall-bell", [0, 5, -60], [4, 4, 4])];
  const solid = (hit: SolidHit | null, ids: string[]) => ({ ids, raycast: () => hit }) as unknown as Collision;
  const ahead: [Vec3, Vec3] = [[0, 5, 0], [0, 0, -1]];

  it("goes by the boxes until the shapes are there", () => {
    expect(createSolids(spots, null)(...ahead)).toEqual({ id: "gate", distance: 18 });
    expect(createSolids(spots, null)([0, 5, 0], [0, 1, 0])).toBeNull();
  });

  it("lets a ray through the open bay of a landmark that has its shape, to what stands behind", () => {
    // Of boxes one in the other, the inner one.
    expect(createSolids(spots, solid(null, ["gate"]))(...ahead)).toEqual({ id: "hall-bell", distance: 58 });
    expect(createSolids(spots, solid({ id: "gate", distance: 19 }, ["gate"]))(...ahead)).toEqual({ id: "gate", distance: 19 });
  });

  it("hides a box behind solid rock, and not one whose own rock is hit inside it", () => {
    expect(createSolids([spots[1]], solid({ id: null, distance: 30 }, []))(...ahead)).toEqual({ id: null, distance: 30 });
    expect(createSolids([spots[1]], solid({ id: null, distance: 55 }, []))(...ahead)).toEqual({ id: "hall", distance: 50 });
  });
});

describe("the hotspots that are birds", () => {
  const spots: HotspotInfo[] = [{ id: "abode-cranes", area: "abode", label: "Cranes", center: [186.9, 279.3, -1335.4], size: [6.6, 5.5, 12.4] }];
  const now = { seconds: 0, wheel: 0, frame: 1380, moonDir: [0, 0.3, -0.954] as Vec3 };
  const eye: Vec3 = [150, 270, -1280];
  const toward = (p: Vec3): Vec3 => {
    const d = p.map((v, k) => v - eye[k]);
    return d.map((v) => v / Math.hypot(...d)) as unknown as Vec3;
  };
  const ray = createSolids(spots, null, () => now);

  it("is hit where a bird is now, and not where its box stands", () => {
    for (const seconds of [0, 9]) {
      now.seconds = seconds;
      const [bird] = BIRDS["abode-cranes"](eye, now);
      expect(ray(eye, toward(bird.at))?.id).toBe("abode-cranes");
    }
    expect(ray(eye, toward(spots[0].center))).toBeNull();
  });

  it("has the summit's two cranes only over the end of the flight", () => {
    expect(BIRDS["summit-cranes"](eye, now)).toHaveLength(0);
    expect(BIRDS["summit-cranes"](eye, { ...now, frame: 1647 })).toHaveLength(2);
  });
});

describe("moonDisc", () => {
  it("stands where the scene draws the moon, seen from the camera", () => {
    const m = momentAt(1647);
    const eye: Vec3 = [10, 200, -900];
    const d = moonDisc(m, eye);
    const to = d.position.map((v, k) => v - eye[k]);
    const l = Math.hypot(...to);
    to.forEach((v, k) => expect(v / l).toBeCloseTo(m.moonDir[k], 6));
    expect(d.radius / l).toBeCloseTo(Math.tan(m.moonRadius), 3);
  });
});
