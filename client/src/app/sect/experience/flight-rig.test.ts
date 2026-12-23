import { readFileSync } from "node:fs";
import path from "node:path";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectPoint, rayThrough } from "@/lib/sect/coords";
import { parseCameraData } from "@/lib/sect/parse";
import { buildScrollMap, FLIGHT_SCROLL, frameToU } from "@/lib/sect/scroll-map";
import type { Vec3 } from "@/lib/sect/types";
import { cameraPose, PORTRAIT_SHIFT, stepFlight } from "./flight-rig";
import { createStore, type SectStore } from "./store";

const camera = parseCameraData(JSON.parse(readFileSync(path.resolve(__dirname, "../../../../public/sect/full/camera.json"), "utf8")));
const map = buildScrollMap(camera.startFrame, camera.frameEnd, camera.holds, FLIGHT_SCROLL);
const WIDE = { width: 1600, height: 900 };
const PHONE = { width: 390, height: 844 };

const at = (frame: number, reduced = false): SectStore => createStore(map, camera, frameToU(map, frame), null, reduced);
/** The view with the camera at rest at a film frame. */
function poseAt(frame: number, size = WIDE) {
  const s = at(frame);
  stepFlight(s, 1 / 60, 0);
  return cameraPose(s, size);
}

describe("cameraPose", () => {
  it.each([
    [27, 2.61, 18.1, 176.83],
    [93, 0.04, 49.81, 59.77],
    [144, -9.72, 62.63, -13.19],
    [217, -71.14, 89.25, -127.76],
  ])("stands where the flight has always stood at frame %i", (frame, x, y, z) => {
    const pose = poseAt(frame);
    expect(pose.p[0]).toBeCloseTo(x, 1);
    expect(pose.p[1]).toBeCloseTo(y, 1);
    expect(pose.p[2]).toBeCloseTo(z, 1);
    expect(pose.fovY).toBeCloseTo(35.1, 1);
    expect(pose.shiftY).toBe(0);
  });

  it("widens the lens and lifts the picture on a portrait screen", () => {
    const pose = poseAt(93, PHONE);
    expect(pose.fovY).toBeGreaterThan(60);
    expect(pose.shiftY).toBeCloseTo(PORTRAIT_SHIFT, 2);
    // Whole pixels.
    expect(pose.shiftY * PHONE.height).toBeCloseTo(Math.round(PHONE.height * PORTRAIT_SHIFT), 9);
  });

  it("keeps a turn inside the tilt the path allows there, and gives the turned view", () => {
    const s = at(93);
    stepFlight(s, 1 / 60, 0);
    const straight = cameraPose(s, WIDE);
    s.look.yaw = 0.5;
    s.look.pitch = 3;
    const turned = cameraPose(s, WIDE);
    expect(s.look.pitch).toBeLessThan(1.6);
    expect(s.look.pitch).toBe(s.look.limits.maxPitch);
    expect(turned.p).toEqual(straight.p);
    expect(turned.q).not.toEqual(straight.q);
  });

  it.each([
    ["wide", WIDE],
    ["portrait", PHONE],
  ])("projects a point where three's camera does, and back (%s)", (_, size) => {
    const pose = poseAt(150, size);
    const aspect = size.width / size.height;
    const cam = new PerspectiveCamera(pose.fovY, aspect, 0.5, 9000);
    cam.position.set(...pose.p);
    cam.quaternion.set(...pose.q);
    const shift = Math.round(pose.shiftY * size.height);
    if (shift > 0) cam.setViewOffset(size.width, size.height, 0, shift, size.width, size.height);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    for (const x of [[-20, 60, -90], [-60, 70, -120], [5, 80, -200]] as Vec3[]) {
      const want = new Vector3(...x).project(cam);
      const got = projectPoint(pose.p, pose.q, pose.fovY, aspect, x, pose.shiftY);
      expect(got.ndc[0]).toBeCloseTo(want.x, 5);
      expect(got.ndc[1]).toBeCloseTo(want.y, 5);
      const dir = rayThrough(pose.q, pose.fovY, aspect, got.ndc, pose.shiftY);
      const to = x.map((v, k) => v - pose.p[k]);
      const l = Math.hypot(...to);
      dir.forEach((d, k) => expect(d).toBeCloseTo(to[k] / l, 9));
    }
  });
});

describe("stepFlight", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("eases toward the scroll position, the same way at any frame rate, and reports its speed", () => {
    const a = at(93);
    const b = at(93);
    a.targetU = b.targetU = a.u + 60;
    for (let i = 0; i < 30; i++) stepFlight(a, 1 / 60, i * 16.7);
    for (let i = 0; i < 60; i++) stepFlight(b, 1 / 120, i * 8.3);
    expect(a.u).toBeCloseTo(b.u, 6);
    expect(a.u).toBeGreaterThan(frameToU(map, 93));
    expect(a.speed).toBeGreaterThan(0);
    expect(a.frame).toBeGreaterThan(93);
  });

  it("ends a jump exactly on its stop and tells it after the frame, once", () => {
    const s = at(93);
    const onArrive = vi.fn();
    const toU = frameToU(map, 217);
    s.targetU = toU;
    s.flight = { fromU: s.u, toU, t0: 1000, duration: 2, toFrame: 217, onArrive };
    stepFlight(s, 1 / 60, 2000);
    expect(s.u).toBeGreaterThan(s.flight!.fromU);
    expect(s.u).toBeLessThan(toU);
    stepFlight(s, 1 / 60, 3001);
    expect(s.u).toBe(toU);
    expect(s.speed).toBe(0);
    expect(s.flight).toBeNull();
    expect(onArrive).not.toHaveBeenCalled();
    vi.runAllTimers();
    stepFlight(s, 1 / 60, 3020);
    vi.runAllTimers();
    expect(onArrive).toHaveBeenCalledTimes(1);
  });

  it("with reduced motion shows the nearest stop at once, and lands a jump at once", () => {
    const s = at(93, true);
    s.targetU = frameToU(map, 210);
    expect(stepFlight(s, 1 / 60, 0)).toBe(217);
    s.flight = { fromU: s.u, toU: frameToU(map, 93), t0: 0, duration: 3, toFrame: 93 };
    expect(stepFlight(s, 1 / 60, 10)).toBeCloseTo(93, 6);
    expect(s.flight).toBeNull();
  });

  it("holds a ?frame= view whatever the scroll says", () => {
    const s = createStore(map, camera, frameToU(map, 144), 144.5, false);
    expect(stepFlight(s, 1 / 60, 0)).toBe(144.5);
  });

  it("swings a turned view back when the scroll moves on, not while an arrow key holds it", () => {
    const s = at(93);
    stepFlight(s, 1 / 60, 0);
    s.look.yaw = 1;
    stepFlight(s, 1 / 60, 16);
    expect(s.look.yaw).toBe(1);
    s.look.keys.left = true;
    s.targetU += 20;
    stepFlight(s, 1 / 60, 33);
    expect(s.look.yaw).toBeGreaterThan(1);
    s.look.keys.left = false;
    s.targetU += 20;
    for (let t = 50; t < 3000; t += 16) stepFlight(s, 1 / 60, t);
    expect(s.look.yaw).toBe(0);
  });
});
