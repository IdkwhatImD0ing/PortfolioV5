import type { Vec3 } from "../gpu/math";
import { islandPoint } from "./island";
import { ISLE_FX } from "./isles";
import { FALL, stopOf, stopPoint } from "./layout";
import type { LampDef } from "./types";

/**
 * Water that falls, fire, smoke, steam, the dome, the rainbow, and light that runs along cut lines.
 *
 * One plain table. To give a stop its fire or smoke, add an entry to FX; nothing else has to change. Every entry has
 *
 *   kind     what it is (below)
 *   at       where it comes from, world metres
 *   frames   first and last film frame it can be seen from. It comes and goes over `fade` frames inside them (12)
 *
 * and then, by kind:
 *
 *   fall     water off a lip. `at` = middle of the lip, `foot` = where it strikes, `width` at the lip.
 *            grain: size of its lumps, 1 for a fall of some tens of metres. veil: 0 ropes of water, 1 all mist
 *            bed: the stream that runs to the lip from behind: its width, and how far beside the middle it comes (+ = to the
 *            right, seen from below). Without one the water starts under the lip
 *   flame    `at` = middle of the bowl, where the fire leaves the coals. size = [width, height]. heat 1 = a wood fire,
 *            above it whiter. lamp: the light it throws on what is near (scripts/stage/fx-lamps.mjs writes it)
 *   column   smoke or steam that rises from `at`: size = [radius at its foot, radius at its head, height], speed = metres
 *            a second, dense = how much of what is behind it one metre hides, grain = size of its billows, lean = metres
 *            the wind has pushed its head. tint = its own colour (soot 0.1, steam 0.95), glow = light from below and how
 *            far up that reaches
 *   blast    spray thrown up and out from `at`, as at the foot of a fall. size = half its width, its height, half its depth
 *   bank     haze or spray that drifts within a box: at = its middle, size = half extents
 *   dome     the skin of force over the formation: `at` = middle of its foot, size[0] = its radius
 *   bow      drops in the sun and the rainbow in them: at = middle of the shower, size = half extents
 *   qi       what carries the forge's relics round (wgsl/qi.ts): at = the fire it comes from, size = the wheel's radius with
 *            what trails beside it, the height of the floor, how far up it reaches. With `books` it is a thread that two of
 *            the library's flying books ride: `at` is a point on the pagoda's axis
 */
interface Shown {
  at: Vec3;
  frames: [number, number];
  fade?: number;
}
export interface Fall extends Shown {
  kind: "fall";
  foot: Vec3;
  width: number;
  grain?: number;
  veil?: number;
  dense?: number;
  bed?: [wide: number, beside: number];
  /** It strikes nothing: the wind has it all before it is down. */
  free?: boolean;
}
export interface Flame extends Shown {
  kind: "flame";
  size: [number, number];
  heat?: number;
  lamp?: { color: Vec3; reach: number; up?: number };
}
export interface Column extends Shown {
  kind: "column";
  size: Vec3;
  speed: number;
  dense: number;
  grain: number;
  lean?: number;
  tint: Vec3;
  glow?: { color: Vec3; reach: number };
}
export interface Cloudlet extends Shown {
  kind: "blast" | "bank";
  size: Vec3;
  speed: number;
  dense: number;
  grain: number;
  tint: Vec3;
}
export interface Dome extends Shown {
  kind: "dome";
  size: Vec3;
}
export interface Bow extends Shown {
  kind: "bow";
  size: Vec3;
  dense: number;
}
export interface Qi extends Shown {
  kind: "qi";
  size: Vec3;
  /** Their mover, and where the lower and the upper of the two hang: degrees round the axis (x towards z), metres from it, height. */
  books?: { mover: string; from: Vec3; to: Vec3 };
}
export type FxEntry = Fall | Flame | Column | Cloudlet | Dome | Bow | Qi;

