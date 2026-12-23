import type { Vec3 } from "../gpu/math";

/**
 * What answers a tap by itself, before anything opens. Things that hold a part of the portfolio (projects, jobs, wins,
 * skills, schools) are never in here: they open at once. A second tap opens what one of these has to say, as at the pond.
 *
 * An answer is a function of the tap's place, its second and its kind, and of nothing else: shaders read the last taps from
 * the touch table (wgsl/touch.ts), so nothing is stored and nothing can hang.
 */
export interface Answer {
  /** What it is called in the shaders: TAP_<NAME>. Its place in the list is its number there, so add at the end. */
  name: string;
  /** Hotspots of meta.json that answer in this way. */
  ids: readonly string[];
  /** Said under the pointer: what a tap does. Few words, a plain order. */
  say: string;
  /** Seconds until all is still again. The page draws at the full rate that long. */
  lasts: number;
  /** The wind a tap sets free, if it does: how fast its front runs (m/s), how hard it blows there (m/s), how far it reaches (m). */
  wave?: { speed: number; hard: number; reach: number };
  /** Where it goes out from, whatever point of the thing was tapped: a bell rings from its mouth, not from its roof. */
  from?: Vec3;
  /** Seconds between the tap and the moment everything else counts from: the log has to swing back before it strikes the bell, the light has to run down the sword. */
  wait?: number;
}

export const ANSWERS: readonly Answer[] = [
  { name: "SWORDS", ids: ["gate-swords"], say: "Wake the swords", lasts: 4, wave: { speed: 16, hard: 4, reach: 30 } },
  { name: "MIRROR", ids: ["mirror"], say: "Touch the mirror", lasts: 5 },
  { name: "BLOSSOM", ids: ["mirror-blossom"], say: "Shake the tree", lasts: 15, wave: { speed: 7, hard: 5, reach: 9 } },
  { name: "CENSER", ids: ["mirror-censer"], say: "Fan the incense", lasts: 5 },
  { name: "FIRE", ids: ["forge"], say: "Stoke the fire", lasts: 6, wave: { speed: 11, hard: 4, reach: 26 }, from: [107.67, 102.0, -329.77] },
  { name: "SWORD", ids: ["arena"], say: "Strike the sword", lasts: 6, wave: { speed: 36, hard: 24, reach: 95 }, from: [-63.28, 120.6, -513.28], wait: 0.5 },
  { name: "BELL", ids: ["mission-bell"], say: "Ring the bell", lasts: 8, wave: { speed: 38, hard: 6, reach: 75 }, from: [-126.25, 147.2, -642.57], wait: 0.5 },
  { name: "BOOKS", ids: ["library"], say: "Stir the books", lasts: 7 },
  { name: "LOTUS", ids: ["library-pond"], say: "Touch the water", lasts: 6 },
  { name: "LETTERS", ids: ["steles"], say: "Wake the letters", lasts: 8, wave: { speed: 14, hard: 10, reach: 62 } },
  { name: "CHIMES", ids: ["scroll"], say: "Sound the jade", lasts: 7, wave: { speed: 8, hard: 4, reach: 26 } },
  { name: "ARRAY", ids: ["formation"], say: "Wake the formation", lasts: 8 },
  { name: "CAVE", ids: ["abode"], say: "Knock", lasts: 5 },
  { name: "CRANE", ids: ["abode-cranes", "summit-cranes"], say: "Call the cranes", lasts: 6 },
  { name: "ARCH", ids: ["summit-arch"], say: "Touch the moon arch", lasts: 6 },
  // What no hotspot holds: the sky over the summit, the sea of cloud, a waterfall. The scene finds them itself.
  { name: "LANTERN", ids: [], say: "Send up a lantern", lasts: 10 },
  { name: "CLOUD", ids: [], say: "", lasts: 7 },
  { name: "FALL", ids: [], say: "", lasts: 4 },
  // A click on anything else, and into the empty air: leaves rustle there, birds shy away.
  { name: "CLAP", ids: [], say: "", lasts: 5, wave: { speed: 11, hard: 7, reach: 10 } },
];

export type AnswerName = (typeof ANSWERS)[number]["name"];
/** The number shaders know an answer by (0 is no tap). */
export const answerCode = (name: AnswerName) => ANSWERS.findIndex((a) => a.name === name) + 1;
export const answerOf = (hotspot: string): Answer | null => ANSWERS.find((a) => a.ids.includes(hotspot)) ?? null;
