/**
 * The flight's camera, one copy for both scenes: where the scroll puts it, how it eases there, and the
 * finished view (path, stop framing, free look, field of view). No drawing code: the scene only receives
 * the result. A display frame is stepFlight, then cameraPose, then the picture.
 */
import { fovForAspect, sampleCamera } from "@/lib/sect/camera-path";
import { framingAt, framingFrame, framingSide, framingTable } from "@/lib/sect/framing";
import { clampLook, composeLook, followPath, lookLimits, pathPitch, turnByKeys, turnLevel } from "@/lib/sect/free-look";
import { stepAside } from "@/lib/sect/reading-view";
import { damp } from "@/lib/sect/runtime";
import { easeInOut, nearestStop, uToFrame } from "@/lib/sect/scroll-map";
import { glideAt, SCROLL_DAMP } from "@/lib/sect/snap";
import type { Quat, Vec3 } from "@/lib/sect/types";
import { wake, wakeForRecenter, type SectStore } from "./store";

/** The view a scene draws: a position, a turn, a vertical field of view (degrees). */
export interface ViewPose {
  p: Vec3;
  q: Quat;
  fovY: number;
  /** The picture sits this share of its height higher (portrait screens), 0 elsewhere. */
  shiftY: number;
}

/** The canvas in CSS pixels. */
export interface ViewSize {
  width: number;
  height: number;
}

/**
 * Portrait screens (phones): the image is shifted up by this share of the screen height, so each
 * stop's landmark sits in the upper half, above the panel that covers the bottom (an off-centre
 * view of the same camera: picking and labels follow it).
 */
export const PORTRAIT_SHIFT = 0.2;

/**
 * Moves the flight on by `dt` seconds (`now`: performance.now()): the scroll position the camera shows,
 * its speed, its film frame, and the turn free look adds (held arrow keys, the swing back to the path).
 * An arrival is told after the frame, never inside it. Returns the film frame.
 */
export function stepFlight(store: SectStore, dt: number, now: number): number {
  const { map } = store;
  let frame: number;
  const fl = store.flight;
  if (fl) {
    // A programmatic jump: ease from where the camera was to the destination, then arrive. A snap
    // glide, or a key's step begun while the camera moved (v0 set), carries on the speed the camera
    // had when it began (lib/sect/snap.ts).
    const t = fl.duration > 0 ? (now - fl.t0) / (fl.duration * 1000) : 1;
    if (t >= 1 || store.reducedMotion) {
      store.u = fl.toU;
      store.speed = 0;
      store.flight = null;
      if (fl.onArrive) setTimeout(fl.onArrive, 0);
    } else if (fl.v0 !== undefined) {
      const g = glideAt({ fromU: fl.fromU, toU: fl.toU, v0: fl.v0, duration: fl.duration }, t * fl.duration);
      store.u = g.u;
      store.speed = g.v;
    } else {
      store.u = fl.fromU + (fl.toU - fl.fromU) * easeInOut(t, 1);
      // The derivative of the ease (3t^2 - 2t^3).
      store.speed = ((fl.toU - fl.fromU) * 6 * t * (1 - t)) / fl.duration;
    }
    frame = uToFrame(map, store.u);
  } else if (store.reducedMotion) {
    const stop = nearestStop(map, store.targetU);
    store.u = stop.u;
    store.speed = 0;
    frame = stop.frame;
  } else {
    store.u = damp(store.u, store.targetU, SCROLL_DAMP, dt);
    // The damping's own speed (u' = rate x (target - u)): smooth, unlike a difference of frames.
    store.speed = SCROLL_DAMP * (store.targetU - store.u);
    frame = uToFrame(map, store.u);
  }
  if (store.frameOverride !== null) frame = store.frameOverride;
  store.frame = frame;

  // Free look turns the rendered camera on top of the path's orientation; a new path position
  // (scroll, jump, voice) swings it back. A held left or right arrow turns the view (not while the 3D
  // view is covered).
  if (stepAside(store.aside, dt, store.reducedMotion)) wake(store, 120);
  const look = store.look;
  if (!store.paused && turnByKeys(look, dt)) wake(store, 250);
  const at = { targetU: store.targetU, flight: store.flight ? store.flight.t0 : null, override: store.frameOverride };
  if (followPath(look, at, now / 1000, store.reducedMotion)) wakeForRecenter(store);
  return frame;
}

