/**
 * What is under the pointer, one copy for both scenes: hotspots, small far items, the moon and the Jin
 * Yong references, the place of a hotspot's label, and how strongly a hotspot glows. Plain numbers in and
 * out. The scene only answers two questions about a world ray (PickScene); hotspot-pointer.ts has the
 * events.
 */
import { projectPoint, rayThrough, type Projection } from "@/lib/sect/coords";
import { loreUnderPointer, type LoreId } from "@/lib/sect/lore";
import type { PickBox } from "@/lib/sect/pick";
import type { LoreBox, Vec3 } from "@/lib/sect/types";
import type { ViewPose, ViewSize } from "./flight-rig";
import type { SectStore } from "./store";

/** Hotspot id of the moon over the summit (drawn in the sky, not a thing with a box). */
export const MOON_HOTSPOT = "moon";

/**
 * A pointer this close (CSS px) to an item's centre picks it when the ray misses everything: a
 * 1 m artifact or a tea table 70 m away is a few pixels wide.
 */
export const NEAR_ITEM_PX = 26;

/** A point nearer the camera than this (m) has no place on screen. */
const NEAR_M = 0.5;

export interface PickHit {
  id: string;
  /** Metres along the ray. */
  distance: number;
  /** Where it was hit. The label sits above it, not above the middle of a pair. */
  point: Vec3;
}

/** What picking asks of a scene. Directions are unit vectors. */
export interface PickScene {
  /** The nearest hotspot on the ray. `clicked`: a real press, worth an exact answer. */
  hotspot(origin: Vec3, dir: Vec3, clicked: boolean): PickHit | null;
  /** Something solid that is no hotspot lies nearer than `distance` on the ray. */
  hidden(origin: Vec3, dir: Vec3, distance: number): boolean;
  /** The boxes of the hotspots drawn now. */
  boxes(): Iterable<PickBox>;
}

export interface PickView {
  pose: ViewPose;
  size: ViewSize;
}

export interface MoonDisc {
  position: Vec3;
  radius: number;
}

function project(v: PickView, x: Vec3): Projection {
  return projectPoint(v.pose.p, v.pose.q, v.pose.fovY, v.size.width / Math.max(v.size.height, 1), x, v.pose.shiftY);
}

/** The world ray through a point of the canvas (normalised device coordinates). */
export function pointerRay(v: PickView, ndc: readonly [number, number]): { origin: Vec3; dir: Vec3 } {
  return { origin: v.pose.p, dir: rayThrough(v.pose.q, v.pose.fovY, v.size.width / Math.max(v.size.height, 1), ndc, v.pose.shiftY) };
}

/** The item nearest the pointer on screen within NEAR_ITEM_PX, when nothing is in the way. */
function nearItem(scene: PickScene, v: PickView, ndc: readonly [number, number]): PickHit | null {
  let found: PickBox | null = null;
  let bestD2 = NEAR_ITEM_PX * NEAR_ITEM_PX;
  for (const b of scene.boxes()) {
    if (!b.id.includes(":")) continue;
    const at = project(v, b.center);
    if (at.depth < NEAR_M) continue;
    const dx = ((at.ndc[0] - ndc[0]) * v.size.width) / 2;
    const dy = ((at.ndc[1] - ndc[1]) * v.size.height) / 2;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      found = b;
    }
  }
  if (!found) return null;
  const o = v.pose.p;
  const c = found.center;
  const to: Vec3 = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
  const distance = Math.hypot(to[0], to[1], to[2]);
  const dir: Vec3 = [to[0] / distance, to[1] / distance, to[2] / distance];
  const half = Math.max(found.size[0], found.size[1], found.size[2]) / 2;
  if (scene.hidden(o, dir, Math.max(distance - half, 0))) return null;
  return { id: found.id, distance, point: [c[0], c[1], c[2]] };
}

/** The ray (unit `dir`) meets the ball in front of it. */
function meetsBall(origin: Vec3, dir: Vec3, center: Vec3, radius: number): boolean {
  const to: Vec3 = [center[0] - origin[0], center[1] - origin[1], center[2] - origin[2]];
  const along = to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2];
  const d2 = to[0] * to[0] + to[1] * to[1] + to[2] * to[2];
  if (d2 <= radius * radius) return true;
  return along >= 0 && d2 - along * along <= radius * radius;
}

