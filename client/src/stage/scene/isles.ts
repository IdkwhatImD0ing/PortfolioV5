import type { Vec3 } from "../gpu/math";
import type { FxEntry } from "./fx";

/**
 * The floating islands: which body hangs where, and what stands on it. scripts/stage/isles.mjs builds the packs from this
 * table; the falls and the rags of cloud at their waists go to the effects (scene/fx.ts).
 *
 * Placed by picture. `at` is the middle of an island's ground, `yaw` in degrees (the bodies are drawn in isles/bodies.mjs),
 * `size` times the body. A whole flight of them is in sight at any time, near, middle and far, but never in front of what
 * a stop is there for, and never behind its text. Each hangs in clear air as the path sees it: no foot ends on a crest
 * (isles.sight.test.ts looks at the whole flight), and the same body comes again only 250 frames after it was last seen.
 */
export type IsleBody = "dawn" | "brush" | "court" | "keep" | "boat" | "crescent" | "eye" | "peach" | "bowl" | "block" | "crumb" | "shard" | "leaf";
export type IsleHouse = "pagoda" | "hall" | "house" | "pavilion";
export interface Isle {
  name: string;
  pack: string;
  body: IsleBody;
  at: Vec3;
  yaw: number;
  size: number;
  /** First and last frame of the path it is there for. It comes and goes while it is out of the picture, or behind rock. */
  frames: [number, number];
  /** Rises and sinks with this mover (scene/movers.ts). What water falls from stands still. */
  mover?: string;
  /** [what, right, forward (metres on the body's own plan), turn in degrees, times its size] */
  built?: [what: IsleHouse, right: number, forward: number, turn: number, size?: number][];
  /** How finely it is made: as for an eye so many metres away. Without it, as near as the flight comes. */
  judged?: number;
  /** Trees to 100 square metres of its ground. */
  trees?: number;
  /** Throws a shadow on the land and the cloud. Far ones do not: nobody sees it. */
  shade?: boolean;
  /** Stones that have broken off and hover round it. */
  stones?: number;
  /** The light on it, times this: the first ones stand dark before the dawn. */
  tint?: Vec3;
  /** Water that runs over its rim: [right, forward, height of the lip on the body, metres it falls, width]. */
  fall?: [right: number, forward: number, up: number, drop: number, width: number];
  /** A rag of cloud that has caught on it: [height on the body, thickness of the rag, how dense]. */
  rag?: [up: number, thick: number, dense: number];
}
export const ISLES: Isle[] = [
  // ---- the first picture: left of the name and under the page's header, dark before the glow, its lamps lit. An upright
  // phone does not load it (WIDE_ONLY in lib/sect/stage-files.ts): half an island at the edge of so narrow a screen looks like a fault.
  { name: "first", pack: "isle-dawn", body: "dawn", at: [-271, 261, -440], yaw: 198, size: 0.8, frames: [0, 165], built: [["pagoda", 6, 4, 200, 1.5], ["house", 33, 11, 190, 1.2]], trees: 3.2, shade: true, stones: 4, tint: [0.62, 0.68, 0.8], judged: 420 },
  // ---- at sunrise: a boat over the bridge, a small tarn that runs over in the light, and steps over the cloud by the terrace
  { name: "east", pack: "isle-sun", body: "boat", at: [-59.3, 326, -1175.4], yaw: 20, size: 1.25, frames: [88, 620], mover: "isle-a", built: [["house", -34, 1, 90, 1.5]], trees: 1.6, stones: 2 },
  { name: "tarn", pack: "isle-sun", body: "bowl", at: [-222.8, 110.4, -373], yaw: -118, size: 0.3, frames: [0, 285], trees: 4, shade: true, stones: 3, fall: [19, 46.5, -1.2, 32, 1.7] },
  { name: "step-a", pack: "isle-sun", body: "crumb", at: [-79, 103, -307.5], yaw: 30, size: 0.64, frames: [30, 280], mover: "isle-e", trees: 5, shade: true, stones: 3 },
  { name: "step-b", pack: "isle-sun", body: "leaf", at: [-183.4, 103.3, -377.5], yaw: 200, size: 1, frames: [30, 280], mover: "isle-d", trees: 5, shade: true, stones: 2 },
  { name: "step-c", pack: "isle-sun", body: "shard", at: [-60, 104, -352], yaw: 110, size: 0.68, frames: [30, 290], mover: "isle-f", trees: 5, shade: true, stones: 3 },
  // ---- the blue middle of the day
  { name: "north", pack: "isle-blue", body: "eye", at: [554.7, 345, -945.7], yaw: -30, size: 0.78, frames: [200, 410], mover: "isle-c", trees: 2.5 },
  { name: "pass-a", pack: "isle-blue", body: "block", at: [63.5, 139, -462], yaw: 60, size: 0.62, frames: [206, 514], mover: "isle-b", trees: 3, shade: true, stones: 3 },
  { name: "court", pack: "isle-blue", body: "court", at: [-843, 372, -925.5], yaw: 40, size: 0.76, frames: [400, 660], built: [["hall", -18, 3, 0, 1.3], ["house", -37, 11, 60, 1.2], ["house", 2, 14, -50, 1.2], ["pagoda", 50, 6, 0, 1.2]], trees: 2.2, shade: true, stones: 4, fall: [-40, 58, -4.5, 100, 5], rag: [-62, 13, 0.014] },
  { name: "west", pack: "isle-blue", body: "crescent", at: [-458.3, 319, -1120.9], yaw: 40, size: 0.75, frames: [330, 660], mover: "isle-c", built: [["pagoda", 2, 2, 0, 1.1]], trees: 2.5, shade: true, stones: 3 },
  { name: "far-quill", pack: "isle-blue", body: "brush", at: [-1251.7, 498.5, -1503.7], yaw: 0, size: 0.8, frames: [330, 660], mover: "isle-a", trees: 2 },
  { name: "pass-b", pack: "isle-blue", body: "peach", at: [-48, 184, -776], yaw: 140, size: 0.5, frames: [604, 752], mover: "isle-b", built: [["pavilion", 10, 15, 0]], trees: 3.5, shade: true },
  { name: "south", pack: "isle-blue", body: "eye", at: [1023, 357, -800], yaw: -70, size: 0.75, frames: [640, 860], mover: "isle-c", trees: 2 },
  // ---- towards evening
  { name: "garden", pack: "isle-gold", body: "bowl", at: [-495.2, 317.4, -1192.9], yaw: 35, size: 0.65, frames: [760, 1165], built: [["pavilion", -17, 9, 0, 1.2]], trees: 3, shade: true, stones: 4, fall: [19, 46.5, -1.2, 66, 3.4], rag: [-44, 8, 0.016] },
  { name: "evening", pack: "isle-gold", body: "keep", at: [-220, 436, -1675.3], yaw: 20, size: 0.63, frames: [760, 1230], built: [["pagoda", -30, 4, 0, 1.6], ["hall", 34, 6, -30, 1.1], ["pavilion", 52, -2, 0, 1.6]], trees: 2.2, shade: true, stones: 4, fall: [18, 33, -1, 84, 4.2], rag: [-42, 11, 0.016] },
  { name: "jade-far", pack: "isle-gold", body: "crescent", at: [-618.6, 413.5, -1856.9], yaw: 30, size: 0.6, frames: [780, 1230], mover: "isle-c", trees: 1.8 },
  { name: "evening-b", pack: "isle-gold", body: "block", at: [-478.2, 461.1, -1939.3], yaw: 120, size: 0.9, frames: [780, 1230], mover: "isle-a", trees: 2 },
  { name: "sunset-a", pack: "isle-gold", body: "boat", at: [904, 307.1, -1661.5], yaw: -45, size: 0.7, frames: [1140, 1400], mover: "isle-c", built: [["house", -34, 1, 90, 1.4]], trees: 1.6 },
  { name: "sunset-b", pack: "isle-gold", body: "peach", at: [907.3, 318, -1410.2], yaw: 50, size: 0.5, frames: [1140, 1400], mover: "isle-a", trees: 2.5 },
  { name: "below-a", pack: "isle-gold", body: "dawn", at: [250, 244, -1230], yaw: 30, size: 0.5, frames: [1146, 1400], mover: "isle-b", built: [["pavilion", 33, 11, 0]], trees: 3, shade: true, stones: 3 },
  { name: "below-b", pack: "isle-gold", body: "crumb", at: [191.8, 226, -1175.9], yaw: 80, size: 1.2, frames: [1146, 1360], mover: "isle-d", trees: 4, shade: true, stones: 3 },
  { name: "below-c", pack: "isle-gold", body: "shard", at: [464, 262, -1470], yaw: 10, size: 1.9, frames: [1150, 1420], mover: "isle-f", trees: 4, shade: true, stones: 3 },
  // ---- in the moonlight, with lit windows
  { name: "dusk", pack: "isle-night", body: "brush", at: [-62, 468.4, -2293.8], yaw: 30, size: 0.9, frames: [1410, 1545], mover: "isle-b", built: [["pavilion", 13, 5, 0, 1.3]], trees: 2.2 },
  { name: "moon-a", pack: "isle-night", body: "bowl", at: [-93.6, 525.8, -2075.8], yaw: -12, size: 0.9, frames: [1420, 1729], built: [["pagoda", -17, 9, 0, 1.2], ["house", -32, 20, 60, 1.2]], trees: 2.5, shade: true, stones: 4, fall: [19, 46.5, -1.2, 84, 4], rag: [-48, 11, 0.012] },
  { name: "moon-b", pack: "isle-night", body: "peach", at: [-657.4, 458.3, -1574.8], yaw: 60, size: 0.8, frames: [1440, 1729], mover: "isle-c", built: [["pavilion", 10, 15, 0, 1.2]], trees: 2.5, shade: true, stones: 2 },
  { name: "moon-c", pack: "isle-night", body: "boat", at: [-380.1, 743.6, -2460.5], yaw: 24, size: 0.75, frames: [1440, 1729], mover: "isle-a", built: [["hall", -34, 1, 90, 0.8]], trees: 1.6 },
  { name: "moon-d", pack: "isle-night", body: "block", at: [473.6, 495.4, -2222.6], yaw: 90, size: 0.9, frames: [1420, 1729], mover: "isle-b", built: [["pavilion", 3, 2, 0]], trees: 2 },
  { name: "moon-e", pack: "isle-night", body: "crescent", at: [590.3, 608, -2052.3], yaw: -40, size: 0.6, frames: [1600, 1729], mover: "isle-c", built: [["pagoda", 2, 2, 0, 1.1]], trees: 2.2 },
];

