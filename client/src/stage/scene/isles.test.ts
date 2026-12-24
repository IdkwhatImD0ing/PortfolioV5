import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Vec3 } from "../gpu/math";
import { momentAt } from "./day";
import { islandPlanes, islandPoint } from "./island";
import { ISLE_FX, ISLES, islePoint, type Isle, type IsleBody } from "./isles";
import { MOVERS } from "./movers";

/** Way to its farthest point, metres under and over its ground (scripts/stage/isles/bodies.mjs). */
const REACH: Record<IsleBody, [half: number, down: number, up: number]> = {
  dawn: [61, 85, 33], brush: [28, 108, 77], court: [122, 130, 60], keep: [108, 150, 74], boat: [78, 46, 23], crescent: [74, 52, 72], eye: [52, 112, 26], peach: [52, 68, 26],
  bowl: [62, 102, 46], block: [34, 88, 15], crumb: [11, 32, 7], shard: [22, 37, 5], leaf: [18, 13, 6],
};
const file = "public/sect/stage/camera.json";
interface Frame { f: number; p: Vec3; q: [number, number, number, number]; fovY: number }
const camera: Frame[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).frames : [];
const there = (f: number) => ISLES.filter((i) => i.frames[0] <= f && f <= i.frames[1]);
/** Whether a direction is in a picture of 16 : 9, with `more` beyond its rim. */
function inPicture(c: Frame, d: readonly number[], more: number): boolean {
  const [x, y, z, w] = c.q;
  const [u, v, t] = [-x, -y, -z];
  const [a, b, e] = [v * d[2] - t * d[1] + w * d[0], t * d[0] - u * d[2] + w * d[1], u * d[1] - v * d[0] + w * d[2]];
  const [r, h, k] = [d[0] + 2 * (v * e - t * b), d[1] + 2 * (t * a - u * e), d[2] + 2 * (u * b - v * a)];
  const tall = Math.tan((c.fovY * Math.PI) / 360) * (1 + more);
  return k < 0 && Math.abs(r / -k) < (tall * 16) / 9 && Math.abs(h / -k) < tall;
}
/**
 * Whether an island stands in the way from the eye to something round in the sky, `wide` (the tangent of half its angle). Of
 * what stands on it only the lower third counts: its crags are narrow and stand to one side.
 */
function covers(i: Isle, eye: Vec3, d: readonly number[], wide: number): boolean {
  const flat = Math.hypot(d[0], d[2]);
  const along = ((i.at[0] - eye[0]) * d[0] + (i.at[2] - eye[2]) * d[2]) / flat;
  if (along < 0) return false;
  const [half, down, up] = REACH[i.body].map((v) => v * i.size + along * wide);
  const beside = Math.abs(((i.at[0] - eye[0]) * d[2] - (i.at[2] - eye[2]) * d[0]) / flat);
  const y = eye[1] + (d[1] / flat) * along - i.at[1];
  return beside < half && y > -down && y < up / 3;
}

describe("the floating islands", () => {
  it("have names of their own and movers that exist", () => {
    expect(new Set(ISLES.map((i) => i.name)).size).toBe(ISLES.length);
    for (const i of ISLES) if (i.mover) expect(MOVERS.some((m) => m.name === i.mover), i.name).toBe(true);
  });

  it("stand still where water or cloud hangs on them: effects do not follow movers", () => {
    for (const i of ISLES) if (i.fall || i.rag) expect(i.mover, i.name).toBeUndefined();
  });

  it("let their water go long before it could reach the sea of cloud", () => {
    for (const e of ISLE_FX) if (e.kind === "fall") {
      expect(e.free).toBe(true);
      expect(e.foot[1]).toBeGreaterThan(60);
      expect(e.foot[1]).toBeLessThan(e.at[1] - 25);
    }
  });

  it("turn and grow round the middle of their ground", () => {
    const i = { at: [10, 100, -20] as Vec3, yaw: 90, size: 2 };
    expect(islePoint(i, 0, 0, 0)).toEqual([10, 100, -20]);
    islePoint(i, 3, 5, 0).forEach((v, k) => expect(v).toBeCloseTo([10, 110, -26][k], 6));
  });

  it("never come nearer than 25 metres to the eye", () => {
    for (const c of camera) for (const i of there(c.f)) {
      const [half, down, up] = REACH[i.body].map((v) => v * i.size);
      const level = Math.max(i.at[1] - down - c.p[1], c.p[1] - i.at[1] - up, 0);
      expect(Math.hypot(Math.max(Math.hypot(i.at[0] - c.p[0], i.at[2] - c.p[2]) - half, 0), level), `${i.name} at ${c.f}`).toBeGreaterThan(25);
    }
  });

  it("leave the sun free where it rises and sets in the picture, and the moon", () => {
    for (const c of camera) {
      const m = momentAt(c.f);
      const sun = (c.f >= 180 && c.f <= 217) || (c.f >= 1190 && c.f <= 1215);
      const d = sun ? m.sunDir : c.f >= 1500 ? m.moonDir : null;
      if (!d || !inPicture(c, d, -0.03)) continue;
      for (const i of there(c.f)) expect(covers(i, c.p, d, sun ? 0.035 : 0.07), `${i.name} at ${c.f}`).toBe(false);
    }
  });
});

describe("the Ice-Fire Island", () => {
  it("took its picture along when it rose", () => {
    for (const side of ["left", "right"] as const) {
      const [u, v] = islandPlanes(side);
      const on = (plane: number[], p: number[]) => plane[0] * p[0] + plane[1] * p[1] + plane[2] * p[2] + plane[3];
      const [a, b] = [islandPoint(-40, 60, 220), islandPoint(-40, 60, 250)];
      // Straight up on the mountain is straight up in its picture.
      expect(on(u, a)).toBeCloseTo(on(u, b), 9);
      expect(on(v, b) - on(v, a)).toBeCloseTo((30 * Math.cos((36 * Math.PI) / 180)) / 300, 9);
      // Height nought right under the crater lies as high in the picture as its box says.
      expect(on(v, islandPoint(0, 0, 0))).toBeCloseTo(38 / 300, 9);
    }
  });
});