const FORMATION = stopOf("formation");
/** The melt in the ding (blender/xianxia-sect/stage/forge/ding.py: MELT). */
export const FORGE_FIRE: Vec3 = [107.67, 102.0, -329.77];
/** The eight stations stand on this ring, station k at 22.5 + 45 k degrees of the stop's plan. */
export const FORMATION_RING = 29;
const around = (k: number, r: number, up: number) => {
  const a = ((22.5 + 45 * k) * Math.PI) / 180;
  return stopPoint(FORMATION, r * Math.cos(a), r * Math.sin(a), up);
};

export const FX: FxEntry[] = [
  // ---- forge: the ding, its smoke, two chimneys
  { kind: "flame", at: FORGE_FIRE, size: [5.6, 6.4], heat: 1.1, frames: [225, 1729], lamp: { color: [1500, 560, 130], reach: 45, up: 2.2 } },
  {
    kind: "column", at: [FORGE_FIRE[0], FORGE_FIRE[1] + 2.4, FORGE_FIRE[2]], size: [2.0, 13, 92], speed: 5.2, dense: 0.95, grain: 2.6, lean: 24,
    tint: [0.12, 0.11, 0.105], glow: { color: [4.2, 1.25, 0.26], reach: 4.3 }, frames: [200, 1440], fade: 30,
  },
  // The same smoke by night: from the summit only what the fire lights of it can be seen, a beacon behind the rocks.
  {
    kind: "column", at: [FORGE_FIRE[0], FORGE_FIRE[1] + 2.4, FORGE_FIRE[2]], size: [2.0, 12, 80], speed: 5.2, dense: 0.34, grain: 2.6, lean: 20,
    tint: [0.12, 0.11, 0.105], glow: { color: [5, 1.5, 0.3], reach: 30 }, frames: [1410, 1729], fade: 30,
  },
  { kind: "flame", at: [140.9, 120.0, -365.8], size: [1.7, 2.2], frames: [225, 1729], lamp: { color: [120, 48, 12], reach: 14 } },
  { kind: "flame", at: [152.5, 120.0, -349.5], size: [1.7, 2.2], frames: [225, 1729], lamp: { color: [120, 48, 12], reach: 14 } },
  { kind: "column", at: [140.9, 121.4, -365.8], size: [1.0, 7, 48], speed: 4, dense: 0.3, grain: 2.2, lean: 17, tint: [0.2, 0.19, 0.18], glow: { color: [2.4, 0.75, 0.16], reach: 5 }, frames: [200, 540] },
  { kind: "column", at: [152.5, 121.4, -349.5], size: [1.0, 7, 48], speed: 4, dense: 0.3, grain: 2.2, lean: 17, tint: [0.2, 0.19, 0.18], glow: { color: [2.4, 0.75, 0.16], reach: 5 }, frames: [200, 540] },

  // ---- mission hall: incense in the sun before the hall
  { kind: "bank", at: stopPoint(stopOf("mission"), 0, 4, 5), size: [26, 6, 17], speed: 0.5, dense: 0.0075, grain: 5, tint: [0.92, 0.92, 0.95], frames: [560, 740], fade: 24 },

  // ---- library: the Ice-Fire Island's steam and falls (no rainbow any more: the sun stands ahead of the visitor now)
  // Out of the crater, lit from below by what boils in it, and from where the young lava runs along under the ice.
  { kind: "column", at: islandPoint(0, 3, 286), size: [12, 60, 190], speed: 7, dense: 0.075, grain: 17, lean: 62, tint: [0.80, 0.79, 0.80], glow: { color: [2.6, 0.72, 0.13], reach: 15 }, frames: [650, 1729], fade: 30 },
  { kind: "column", at: islandPoint(3, 57, 258), size: [1.5, 7.5, 34], speed: 4, dense: 0.07, grain: 3.6, lean: 9, tint: [0.93, 0.93, 0.95], glow: { color: [2.2, 0.62, 0.12], reach: 7 }, frames: [650, 960], fade: 30 },
  { kind: "column", at: islandPoint(21, 92, 226), size: [1.8, 9, 40], speed: 4, dense: 0.085, grain: 4.2, lean: 11, tint: [0.93, 0.93, 0.95], glow: { color: [2.2, 0.62, 0.12], reach: 7 }, frames: [650, 960], fade: 30 },
  // Meltwater from under the glacier's front (scripts/stage/island/rim.py: falls), thin and clear over the ice at the rim. It
  // falls into open air, and the wind has it all before it reaches the cloud.
  { kind: "fall", at: islandPoint(57, 95, 206), foot: islandPoint(66, 110, 140), width: 3.4, grain: 1.4, veil: 0.55, free: true, frames: [640, 960], fade: 24 },
  { kind: "fall", at: islandPoint(84, 63, 203), foot: islandPoint(99, 75, 150), width: 2.4, grain: 1.2, veil: 0.6, free: true, frames: [640, 960], fade: 24 },
  // A rag of cloud has caught on its left end, a second one trails under it.
  { kind: "bank", at: islandPoint(-100, 74, 192), size: [92, 17, 58], speed: 0.9, dense: 0.010, grain: 14, tint: [0.93, 0.95, 0.98], frames: [640, 960], fade: 40 },
  { kind: "bank", at: islandPoint(10, 90, 132), size: [120, 15, 70], speed: 1.1, dense: 0.008, grain: 16, tint: [0.92, 0.95, 1.0], frames: [640, 960], fade: 40 },

  // ---- formation: eight braziers, two altars, the dome
  ...Array.from({ length: 8 }, (_, k): Flame => ({ kind: "flame", at: around(k, 24.6, 2.0), size: [1.5, 2.0], frames: [1110, 1729], lamp: { color: [150, 60, 15], reach: 15 } })),
  { kind: "flame", at: [43.7, 223.05, -1159.1], size: [3.0, 4.2], frames: [1110, 1729], lamp: { color: [420, 165, 40], reach: 24, up: 2.75 } },
  { kind: "flame", at: [25.1, 223.05, -1182.6], size: [3.0, 4.2], frames: [1110, 1729], lamp: { color: [420, 165, 40], reach: 24, up: 2.75 } },
  { kind: "dome", at: FORMATION.at, size: [48, 48, 48], frames: [1120, 1400], fade: 30 },

  // ---- abode: the fall, the blast at its foot, the spray that drifts past the lanterns
  // The garden's stream drops off its rim onto a ledge, and from there into the cloud.
  { kind: "fall", at: [166.3, 250.2, -1290.4], foot: [164.6, 236, -1288.7], width: 3.2, grain: 0.7, veil: 0.35, frames: [1150, 1729], fade: 24 },
  { kind: "fall", at: [162.5, 231.5, -1286.3], foot: [158.8, 200, -1282.4], width: 3.4, grain: 1, veil: 0.35, frames: [1150, 1729], fade: 24 },
  { kind: "blast", at: [158.8, 199, -1282.4], size: [9, 15, 9], speed: 3, dense: 0.6, grain: 2.4, tint: [0.95, 0.96, 0.97], frames: [1150, 1729], fade: 24 },
  { kind: "fall", at: FALL.lip, foot: FALL.pool, width: FALL.width, bed: [5.6, 1.5], frames: [1040, 1729] },
  { kind: "blast", at: FALL.pool, size: [13, 14, 13], speed: 5, dense: 0.62, grain: 2.6, tint: [0.95, 0.96, 0.97], frames: [1040, 1729] },
  { kind: "bank", at: [201, 256.5, -1338], size: [27, 9.5, 22], speed: 1.1, dense: 0.02, grain: 5.5, tint: [0.95, 0.96, 0.97], frames: [1220, 1580], fade: 24 },
  // ---- mission hall: incense from the burner by the notice wall, and from the one left of the hall's stair, up into the sun
  { kind: "column", at: [-115.857, 143.4, -608.011], size: [0.3, 1.2, 11], speed: 1.2, dense: 0.13, grain: 0.6, lean: 3.5, tint: [0.9, 0.9, 0.93], frames: [560, 700], fade: 20 },
  { kind: "column", at: [-168.156, 143.4, -615.91], size: [0.4, 2.8, 26], speed: 1.5, dense: 0.1, grain: 0.9, lean: 9, tint: [0.9, 0.9, 0.93], frames: [560, 700], fade: 20 },
  // ---- forge: the qi that carries the relics
  { kind: "qi", at: [FORGE_FIRE[0], FORGE_FIRE[1] + 1.2, FORGE_FIRE[2]], size: [20, 95.1, 113], frames: [225, 470], fade: 30 },
  // ---- library: the same qi, far thinner, under the books that climb round the pagoda
  ...([
    ["library-spiral-a", [-124, 19.6, 174.1], [-97, 17, 180.2]],
    ["library-spiral-b", [46, 18.4, 185.9], [77, 16.6, 192.2]],
    ["library-spiral-c", [-91, 16.6, 194], [-121, 16.4, 199.5]],
    ["library-spiral-d", [225, 13.4, 205.6], [431, 13.1, 209.9]],
  ] as [string, Vec3, Vec3][]).map(([mover, from, to]): Qi => ({ kind: "qi", at: [132.128, (from[2] + to[2]) / 2, -768.632], size: [22, from[2] - 12, to[2] + 12], books: { mover, from, to }, frames: [660, 880], fade: 40 })),
  // ---- the floating islands: water that runs over their rims, rags of cloud at their waists
  ...ISLE_FX,
];

