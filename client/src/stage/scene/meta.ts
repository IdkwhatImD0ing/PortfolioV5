import { boxHits, canStandIn, pickWithBoxes, type BoxHit, type PickBox } from "@/lib/sect/pick";
import type { Collision, SolidHit } from "@/lib/sect/collision";
import type { HotspotInfo, Vec3 } from "@/lib/sect/types";
import type { Moment } from "../stage";
import { LIFE } from "./life";
import { MOVERS, moverRows } from "./movers";
import { meetsRelic, RELICS } from "./relics";

/** Farther than this (m) nothing is picked. */
const PICK_REACH = 450;
/** Where the moon is said to stand for the pointer: anywhere far does, it is drawn as a direction. */
const MOON_AT = 6000;

/** Now, for what moves: the clock the movers and the life run on (seconds), the qi wheel's own, the flight's frame and where the moon stands. */
export interface Now {
  seconds: number;
  wheel: number;
  frame: number;
  moonDir: Vec3;
}
export type FlightClock = () => Now;

/** A bird is hit this close (m) to its middle: about its wings' reach. */
const FLY_M = 2.6;
const CRANE_M = 1.3;

/**
 * The two hotspots that are birds on the wing, each as balls where its birds are now (seen from `eye`). The abode's
 * cranes are movers (scene/movers.ts), each built midway between the roots of its two wings. The summit's are life
 * particles that circle before the moon (wgsl/life.ts craneAt, passes/life/tables.ts; the same sums).
 */
export const BIRDS: Record<string, (eye: Vec3, now: Now) => { at: Vec3; radius: number }[]> = {
  "abode-cranes": (_eye, { seconds }) =>
    ["abode-fly-a", "abode-fly-b"].map((name) => {
      const [body, r, l] = [name, `${name}-wing-r`, `${name}-wing-l`].map((n) => MOVERS.find((m) => m.name === n)!);
      const rest = [0, 1, 2].map((k) => (r.moves[0] as { at: Vec3 }).at[k] / 2 + (l.moves[0] as { at: Vec3 }).at[k] / 2);
      const m = moverRows(body, seconds);
      const at = [0, 4, 8].map((i) => m[i] * rest[0] + m[i + 1] * rest[1] + m[i + 2] * rest[2] + m[i + 3]) as unknown as Vec3;
      return { at, radius: FLY_M };
    }),
  "summit-cranes": (eye, { seconds, frame, moonDir: moon }) => {
    // They are only in the sky over the last of the flight.
    const e = LIFE.find((x) => x.kind === "cranes" && x.moon);
    if (!e || frame < e.frames[0] || frame > e.frames[1]) return [];
    const flat = Math.hypot(moon[0], moon[2]) || 1;
    const side: Vec3 = [-moon[2] / flat, 0, moon[0] / flat];
    const up: Vec3 = [side[1] * moon[2] - side[2] * moon[1], side[2] * moon[0] - side[0] * moon[2], side[0] * moon[1] - side[1] * moon[0]];
    const speed = e.speed ?? 9.5;
    const pace = speed / (0.5 * (e.size[0] + e.size[2]));
    return Array.from({ length: e.count }, (_, i) => {
      // As placeThings lays them: how far behind the first, how much higher, how much wider its oval.
      const [lag, rise, wide] = [i * Math.PI * 0.25 * (e.size[0] + e.size[2]), i % 2 ? -0.5 : 0.3, 1];
      const a = (e.start ?? 0) * 2 * Math.PI + (seconds - lag / Math.abs(speed)) * pace;
      const along = e.moon! + Math.sin(a) * e.size[2];
      const across = Math.cos(a) * e.size[0] * wide;
      const high = Math.sin(a) * e.size[1] + rise;
      const at = [0, 1, 2].map((k) => eye[k] + moon[k] * along + side[k] * across + up[k] * high) as unknown as Vec3;
      return { at, radius: CRANE_M };
    });
  },
};

/** Metres along the ray to the nearest ball it meets, and whose it is. */
function meetsBird(origin: Vec3, dir: Vec3, ids: readonly string[], now: Now): { id: string; distance: number } | null {
  let best: { id: string; distance: number } | null = null;
  for (const id of ids)
    for (const { at, radius } of BIRDS[id](origin, now)) {
      const to = [at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]];
      const along = to[0] * dir[0] + to[1] * dir[1] + to[2] * dir[2];
      if (along > 0 && to[0] ** 2 + to[1] ** 2 + to[2] ** 2 - along ** 2 <= radius ** 2 && (!best || along < best.distance)) best = { id, distance: along };
    }
  return best;
}

/**
 * What a ray meets first, by the scene's collision file. A hotspot that has no shape in it (its place is not
 * built yet, or the file has not come) is answered for by its box from meta.json, so everything the page
 * can open stays clickable: of such boxes the one the ray leaves first. Scenery hides a box it stands in
 * front of, not one it is hit inside of; a hotspot with a shape inside the box, or before it, keeps its own.
 * With a `clock`, a hotspot that is birds (BIRDS) or a relic on the qi wheel is wherever they are, and nowhere else: no box
 * of its own.
 */
export function createSolids(hotspots: readonly HotspotInfo[], collision: Collision | null, clock?: FlightClock): (origin: Vec3, dir: Vec3) => SolidHit | null {
  const shaped = new Set(collision?.ids);
  const flying = clock ? hotspots.filter((h) => h.id in BIRDS).map((h) => h.id) : [];
  const riding = new Set(clock ? RELICS.map((r) => `project:${r.id}`).filter((id) => hotspots.some((h) => h.id === id)) : []);
  const bare: PickBox[] = hotspots.filter((h) => !shaped.has(h.id) && !flying.includes(h.id) && !riding.has(h.id) && h.size.some((s) => s > 0));
  const still = (origin: Vec3, dir: Vec3): SolidHit | null => {
    const solid = collision?.raycast(origin, dir) ?? null;
    if (bare.length === 0) return solid;
    let box: BoxHit | null = null;
    for (const b of boxHits(origin, dir, bare, PICK_REACH)) if (canStandIn(b) && (!box || b.exit < box.exit)) box = b;
    if (!box || (solid && !solid.id && solid.distance < box.distance)) return solid;
    const best = pickWithBoxes(solid?.id ? { id: solid.id, distance: solid.distance } : null, box)!;
    return { distance: best.distance, id: best.id };
  };
  return (origin, dir) => {
    const hit = still(origin, dir);
    if (!flying.length && !riding.size) return hit;
    const now = clock!();
    const bird = meetsBird(origin, dir, flying, now);
    const relic = meetsRelic(origin, dir, now.wheel, riding);
    const moving = bird && (!relic || bird.distance < relic.distance) ? bird : relic;
    // Rock or a roof in front of what moves hides it.
    return moving && (!hit || moving.distance < hit.distance) ? { id: moving.id, distance: moving.distance } : hit;
  };
}

/** The moon as the pointer meets it: a ball far off in its direction, as wide as it is drawn. */
export function moonDisc(moment: Pick<Moment, "moonDir" | "moonRadius">, eye: Vec3): { position: Vec3; radius: number } {
  const d = moment.moonDir;
  return { position: [eye[0] + d[0] * MOON_AT, eye[1] + d[1] * MOON_AT, eye[2] + d[2] * MOON_AT], radius: Math.max(Math.tan(moment.moonRadius), 0.01) * MOON_AT };
}
