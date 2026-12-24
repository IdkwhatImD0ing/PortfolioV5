import type { Vec3 } from "../gpu/math";

/**
 * Where things stand in the first stretch (path frames 27 to 217). World metres, y up, the flight heads
 * towards -z. One file for everyone who builds a part of it: rock, buildings, clouds, plants, light.
 */
export const COURT = {
  /** Paved court of the Mountain Gate: flat at y, from the head of the stair to the foot gate. */
  y: 40,
  x: [-27, 27] as const,
  z: [-40, 45] as const,
};
/** The great stair: rises towards -z from the cloud to the court. Its surface, as [z, y]. */
export const STAIR = { halfWidth: 9, profile: [[142, -21], [130, -9], [120, -3.2], [110, 2.4], [100, 8.6], [90, 14.1], [80, 19.7], [70, 26], [60, 31.4], [50, 37], [45, 40]] as const };
export const GATE = { center: [0, 40, 12] as Vec3, width: 34, height: 24 };
/** The foot gate at the back of the court, where the Cloud Bridge begins. */
export const FOOT_GATE = [0, 40, -38.5] as Vec3;
/** The needle of rock that carries the middle of the bridge and its small pavilion. */
export const NEEDLE = { top: [-18, 55, -92] as Vec3, radius: 6.5 };
/**
 * Two arches: court to needle, needle to terrace. Deck centre line. The needle stands clear of the terrace's cliff,
 * so from the flight its back is the pouring cloud, and the second arch crosses open air in full view.
 */
export const BRIDGE = [
  [0, 40, -40],
  [-18, 55, -92],
  [-58, 69.6, -146],
] as Vec3[];
export const TERRACE = { center: [-95, 70, -185] as Vec3, radius: 45 };
export const MIRROR = [-101.2, 70, -208.5] as Vec3;
export const POND = { center: [-96, 69.6, -181] as Vec3, size: [45, 42] as const };
export const POND_PAVILION = [-102.5, 70, -180] as Vec3;
export const BLOSSOM = [-90, 70, -221] as Vec3;
/** 思過崖 is carved into this cliff, facing +z. */
export const REFLECTION_CLIFF = { center: [-135.2, 86.5, -399.5] as Vec3, size: [14.5, 25.7] as const };

/** The ridge the cloud pours over, crest as [x, y, z]; it falls on both sides of the notch in the middle. */
export const POUR_RIDGE = [
  [-50, 68, -203],
  [-34, 61, -212],
  [-17, 55, -221],
  [2, 58, -229],
  [28, 75, -238],
] as Vec3[];

export interface Peak {
  id: string;
  /** Centre and radius of the shaft, height of the top. */
  at: [number, number];
  radius: number;
  top: number;
  /** Where its foot vanishes. */
  foot: number;
}
/**
 * The granite around the stretch. The compass from -60 to -34 degrees (seen from the path, 0 = -z, minus =
 * left) stays open and low: the sun rises there.
 */
export const PEAKS: Peak[] = [
  { id: "guardian-left", at: [-74, 30], radius: 17, top: 66, foot: -140 },
  { id: "guardian-right", at: [66, 6], radius: 20, top: 92, foot: -140 },
  { id: "right-spire", at: [78, -118], radius: 21, top: 152, foot: -160 },
  { id: "right-spire-b", at: [104, -92], radius: 13, top: 112, foot: -160 },
  // Only there for the first stretch (FIRST_UNTIL): the flight passes through its place on the way to the forge.
  { id: "ridge-tower", at: [56, -252], radius: 26, top: 158, foot: -160 },
  // Nothing behind the terrace: the mirror stands against bright air and the sun reaches the pond.
  { id: "reflection", at: [-140, -430], radius: 36, top: 178, foot: -200 },
  // Both keep behind the first, so that the needle never has a tower at its back.
  { id: "reflection-b", at: [-172, -528], radius: 28, top: 152, foot: -200 },
  { id: "reflection-c", at: [-128, -496], radius: 20, top: 120, foot: -200 },
  { id: "forge", at: [115, -335], radius: 62, top: 94, foot: -200 },
];