/**
 * The finished view at the store's frame. It writes one thing back: how far the view may tilt depends on
 * the path's own pitch there, so the free look's limits are set and its turn kept inside them.
 */
export function cameraPose(store: Pick<SectStore, "camera" | "frame" | "look"> & Partial<Pick<SectStore, "aside">>, size: ViewSize): ViewPose {
  const { camera, frame, look } = store;
  // A few stops frame their subject (lib/sect/framing.ts): near the hold the camera takes the
  // film's pose of a few frames earlier (it stands back along the path), easing in and out; on a
  // portrait screen some stand further back (framingTable).
  const table = framingTable(size.width, size.height);
  const s = sampleCamera(camera.frames, framingFrame(camera.holds, frame, table));
  const p: Vec3 = [s.p[0], s.p[1], s.p[2]];
  // And a step to the side at a stop the path passes off its centre line (the gate): along the
  // path camera's own right axis, before any turn.
  const side = framingSide(camera.holds, frame, table);
  if (side !== 0) {
    const [qx, qy, qz, qw] = s.q;
    p[0] += (1 - 2 * (qy * qy + qz * qz)) * side;
    p[1] += 2 * (qx * qy + qz * qw) * side;
    p[2] += 2 * (qx * qz - qy * qw) * side;
  }
  // And turn the view a little to centre their subject, easing in over the frames before the
  // hold and out after it; and while someone reads, to bring it beside the ink (lib/sect/reading-view.ts).
  const f = framingAt(camera.holds, frame, table);
  const framed = composeLook(s.q, { yaw: f.yaw + (store.aside?.yaw ?? 0), pitch: f.pitch });
  // The tilt that keeps the view short of straight up or down depends on the view's own pitch.
  look.limits = lookLimits(framed);
  const c = clampLook(look, look.limits);
  look.yaw = c.yaw;
  look.pitch = c.pitch;
  // Turned to the side or behind, a view that the path tilts up comes down to level (free-look.ts
  // turnLevel): the visitor's own tilt goes on top of that.
  const level = turnLevel(pathPitch(framed), look.yaw);
  const q = composeLook(framed, level === 0 ? look : { yaw: look.yaw, pitch: look.pitch + level });
  const height = Math.max(size.height, 1);
  return {
    p,
    q,
    fovY: fovForAspect(s.fovY, camera.refAspect, size.width / height),
    // Whole pixels, so the shifted picture is not resampled.
    shiftY: size.height > size.width * 1.15 ? Math.round(size.height * PORTRAIT_SHIFT) / height : 0,
  };
}

/** The development readout's one object (rewritten every frame, not reallocated). */
let devScroll: { u: number; targetU: number; frame: number; speed: number; flight: "glide" | "flight" | null; glides: number; t: number } | null = null;

/**
 * Development only, once a drawn frame: the camera's scroll state for checks in the browser, as
 * window.__sectScroll (u, targetU, frame, speed in units per second, the flight under way, snap glides
 * started so far, and performance.now() when it was written).
 */
export function publishFlight(store: SectStore): void {
  if (process.env.NODE_ENV === "production") return;
  devScroll ??= { u: 0, targetU: 0, frame: 0, speed: 0, flight: null, glides: 0, t: 0 };
  devScroll.u = store.u;
  devScroll.targetU = store.targetU;
  devScroll.frame = store.frame;
  devScroll.speed = store.speed;
  devScroll.flight = store.flight ? (store.flight.v0 !== undefined ? "glide" : "flight") : null;
  devScroll.glides = store.glides;
  devScroll.t = performance.now();
  (window as unknown as { __sectScroll?: typeof devScroll }).__sectScroll = devScroll;
}