/** The falls that wet the rock beside them (wgsl/surface.ts), and the pools they strike. */
export const WETTING = FX.filter((e): e is Fall => e.kind === "fall" && !e.veil);

/**
 * Light that runs along cut letters and channels (materials glyph_*). The cut's own uv v counts metres along the run.
 *
 *   breathe  seconds of one slow swell of the whole cut, and how deep it goes (0 to 1)
 *   run      a head of light goes along the cut: metres a second, metres from one head to the next, metres of its tail
 */
export interface Run {
  material: string;
  breathe: [seconds: number, depth: number];
  run?: [speed: number, every: number, tail: number];
}
export const RUNS: Run[] = [
  { material: "glyph_gold", breathe: [6, 0.35] },
  { material: "glyph_jade", breathe: [7, 0.3] },
  { material: "glyph_cyan", breathe: [8, 0.45], run: [1.6, 26, 5] },
  { material: "glyph_blue", breathe: [8.7, 0.45], run: [1.6, 27, 5] },
  { material: "glyph_violet", breathe: [9.4, 0.45], run: [1.6, 25, 5] },
  { material: "glyph_crimson", breathe: [7.6, 0.45], run: [1.6, 28, 5] },
  { material: "glyph_amber", breathe: [8.3, 0.45], run: [1.6, 24, 5] },
];

/**
 * The formation's own order, the same for its channels, its dome and its lamps: the light starts at station 1, goes from
 * one to the next round the ring (`step` seconds each), then from the last one and all the others into the middle (`home`
 * seconds), rests, and begins again. It needs no uv: the place says when.
 */
export const FORMATION_RUN = { step: 1.15, home: 1.5, rest: 2.6 };
export const FORMATION_PERIOD = FORMATION_RUN.step * 8 + FORMATION_RUN.home + FORMATION_RUN.rest;

/** What the fires throw on what is near, for lamps-fx.json. */
export function fxLamps(list: readonly FxEntry[] = FX): LampDef[] {
  return list.flatMap((e) => (e.kind === "flame" && e.lamp ? [{ position: [e.at[0], e.at[1] + (e.lamp.up ?? e.size[1] * 0.45), e.at[2]].map((v) => Number(v.toFixed(3))) as Vec3, color: e.lamp.color, reach: e.lamp.reach, size: Number((e.size[0] * 0.3).toFixed(2)), flicker: 0.22 }] : []));
}