/** Height of the cloud sea's top near the path; it dips into the gorge and stands high behind the ridge. */
export const CLOUDS = {
  /** In front of and around the gate: we rise through it at the start. */
  front: 14,
  /** In the gorge under the bridge. */
  gorge: -14,
  /** Dammed up behind the pour ridge. */
  behindRidge: 67,
  /** The open sea to the left, towards the sun, and far away. */
  open: 34,
  far: 22,
};

/**
 * Compass turn of the sun (degrees, minus = left of -z) and its height along the path. One day in one flight, and it
 * crosses the sky in front of the visitor, from left to right: it rises ahead on the left over the bridge and the pond,
 * stands high ahead from the arena to the library (shadows fall towards the visitor and swing round like a sundial's),
 * and sets ahead on the right, in the picture, over the cloud beside the formation. It follows the scroll, so going back
 * turns the day back. While the flight rests at a stop it goes on a little by itself (DRIFT in day.ts).
 *
 * One stretch goes the other way, from the pond to the arena: only with the sun at turn -45 does the great sword's shadow
 * with its cross-guard lie across the yin-yang disc. From there it goes on slowly (560), so that a visitor who rests there
 * sees it travel off the disc in about three quarters of a minute. Nobody sees the way back: the court is not in the picture
 * yet. The light of the forge and the arena was baked with the sun as it was before.
 */
export const SUN_KEYS: [frame: number, turn: number, height: number][] = [
  [27, -47, -2.2],
  [44, -47, -0.4],
  [54, -46.5, 1.3],
  [70, -46, 3.2],
  [93, -45, 5.4],
  [150, -41, 7.4],
  [180, -36, 7.9],
  [217, -32.5, 8.2],
  [290, -37, 15],
  [352, -41, 22],
  [440, -45, 30],
  // Ahead, over the arena's great sword: its shadow and the banners' lie towards the visitor and sweep over the stones.
  [516, -45, 38],
  [560, -36, 40],
  [619, 4, 49],
  [700, 19, 52],
  [772, 29, 48],
  [870, 39, 41],
  [974, 48, 32],
  [1040, 53, 26],
  [1103, 58, 18],
  [1160, 63, 9],
  // In the picture, right of the abode's peak, over the open sea of cloud. It sinks while the visitor looks at the formation.
  [1208, 67, 3.6],
  [1262, 71, 2],
  [1300, 74, 0.7],
  [1340, 78, -0.9],
  [1380, 81, -2.6],
  [1420, 84, -5.6],
  [1450, 86, -9],
  [1500, 89, -15],
  [1560, 93, -18.5],
  [1647, 98, -22],
  [1729, 102, -25],
];
/**
 * The moon hangs behind the visitor at dawn and rises ahead in the last part of the flight: first its rim over the cloud
 * on the way to the summit, then higher and to the right, as the sun did in the morning.
 */
export const MOON_KEYS: [frame: number, turn: number, height: number][] = [
  [27, 133, 6],
  [93, 134, 2],
  [150, 135, -2],
  [217, 136, -6],
  [1400, -36, -9],
  [1470, -27, -1],
  [1500, -22, 3],
  [1560, -11, 8],
  [1647, 17, 15],
  [1729, 22, 24],
];