/**
 * The hotspot at a point of the canvas: the nearest one on the ray that no scenery hides; else a small item
 * whose centre is close to the pointer; else the moon, when `moon` is given (it starts a call only near
 * the summit). The moon has no distance: nothing lies on it.
 */
export function pickHotspot(scene: PickScene, v: PickView, ndc: readonly [number, number], moon: MoonDisc | null, clicked = false): PickHit | null {
  const { origin, dir } = pointerRay(v, ndc);
  const hit = scene.hotspot(origin, dir, clicked);
  if (hit && !scene.hidden(origin, dir, hit.distance)) return hit;
  const near = nearItem(scene, v, ndc);
  if (near) return near;
  if (moon && meetsBall(origin, dir, moon.position, moon.radius)) return { id: MOON_HOTSPOT, distance: Infinity, point: moon.position };
  return null;
}

/**
 * The Jin Yong reference at a point of the canvas, given what the hotspot pick found there: with a
 * hotspot, a reference box it holds that the ray enters by its hit; with none, the nearest reference
 * box in reach that no scenery hides.
 */
export function pickLore(
  scene: PickScene,
  v: PickView,
  ndc: readonly [number, number],
  boxes: readonly LoreBox[],
  hot: PickHit | null,
): { id: LoreId; host: string | null } | null {
  if (boxes.length === 0) return null;
  const { origin, dir } = pointerRay(v, ndc);
  return loreUnderPointer(origin, dir, boxes, hot, (d) => scene.hidden(origin, dir, d));
}

/**
 * Label anchor (CSS px in the canvas): above the object under the pointer. Horizontally at the hit point
 * (a pair of lions shares one hotspot box); vertically at the top of the hotspot's box (`top`: a box, or
 * the moon), or a little above the hit point when that box top is far away. Null when the hit point is
 * behind the camera (the view turned away from a hovered object: projected, it would show mirrored on
 * screen).
 */
export function labelAnchor(v: PickView, point: Vec3, top: PickBox | MoonDisc): [number, number] | null {
  const { width, height } = v.size;
  const px = (n: number) => (n * 0.5 + 0.5) * width;
  const py = (n: number) => (-n * 0.5 + 0.5) * height;
  let minY = Infinity;
  if ("radius" in top) {
    const at = project(v, [top.position[0], top.position[1] + top.radius, top.position[2]]);
    if (at.depth > 0) minY = py(at.ndc[1]);
  } else {
    for (let k = 0; k < 8; k++) {
      const at = project(v, [
        top.center[0] + (k & 1 ? 0.5 : -0.5) * top.size[0],
        top.center[1] + (k & 2 ? 0.5 : -0.5) * top.size[1],
        top.center[2] + (k & 4 ? 0.5 : -0.5) * top.size[2],
      ]);
      if (at.depth > 0) minY = Math.min(minY, py(at.ndc[1]));
    }
  }
  const hit = project(v, point);
  if (hit.depth < NEAR_M) return null;
  const hy = py(hit.ndc[1]);
  const y = Number.isFinite(minY) ? Math.max(minY - 10, hy - 140) : hy - 40;
  return [Math.min(Math.max(px(hit.ndc[0]), 90), width - 90), Math.min(Math.max(y, 40), height - 20)];
}

/**
 * How strongly a hotspot glows now, 0 to 1: a slow pulse while it is hovered, focused in the list or its
 * reader is open (steady with reduced motion). The pond glows weakly under the pointer: the gold covers
 * almost the whole reflection at that angle, so a small cue and the label do. Keyboard focus keeps its
 * full contrast.
 */
export function glowTarget(s: Pick<SectStore, "hovered" | "focused" | "selected" | "reducedMotion">, id: string, seconds: number): number {
  if (s.hovered !== id && s.focused !== id && s.selected !== id) return 0;
  const amount = id === "mirror-pond" && s.focused !== id && s.selected !== id ? 0.033 : 1;
  return amount * (s.reducedMotion ? 0.85 : 0.75 + 0.25 * Math.sin(seconds * 3.2));
}
