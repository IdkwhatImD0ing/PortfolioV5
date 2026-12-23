import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { FALL, POND, stopOf } from "./layout";
import { poked, strokedCloud } from "./poke";

const to = (eye: Vec3, p: Vec3): Vec3 => {
  const d = p.map((v, k) => v - eye[k]);
  return d.map((v) => v / Math.hypot(...d)) as Vec3;
};
const nameAt = (eye: Vec3, p: Vec3, solid: number, frame: number) => {
  const hit = poked(eye, to(eye, p), solid, frame);
  return "water" in hit ? "water" : hit.name;
};

describe("a click that no hotspot took", () => {
  const pond = POND.center as Vec3;
  const overPond: Vec3 = [pond[0], pond[1] + 6, pond[2] + 14];
  it("rings open water, but not water behind a wall", () => {
    expect(nameAt(overPond, pond, Infinity, 217)).toBe("water");
    expect(nameAt(overPond, pond, 3, 217)).toBe("CLAP");
  });
  it("parts a fall, whether the rock behind it is told or not", () => {
    const eye: Vec3 = [150, 265, -1290];
    const middle = FALL.lip.map((v, k) => (v + FALL.pool[k]) / 2) as Vec3;
    expect(nameAt(eye, middle, Infinity, 1380)).toBe("FALL");
    expect(nameAt(eye, middle, 5, 1380)).toBe("CLAP");
  });
  it("sends a lantern into the night sky over the summit, and nowhere else", () => {
    const eye: Vec3 = [-18.3, 328.4, -1426.6];
    const up: Vec3 = [eye[0], eye[1] + 40, eye[2] - 100];
    expect(nameAt(eye, up, Infinity, 1647)).toBe("LANTERN");
    expect(nameAt(eye, up, 30, 1647)).toBe("CLAP");
    expect(nameAt(eye, up, Infinity, 700)).toBe("CLAP");
  });
  it("wakes the formation by its floor and its stones", () => {
    const F = stopOf("formation").at;
    const eye: Vec3 = [F[0], F[1] + 20, F[2] + 70];
    expect(nameAt(eye, F as Vec3, Math.hypot(20, 70), 1208)).toBe("ARRAY");
  });
  it("sinks a hollow into the sea of cloud, which a hand on the jade leaves alone", () => {
    const eye: Vec3 = [-100, 222, -1005];
    const through = to(eye, [-130, 217, -1034.5]);
    const hit = poked(eye, through, Infinity, 1091);
    if ("water" in hit) throw new Error("there is no water there");
    expect(hit.name).toBe("CLOUD");
    expect(strokedCloud(eye, through, Infinity, 1091)).toBeNull();
    expect(strokedCloud(eye, to(eye, [-60, 215, -1034.5]), Infinity, 1091)).not.toBeNull();
  });
});