/** The other nine stops, in flight order. Everybody who builds a part of one takes its place from here. */
export interface Stop {
  id: "forge" | "arena" | "mission" | "library" | "steles" | "scroll" | "formation" | "abode" | "summit";
  /** The frame the flight stops at. */
  hold: number;
  /** Middle of its ground, at walking height. */
  at: Vec3;
  /**
   * How its own plan is turned, in degrees. In a stop's plan x runs to the right and y away from its entrance (which is
   * at minus y), z up: stopPoint() turns that into the world.
   */
  yaw: number;
  /** Level ground reaches this far from the middle. */
  radius: number;
  /** Top of the cloud sea around it. */
  sea: number;
}
export const STOPS: Stop[] = [
  { id: "forge", hold: 352, at: [115, 95, -335], yaw: -54.5, radius: 50, sea: 62 },
  { id: "arena", hold: 516, at: [-35, 120, -485], yaw: 45, radius: 44, sea: 70 },
  { id: "mission", hold: 619, at: [-150, 140, -625], yaw: 39.4, radius: 56, sea: 92 },
  { id: "library", hold: 772, at: [125, 165, -765], yaw: -63, radius: 48, sea: 116 },
  { id: "steles", hold: 974, at: [5, 185, -905], yaw: 40.6, radius: 56, sea: 138 },
  { id: "scroll", hold: 1103, at: [-125, 205, -1045], yaw: 42.9, radius: 44, sea: 158 },
  { id: "formation", hold: 1208, at: [65, 220, -1195], yaw: -51.7, radius: 58, sea: 172 },
  { id: "abode", hold: 1380, at: [185, 250, -1335], yaw: -40.6, radius: 50, sea: 204 },
  { id: "summit", hold: 1647, at: [0, 320, -1500], yaw: 48.3, radius: 39.5, sea: 268 },
];
export const stopOf = (id: Stop["id"]) => STOPS.find((s) => s.id === id)!;
/** A point of a stop's own plan (x right, y away from the entrance, z up from its ground) in the world. */
export function stopPoint(s: Stop, x: number, y: number, z = 0): Vec3 {
  const a = (s.yaw * Math.PI) / 180;
  return [s.at[0] + x * Math.cos(a) - y * Math.sin(a), s.at[1] + z, s.at[2] - (x * Math.sin(a) + y * Math.cos(a))];
}
/** 冰火島, the Ice-Fire Island: half volcano, half glacier, an island in the sea of cloud beyond the library. */
export const ICE_FIRE = { center: [331.5, 257.7, -992.7] as Vec3, size: [99, 88.7, 96.8] as const };
/**
 * The cloud sea behind the pour ridge, once it has climbed: as high as each stop wants it (STOPS[].sea) along the flight,
 * and falling away to both sides and past the summit to the low, wide sea. [z, height].
 */
export const SEA_KEYS: [z: number, top: number][] = [[-272, CLOUDS.behindRidge], ...STOPS.map((s): [number, number] => [s.at[2], s.sea])];
/** Middle of it, how far it stays level to both sides, where it ends past the summit, how steeply it falls from there. */
export const SEA_SHAPE = { x: 20, half: 215, end: -1570, fall: 0.2 };
/** Between these frames it climbs from the level sea of the first stretch. */
export const SEA_CLIMB = [236, 300] as const;
/**
 * And it never rises over the eye: the cloud round the stops still ahead comes up as the flight does. [frame, highest
 * top]. From the last key on all of it stands as high as the stops want it.
 */
export const SEA_CAP: [frame: number, top: number][] = [
  [300, 84], [352, 86], [440, 90], [516, 100], [619, 118], [700, 130], [772, 142], [870, 150], [974, 160], [1040, 170], [1103, 178], [1160, 188], [1208, 226], [1250, 268],
];
export function seaCap(frame: number): number {
  let i = 1;
  while (i < SEA_CAP.length - 1 && SEA_CAP[i][0] < frame) i++;
  const [a, b] = [SEA_CAP[i - 1], SEA_CAP[i]];
  return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (frame - a[0]) / (b[0] - a[0])));
}
/**
 * The first stretch keeps the picture it was built with. What belongs to a later stop appears while the flight looks the
 * other way (the farthest: at the picture's edge, in the haze), by the beginning of its packs' names.
 */
export const SHOWS_FROM: Record<Stop["id"] | "icefire" | "green" | "cling", number> = {
  forge: 170, arena: 292, mission: 290, library: 160, steles: 312, scroll: 292, formation: 308, abode: 308, summit: 292, icefire: 190,
  // The green country stands round everything; what would cross the sunrise has a first frame of its own (green/land.mjs).
  green: 0, cling: 104,
};
/** Last frame of the rock that only the first stretch sees. */
export const FIRST_UNTIL = 205;
/**
 * The first stretch's mountains hold only what is seen from it. From here on the flight sees their backs: a second make
 * of them takes over while they are out of the picture.
 */