/** A place on an island's own plan (right, up, forward, in the body's metres) in the world, at rest. */
export function islePoint(i: Pick<Isle, "at" | "yaw" | "size">, right: number, up: number, forward: number): Vec3 {
  const a = (i.yaw * Math.PI) / 180;
  const [c, s] = [Math.cos(a) * i.size, Math.sin(a) * i.size];
  return [i.at[0] + right * c + forward * s, i.at[1] + up * i.size, i.at[2] - right * s + forward * c];
}

/**
 * Their water and their cloud, for scene/fx.ts. The water is torn to mist long before it reaches the sea of cloud, and wets
 * nothing (`veil`). Effects do not ride on movers, so an island with either of them stands still.
 */
export const ISLE_FX: FxEntry[] = ISLES.flatMap((i): FxEntry[] => {
  const list: FxEntry[] = [];
  const shown = { frames: i.frames, fade: 6 };
  if (i.fall) {
    const [right, forward, up, drop, width] = i.fall;
    const out = 1 + 0.13 * (drop / Math.hypot(right, forward));
    list.push({ kind: "fall", at: islePoint(i, right, up, forward), foot: islePoint(i, right * out, up - drop / i.size, forward * out), width, grain: 1.3, veil: 0.6, free: true, ...shown });
  }
  if (i.rag) {
    const [up, thick, dense] = i.rag;
    const wide = i.size * (i.body === "court" ? 88 : 56);
    list.push({ kind: "bank", at: islePoint(i, 0, up, 4), size: [wide, thick, wide * 0.8], speed: 0.8, dense, grain: 13, tint: [0.95, 0.96, 0.98], ...shown });
  }
  return list;
});