export const BACK_FROM = { all: 262, "pour-ridge": 320 } as const;
/** First frame at which a pack may show: "arena-sword", "rock-arena" and "plants-arena" all belong to the arena. */
export function showsFrom(pack: string): number {
  const id = pack.replace(/^(rock|plants)-/, "").split("-")[0];
  return (SHOWS_FROM as Record<string, number>)[id] ?? 0;
}
/**
 * The stretch of the flight whose picture cannot do without a pack: a visitor who arrives there waits for it behind the
 * ink. Outside it the pack comes in its own time and fades in, so what only stands in the haze behind a stop, or out of its
 * picture, is not in here (out of the picture is most of what the flight has passed). Longest name that fits wins; what is
 * not listed is always needed.
 */
const NEEDED: Record<string, [from: number, to: number]> = {
  gate: [0, 125], bridge: [60, 217], terrace: [125, 285], "plants-all": [0, 420], "rock-first": [0, 104], "rock-later": [104, 261], "rock-far": [0, 261],
  forge: [170, 470], "rock-forge": [170, 470], "plants-forge": [170, 470],
  arena: [400, 600], "rock-arena": [292, 600], "plants-arena": [400, 600],
  mission: [470, 760], "rock-mission": [440, 760], "plants-mission": [560, 760],
  library: [640, 860], "rock-library": [560, 900], "plants-library": [690, 860], "rock-range-icefire": [640, 900],
  steles: [860, 1060], "rock-steles": [780, 1060], "plants-steles": [860, 1060],
  scroll: [980, 1200], "rock-scroll": [580, 1200], "plants-scroll": [980, 1200],
  formation: [1160, 1330], "rock-formation": [800, 1330], "plants-formation": [1160, 1330],
  abode: [1190, 1500], "rock-abode": [1120, 1500], "plants-abode": [1190, 1500],
  summit: [1400, 65535], "rock-summit": [860, 65535], "plants-summit": [1470, 65535],
  "rock-range-back": [218, 717], "rock-range": [262, 65535], "plants-range": [292, 65535],
  "rock-green": [160, 65535], "plants-green": [170, 65535],
  // Grows on the rock of every stop, so it comes after all of it and nobody waits for it.
  "plants-cling": [1730, 65535],
  // The floating islands, by the stretch whose sky they hang in. Only the first belongs to the first picture.
  "isle-dawn": [0, 125], "isle-sun": [125, 330], "isle-blue": [280, 760], "isle-gold": [860, 1400], "isle-night": [1360, 65535],
};
export function neededAt(name: string): [from: number, to: number] {
  // A stop's baked light comes with its buildings.
  const pack = name.replace(/^light-/, "");
  let best = "";
  for (const k of Object.keys(NEEDED)) if ((pack === k || pack.startsWith(`${k}-`)) && k.length > best.length) best = k;
  return best ? NEEDED[best] : [0, 65535];
}
/** Top of the climbed sea behind the pour ridge, without its swell. */
export function seaTop(x: number, z: number): number {
  let i = 1;
  while (i < SEA_KEYS.length - 1 && SEA_KEYS[i][0] > z) i++;
  const [a, b] = [SEA_KEYS[i - 1], SEA_KEYS[i]];
  const y = a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  const out = Math.hypot(Math.max(0, Math.abs(x - SEA_SHAPE.x) - SEA_SHAPE.half), Math.max(0, SEA_SHAPE.end - z));
  const high = y - SEA_SHAPE.fall * out;
  const h = Math.max(16 - Math.abs(high - CLOUDS.open), 0) / 16;
  return Math.max(high, CLOUDS.open) + h * h * 4;
}
/** The abode's waterfall: from the lip of the cliff into its pool. */
export const FALL = { lip: [214, 296, -1345.7] as Vec3, pool: [207.9, 249.6, -1339.6] as Vec3, width: 7 };
