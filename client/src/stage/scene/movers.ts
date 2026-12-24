import type { Vec3 } from "../gpu/math";

/**
 * Solid things that move by themselves: a hovering relic, a swinging bell, a slowly turning sphere. A part joins a mover
 * by its name: in Blender, obj["mover"] = "<name>" on every object of the thing (its place in the file is its rest).
 * The whole movement is worked out from the clock, so nothing is sent to the card but one small table a frame.
 *
 * Instances carry a mover's place in this list, so add at the end and never reorder.
 */
export type Move =
  /** Turns round an axis through `at`, once every `period` seconds (minus: the other way). */
  | { kind: "spin"; at: Vec3; axis: Vec3; period: number; phase?: number }
  /** Swings to and fro round an axis through `at`, by `angle` degrees each way. */
  | { kind: "swing"; at: Vec3; axis: Vec3; angle: number; period: number; phase?: number }
  /** Rises and sinks along `by` (metres each way). */
  | { kind: "drift"; by: Vec3; period: number; phase?: number }
  /** Rides round a ring. `at` is the thing's own middle where it was built, `start` its share of a turn at clock 0. */
  | { kind: "ride"; at: Vec3; ring: Ring; start: number };

/** A tilted ring that things ride round. They keep the face they were built with turned to `eye`. */
export interface Ring {
  at: Vec3;
  radius: number;
  /** Metres it sinks for each metre along x and along z. */
  dip: [x: number, z: number];
  /** Seconds of one turn, sunwise as seen from above. */
  period: number;
  eye: Vec3;
}

export interface Mover {
  name: string;
  /** Runs on the qi wheel's own clock, which stands while the pointer is on a relic (sect-scene.ts), not on the scene's. */
  clock?: "wheel";
  /** Done in this order: the first is nearest to the thing itself. */
  moves: Move[];
  /** Hangs from `at` on something `long` metres long, and the wind takes it (scene/sway.ts). */
  hang?: { at: Vec3; long: number };
}
/** The gate's paper lanterns, by the hooks they hang on: four over the great arch, two at its sides, four in the small arches; two in the court's far gate. */
const LANTERNS: [x: number, y: number, z: number, long: number][] = [
  [-6.55, 60.48, 14.75, 2.7], [-2.35, 60.42, 14.75, 2.7], [2.35, 60.42, 14.75, 2.7], [6.55, 60.48, 14.75, 2.7], [-10.75, 55.32, 14.2, 2.7], [10.81, 55.29, 14.28, 2.7],
  [-9.19, 51.24, 11.97, 3.7], [9.27, 51.22, 12.02, 3.7], [-13.26, 48.13, 11.92, 3.7], [13.32, 48.08, 12.06, 3.7], [-1.85, 43.85, -38.5, 2.2], [1.95, 43.81, -38.5, 2.2],
];

/** Frames of the path at which birds on the wing that are built as movers are in sight: the abode's two. */
export const WINGS: [from: number, to: number] = [1190, 1560];
/** And those at which the relics on the qi wheel are near enough for it to matter what they leave behind them (passes/temporal.ts). */
export const WHEEL_NEAR: [from: number, to: number] = [300, 420];

/**
 * The qi wheel round the forge's ding. Tilted 12 degrees towards the visitor at the stop, so that those in front pass under
 * those behind: over a whole turn no relic hides another, none meets the flame, the smoke, the hall or its neighbour
 * (scripts/stage/wheel-check.mjs goes round once and measures all of it).
 */
export const WHEEL: Ring = { at: [107.67, 104.6, -329.77], radius: 16, dip: [-0.0636, 0.2028], period: 90, eye: [95, 109.3, -287.8] };

/** The most the card's table holds. */
export const MAX_MOVERS = 96;

export const MOVERS: Mover[] = [
  // The forge: eleven relics on the qi wheel. Flat ones turn their face to the visitor and sway, round ones turn about
  // themselves, and each breathes up and down in its own time. All of it runs on the wheel's clock.
  { name: "forge-dispatchai", clock: "wheel", moves: [{ kind: "swing", at: [107.56, 102.5, -316.77], axis: [0, 1, 0], angle: 17, period: 19, phase: 0.0 }, { kind: "drift", by: [0, 0.24, 0], period: 8.3, phase: 0.0 }, { kind: "ride", at: [107.56, 102.5, -316.77], ring: WHEEL, start: 0.13 }] },
  { name: "forge-talktuahbank", clock: "wheel", moves: [{ kind: "spin", at: [98.72, 101, -320.34], axis: [-0.031, 0.961, 0.274], period: 74 }, { kind: "drift", by: [0, 0.18, 0], period: 10.7, phase: 0.29 }, { kind: "ride", at: [98.72, 101, -320.34], ring: WHEEL, start: 0.855 }] },
  { name: "forge-sentinelai", clock: "wheel", moves: [{ kind: "spin", at: [94.45, 102.05, -328.56], axis: [0, 1, 0], period: 66 }, { kind: "swing", at: [94.45, 104.3, -328.56], axis: [0.8, 0, 0.6], angle: 2.6, period: 5.1, phase: 0.2 }, { kind: "drift", by: [0, 0.22, 0], period: 9.1, phase: 0.58 }, { kind: "ride", at: [94.45, 102.05, -328.56], ring: WHEEL, start: 0.287 }] },
  { name: "forge-adapted", clock: "wheel", moves: [{ kind: "swing", at: [94.96, 106.67, -335.32], axis: [0, 1, 0], angle: 14, period: 23, phase: 0.32 }, { kind: "drift", by: [0, 0.26, 0], period: 7.9, phase: 0.87 }, { kind: "ride", at: [94.96, 106.67, -335.32], ring: WHEEL, start: 0.205 }] },
  { name: "forge-soundsearch", clock: "wheel", moves: [{ kind: "spin", at: [100.31, 103.29, -339.48], axis: [-0.025, 0.97, 0.241], period: 58 }, { kind: "drift", by: [0, 0.24, 0], period: 9.7, phase: 0.16 }, { kind: "ride", at: [100.31, 103.29, -339.48], ring: WHEEL, start: 0.956 }] },
  { name: "forge-vocalyze", clock: "wheel", moves: [{ kind: "swing", at: [104.86, 106.5, -342.47], axis: [0, 1, 0], angle: 13, period: 21, phase: 0.54 }, { kind: "drift", by: [0, 0.28, 0], period: 8.7, phase: 0.45 }, { kind: "ride", at: [104.86, 106.5, -342.47], ring: WHEEL, start: 0.05 }] },
  { name: "forge-tft", clock: "wheel", moves: [{ kind: "spin", at: [116.94, 106.8, -338.88], axis: [-0.069, 0.985, 0.16], period: 63 }, { kind: "drift", by: [0, 0.2, 0], period: 10.3, phase: 0.74 }, { kind: "ride", at: [116.94, 107.3, -338.88], ring: WHEEL, start: 0.64 }] },
  { name: "forge-slugmeditate", clock: "wheel", moves: [{ kind: "swing", at: [124.7, 105.71, -322.77], axis: [0, 1, 0], angle: 32, period: 27, phase: 0.75 }, { kind: "drift", by: [0, 0.26, 0], period: 7.3, phase: 0.03 }, { kind: "ride", at: [124.7, 105.71, -322.77], ring: WHEEL, start: 0.556 }] },
  { name: "forge-splatnft", clock: "wheel", moves: [{ kind: "swing", at: [121.42, 106.29, -324.99], axis: [0, 1, 0], angle: 30, period: 25, phase: 0.86 }, { kind: "drift", by: [0, 0.22, 0], period: 9.4, phase: 0.32 }, { kind: "ride", at: [121.42, 106.29, -324.99], ring: WHEEL, start: 0.466 }] },
  { name: "forge-slugloop", clock: "wheel", moves: [{ kind: "spin", at: [111.8, 104.1, -317.44], axis: [-0.062, 0, 0.998], period: 17 }, { kind: "swing", at: [111.8, 104.1, -317.44], axis: [0, 1, 0], angle: 18, period: 20, phase: 0.97 }, { kind: "drift", by: [0, 0.24, 0], period: 8.0, phase: 0.61 }, { kind: "ride", at: [111.8, 104.1, -317.44], ring: WHEEL, start: 0.376 }] },
  // The paper cranes circle their own middle as a flock.
  { name: "forge-swarmaid-a", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.3, 0], period: 7.1, phase: 0.13 }, { kind: "spin", at: [121.91, 111.43, -320.99], axis: [0, 1, 0], period: 46 }, { kind: "ride", at: [121.91, 111.43, -320.99], ring: WHEEL, start: 0.744 }] },
  { name: "forge-swarmaid-b", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.34, 0], period: 8.9, phase: 0.49 }, { kind: "spin", at: [121.91, 111.43, -320.99], axis: [0, 1, 0], period: 46 }, { kind: "ride", at: [121.91, 111.43, -320.99], ring: WHEEL, start: 0.744 }] },
  { name: "forge-swarmaid-c", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.28, 0], period: 10.1, phase: 0.85 }, { kind: "spin", at: [121.91, 111.43, -320.99], axis: [0, 1, 0], period: 46 }, { kind: "ride", at: [121.91, 111.43, -320.99], ring: WHEEL, start: 0.744 }] },
  // The abode's cranes (blender/xianxia-sect/stage/abode/movers.mjs writes these lines).
  { name: "abode-crane", moves: [{ kind: "swing", at: [188.861, 250.063, -1340.984], axis: [0, 1, 0], angle: 34, period: 43 }] },
  { name: "abode-crane-2", moves: [{ kind: "swing", at: [194.564, 251.12, -1340.745], axis: [0.2181, 0, -0.9759], angle: 5, period: 7.3 }] },
  { name: "abode-fly-a", moves: [{ kind: "drift", by: [0, 0.55, 0], period: 12.4, phase: 0 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-a-wing-r", moves: [{ kind: "swing", at: [199.912, 279.353, -1330.464], axis: [0.3403, -0.051, -0.9389], angle: 11, period: 2.7, phase: 0 }, { kind: "drift", by: [0, 0.55, 0], period: 12.4, phase: 0 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-a-hand-r", moves: [{ kind: "swing", at: [199.135, 279.726, -1330.766], axis: [0.3403, -0.051, -0.9389], angle: 12, period: 2.7, phase: -0.16 }, { kind: "swing", at: [199.912, 279.353, -1330.464], axis: [0.3403, -0.051, -0.9389], angle: 11, period: 2.7, phase: 0 }, { kind: "drift", by: [0, 0.55, 0], period: 12.4, phase: 0 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-a-wing-l", moves: [{ kind: "swing", at: [200.087, 279.31, -1330.398], axis: [-0.3403, 0.051, 0.9389], angle: 11, period: 2.7, phase: 0 }, { kind: "drift", by: [0, 0.55, 0], period: 12.4, phase: 0 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-a-hand-l", moves: [{ kind: "swing", at: [200.944, 279.279, -1330.086], axis: [-0.3403, 0.051, 0.9389], angle: 12, period: 2.7, phase: -0.16 }, { kind: "swing", at: [200.087, 279.31, -1330.398], axis: [-0.3403, 0.051, 0.9389], angle: 11, period: 2.7, phase: 0 }, { kind: "drift", by: [0, 0.55, 0], period: 12.4, phase: 0 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-b", moves: [{ kind: "drift", by: [0, 0.55, 0], period: 13.45, phase: 0.35 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-b-wing-r", moves: [{ kind: "swing", at: [178.607, 281.45, -1344.747], axis: [-0.7413, -0.051, 0.6692], angle: 11, period: 3.1, phase: 0.35 }, { kind: "drift", by: [0, 0.55, 0], period: 13.45, phase: 0.35 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-b-hand-r", moves: [{ kind: "swing", at: [179.119, 281.8, -1344.154], axis: [-0.7413, -0.051, 0.6692], angle: 12, period: 3.1, phase: 0.19 }, { kind: "swing", at: [178.607, 281.45, -1344.747], axis: [-0.7413, -0.051, 0.6692], angle: 11, period: 3.1, phase: 0.35 }, { kind: "drift", by: [0, 0.55, 0], period: 13.45, phase: 0.35 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-b-wing-l", moves: [{ kind: "swing", at: [178.491, 281.409, -1344.879], axis: [0.7413, 0.051, -0.6692], angle: 11, period: 3.1, phase: 0.35 }, { kind: "drift", by: [0, 0.55, 0], period: 13.45, phase: 0.35 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  { name: "abode-fly-b-hand-l", moves: [{ kind: "swing", at: [177.917, 281.38, -1345.517], axis: [0.7413, 0.051, -0.6692], angle: 12, period: 3.1, phase: 0.19 }, { kind: "swing", at: [178.491, 281.409, -1344.879], axis: [0.7413, 0.051, -0.6692], angle: 11, period: 3.1, phase: 0.35 }, { kind: "drift", by: [0, 0.55, 0], period: 13.45, phase: 0.35 }, { kind: "spin", at: [186.887, 279.3, -1335.358], axis: [0, 1, 0], period: 31 }] },
  // End of the abode's cranes.
  // The library: what is read there climbs round the pagoda, four groups that sway along their arc and never cross its face.
  { name: "library-spiral-a", moves: [{ kind: "drift", by: [0, 0.35, 0], period: 11.3, phase: 0.0 }, { kind: "swing", at: [132.128, 165, -768.632], axis: [0, 1, 0], angle: 12, period: 47, phase: 0.0 }] },
  { name: "library-spiral-b", moves: [{ kind: "drift", by: [0, 0.35, 0], period: 9.7, phase: 0.3 }, { kind: "swing", at: [132.128, 165, -768.632], axis: [0, 1, 0], angle: 11, period: 53, phase: 0.35 }] },
  { name: "library-spiral-c", moves: [{ kind: "drift", by: [0, 0.35, 0], period: 12.1, phase: 0.55 }, { kind: "swing", at: [132.128, 165, -768.632], axis: [0, 1, 0], angle: 12, period: 58, phase: 0.6 }] },
  { name: "library-spiral-d", moves: [{ kind: "drift", by: [0, 0.35, 0], period: 10.4, phase: 0.8 }, { kind: "swing", at: [132.128, 165, -768.632], axis: [0, 1, 0], angle: 13, period: 50, phase: 0.8 }] },
  // The jade slips: two and two on one cord, a slow wave runs through them from left to right.
  { name: "scroll-slip-0", moves: [{ kind: "swing", at: [-137.707, 222.600, -1027.017], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.30 }, { kind: "swing", at: [-137.707, 222.600, -1027.017], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.00 }, { kind: "swing", at: [-137.707, 222.600, -1027.017], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.12 }, { kind: "swing", at: [-137.707, 222.600, -1027.017], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.00 }] },
  { name: "scroll-slip-1", moves: [{ kind: "swing", at: [-137.061, 222.600, -1027.937], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.20 }, { kind: "swing", at: [-137.061, 222.600, -1027.937], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.90 }, { kind: "swing", at: [-137.061, 222.600, -1027.937], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.02 }, { kind: "swing", at: [-137.061, 222.600, -1027.937], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.37 }] },
  { name: "scroll-slip-2", moves: [{ kind: "swing", at: [-136.397, 222.600, -1028.838], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.10 }, { kind: "swing", at: [-136.397, 222.600, -1028.838], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.80 }, { kind: "swing", at: [-136.397, 222.600, -1028.838], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.92 }, { kind: "swing", at: [-136.397, 222.600, -1028.838], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.74 }] },
  { name: "scroll-slip-3", moves: [{ kind: "swing", at: [-135.715, 222.600, -1029.720], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.00 }, { kind: "swing", at: [-135.715, 222.600, -1029.720], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.70 }, { kind: "swing", at: [-135.715, 222.600, -1029.720], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.82 }, { kind: "swing", at: [-135.715, 222.600, -1029.720], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.11 }] },
  { name: "scroll-slip-4", moves: [{ kind: "swing", at: [-135.015, 222.600, -1030.584], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.90 }, { kind: "swing", at: [-135.015, 222.600, -1030.584], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.60 }, { kind: "swing", at: [-135.015, 222.600, -1030.584], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.72 }, { kind: "swing", at: [-135.015, 222.600, -1030.584], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.48 }] },
  { name: "scroll-slip-5", moves: [{ kind: "swing", at: [-134.298, 222.600, -1031.428], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.80 }, { kind: "swing", at: [-134.298, 222.600, -1031.428], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.50 }, { kind: "swing", at: [-134.298, 222.600, -1031.428], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.62 }, { kind: "swing", at: [-134.298, 222.600, -1031.428], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.85 }] },
  { name: "scroll-slip-6", moves: [{ kind: "swing", at: [-133.563, 222.600, -1032.253], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.70 }, { kind: "swing", at: [-133.563, 222.600, -1032.253], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.40 }, { kind: "swing", at: [-133.563, 222.600, -1032.253], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.52 }, { kind: "swing", at: [-133.563, 222.600, -1032.253], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.22 }] },
  { name: "scroll-slip-7", moves: [{ kind: "swing", at: [-132.810, 222.600, -1033.058], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.60 }, { kind: "swing", at: [-132.810, 222.600, -1033.058], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.30 }, { kind: "swing", at: [-132.810, 222.600, -1033.058], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.42 }, { kind: "swing", at: [-132.810, 222.600, -1033.058], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.59 }] },
  { name: "scroll-slip-8", moves: [{ kind: "swing", at: [-132.040, 222.600, -1033.845], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.50 }, { kind: "swing", at: [-132.040, 222.600, -1033.845], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.20 }, { kind: "swing", at: [-132.040, 222.600, -1033.845], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.32 }, { kind: "swing", at: [-132.040, 222.600, -1033.845], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.96 }] },
  { name: "scroll-slip-9", moves: [{ kind: "swing", at: [-131.251, 222.600, -1034.613], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.40 }, { kind: "swing", at: [-131.251, 222.600, -1034.613], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.10 }, { kind: "swing", at: [-131.251, 222.600, -1034.613], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.22 }, { kind: "swing", at: [-131.251, 222.600, -1034.613], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.33 }] },
  { name: "scroll-slip-10", moves: [{ kind: "swing", at: [-130.446, 222.600, -1035.362], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.30 }, { kind: "swing", at: [-130.446, 222.600, -1035.362], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.00 }, { kind: "swing", at: [-130.446, 222.600, -1035.362], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.12 }, { kind: "swing", at: [-130.446, 222.600, -1035.362], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.70 }] },
  { name: "scroll-slip-11", moves: [{ kind: "swing", at: [-129.622, 222.600, -1036.092], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.20 }, { kind: "swing", at: [-129.622, 222.600, -1036.092], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.90 }, { kind: "swing", at: [-129.622, 222.600, -1036.092], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.02 }, { kind: "swing", at: [-129.622, 222.600, -1036.092], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.07 }] },
  // The mission hall's bell and its beam.
  { name: "mission-bell", moves: [{ kind: "swing", at: [-126.252, 149.55, -642.565], axis: [-0.6347, 0, -0.7727], angle: 4, period: 6 }] },
  // The formation: the four cages of the armillary sphere, each on its own pole round the small sun.
  { name: "formation-ring-1", moves: [{ kind: "spin", at: [65, 230.6, -1195], axis: [-0.6506, 0.5592, 0.5138], period: 110 }] },
  { name: "formation-ring-2", moves: [{ kind: "spin", at: [65, 230.6, -1195], axis: [0.1933, 0.788, 0.5845], period: -78 }] },
  { name: "formation-ring-3", moves: [{ kind: "spin", at: [65, 230.6, -1195], axis: [-0.9413, 0.2756, -0.1949], period: 58 }] },
  { name: "formation-ring-4", moves: [{ kind: "spin", at: [65, 230.6, -1195], axis: [0.4569, 0.8829, -0.108], period: -41 }] },
  // The other eight pairs of jade slips.
  { name: "scroll-slip-12", moves: [{ kind: "swing", at: [-128.781, 222.600, -1036.802], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.10 }, { kind: "swing", at: [-128.781, 222.600, -1036.802], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.80 }, { kind: "swing", at: [-128.781, 222.600, -1036.802], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.92 }, { kind: "swing", at: [-128.781, 222.600, -1036.802], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.44 }] },
  { name: "scroll-slip-13", moves: [{ kind: "swing", at: [-127.922, 222.600, -1037.494], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.00 }, { kind: "swing", at: [-127.922, 222.600, -1037.494], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.70 }, { kind: "swing", at: [-127.922, 222.600, -1037.494], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.82 }, { kind: "swing", at: [-127.922, 222.600, -1037.494], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.81 }] },
  { name: "scroll-slip-14", moves: [{ kind: "swing", at: [-127.046, 222.600, -1038.167], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.90 }, { kind: "swing", at: [-127.046, 222.600, -1038.167], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.60 }, { kind: "swing", at: [-127.046, 222.600, -1038.167], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.72 }, { kind: "swing", at: [-127.046, 222.600, -1038.167], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.18 }] },
  { name: "scroll-slip-15", moves: [{ kind: "swing", at: [-126.151, 222.600, -1038.820], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.80 }, { kind: "swing", at: [-126.151, 222.600, -1038.820], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.50 }, { kind: "swing", at: [-126.151, 222.600, -1038.820], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.62 }, { kind: "swing", at: [-126.151, 222.600, -1038.820], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.55 }] },
  { name: "scroll-slip-16", moves: [{ kind: "swing", at: [-125.239, 222.600, -1039.455], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.70 }, { kind: "swing", at: [-125.239, 222.600, -1039.455], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.40 }, { kind: "swing", at: [-125.239, 222.600, -1039.455], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.52 }, { kind: "swing", at: [-125.239, 222.600, -1039.455], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.92 }] },
  { name: "scroll-slip-17", moves: [{ kind: "swing", at: [-124.310, 222.600, -1040.070], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.60 }, { kind: "swing", at: [-124.310, 222.600, -1040.070], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.30 }, { kind: "swing", at: [-124.310, 222.600, -1040.070], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.42 }, { kind: "swing", at: [-124.310, 222.600, -1040.070], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.29 }] },
  { name: "scroll-slip-18", moves: [{ kind: "swing", at: [-123.362, 222.600, -1040.667], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.50 }, { kind: "swing", at: [-123.362, 222.600, -1040.667], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.20 }, { kind: "swing", at: [-123.362, 222.600, -1040.667], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.32 }, { kind: "swing", at: [-123.362, 222.600, -1040.667], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.66 }] },
  { name: "scroll-slip-19", moves: [{ kind: "swing", at: [-122.397, 222.600, -1041.244], axis: [0, 1, 0], angle: 7, period: 5.6, phase: 0.40 }, { kind: "swing", at: [-122.397, 222.600, -1041.244], axis: [0.7325, 0, -0.6807], angle: 2.4, period: 5.6, phase: 0.10 }, { kind: "swing", at: [-122.397, 222.600, -1041.244], axis: [0.6807, 0, 0.7325], angle: 1.5, period: 5.6, phase: 0.22 }, { kind: "swing", at: [-122.397, 222.600, -1041.244], axis: [0.6807, 0, 0.7325], angle: 0.5, period: 3.3, phase: 0.03 }] },
  // The forge: crumbs of rock that the qi wheel has lifted off the paving, four rings of them close round the ding.
  { name: "forge-grit-a", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.16, 0], period: 9.8, phase: 0.1 }, { kind: "spin", at: WHEEL.at, axis: [0.03, 1, -0.05], period: -71 }] },
  { name: "forge-grit-b", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.22, 0], period: 12.6, phase: 0.45 }, { kind: "spin", at: WHEEL.at, axis: [-0.05, 1, 0.02], period: -58 }] },
  { name: "forge-grit-c", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.18, 0], period: 8.4, phase: 0.7 }, { kind: "spin", at: WHEEL.at, axis: [0.02, 1, 0.06], period: -83 }] },
  { name: "forge-grit-d", clock: "wheel", moves: [{ kind: "drift", by: [0, 0.26, 0], period: 11.1, phase: 0.25 }, { kind: "spin", at: WHEEL.at, axis: [0.05, 1, 0.03], period: -49 }] },
  // The floating islands rise and sink on the qi that holds them, each at its own pace. Everything on one goes with it.
  { name: "isle-a", moves: [{ kind: "drift", by: [0, 1.4, 0], period: 37, phase: 0.1 }, { kind: "drift", by: [0.3, 0, 0.2], period: 53, phase: 0.4 }] },
  { name: "isle-b", moves: [{ kind: "drift", by: [0, 1.0, 0], period: 29, phase: 0.55 }, { kind: "drift", by: [-0.2, 0, 0.3], period: 47, phase: 0.2 }] },
  { name: "isle-c", moves: [{ kind: "drift", by: [0, 1.9, 0], period: 46, phase: 0.8 }, { kind: "drift", by: [0.4, 0, -0.2], period: 61, phase: 0.7 }] },
  { name: "isle-d", moves: [{ kind: "drift", by: [0, 0.7, 0], period: 25, phase: 0.3 }] },
  { name: "isle-e", moves: [{ kind: "drift", by: [0, 0.9, 0], period: 31, phase: 0.0 }] },
  { name: "isle-f", moves: [{ kind: "drift", by: [0, 0.6, 0], period: 27, phase: 0.65 }] },
  // Only the page hangs things on what follows, by name (scene/joins.ts), so new rows a pack is built with go above this line.
  // The log that strikes the mission hall's bell: it hangs still until somebody rings (scene/kicks.ts).
  { name: "mission-log", moves: [] },
  ...LANTERNS.map(([x, y, z, long], i): Mover => ({ name: `gate-lantern-${i}`, moves: [], hang: { at: [x, y, z], long } })),
];

export const moverId = (name: string) => {
  const i = MOVERS.findIndex((m) => m.name === name);
  if (i < 0) throw new Error(`no mover called ${name} in scene/movers.ts`);
  return i;
};

/** Three rows of four, row after row. */
export type Rows = number[];
const STILL: Rows = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function after(b: Rows, a: Rows): Rows {
  const out: Rows = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) out.push(b[r * 4] * a[c] + b[r * 4 + 1] * a[4 + c] + b[r * 4 + 2] * a[8 + c] + (c === 3 ? b[r * 4 + 3] : 0));
  return out;
}

export function around(at: Vec3, axis: Vec3, angle: number): Rows {
  const l = Math.hypot(...axis) || 1;
  const [x, y, z] = axis.map((v) => v / l);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const k = 1 - c;
  const m = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  const row = (r: number) => [m[r * 3], m[r * 3 + 1], m[r * 3 + 2], at[r] - (m[r * 3] * at[0] + m[r * 3 + 1] * at[1] + m[r * 3 + 2] * at[2])];
  return [...row(0), ...row(1), ...row(2)];
}

/** Where something that rides round a ring is after `seconds`. */
export function ridePlace({ ring, start }: { ring: Ring; start: number }, seconds: number): Vec3 {
  const a = (seconds / ring.period + start) * Math.PI * 2;
  const [x, z] = [ring.radius * Math.cos(a), ring.radius * Math.sin(a)];
  return [ring.at[0] + x, ring.at[1] - ring.dip[0] * x - ring.dip[1] * z, ring.at[2] + z];
}
const heading = (from: Vec3, to: Vec3) => Math.atan2(to[0] - from[0], to[2] - from[2]);
function rideRows(v: Extract<Move, { kind: "ride" }>, seconds: number): Rows {
  const to = ridePlace(v, seconds);
  const out = around(v.at, [0, 1, 0], heading(to, v.ring.eye) - heading(v.at, v.ring.eye));
  for (const k of [0, 1, 2]) out[k * 4 + 3] += to[k] - v.at[k];
  return out;
}
/** Where a mover's ride has taken a point beside it, without the mover's own turning and swaying: its lamp. */
export function rideAlong(name: string, p: Vec3, seconds: number): Vec3 {
  const ride = MOVERS.find((m) => m.name === name)?.moves.find((v) => v.kind === "ride");
  if (!ride) return p;
  const m = rideRows(ride, seconds);
  return [0, 4, 8].map((k) => m[k] * p[0] + m[k + 1] * p[1] + m[k + 2] * p[2] + m[k + 3]) as Vec3;
}

/** Where a mover has taken its parts after `seconds`, as three rows of four. */
export function moverRows(m: Mover, seconds: number): Rows {
  let out = STILL;
  for (const v of m.moves) {
    if (v.kind === "ride") {
      out = after(rideRows(v, seconds), out);
      continue;
    }
    const turn = (seconds / v.period + (v.phase ?? 0)) * Math.PI * 2;
    if (v.kind === "spin") out = after(around(v.at, v.axis, turn), out);
    else if (v.kind === "swing") out = after(around(v.at, v.axis, ((v.angle * Math.PI) / 180) * Math.sin(turn)), out);
    else {
      const s = Math.sin(turn);
      out = after([1, 0, 0, v.by[0] * s, 0, 1, 0, v.by[1] * s, 0, 0, 1, v.by[2] * s], out);
    }
  }
  return out;
}

/**
 * The table for the card: where every mover is now, then where it was a frame ago. `wheel`: the qi wheel's clock, now and
 * then. `kick`: what the visitor's hand adds to a mover's own way, now (0) and then (1) (scene/kicks.ts).
 */
export function fillMovers(into: Float32Array, now: number, before: number, list: readonly Mover[] = MOVERS, wheel: readonly [now: number, before: number] = [now, before], kick?: (m: Mover, when: 0 | 1) => Rows | null) {
  const put = (m: Mover, when: 0 | 1, at: number) => {
    const own = moverRows(m, m.clock ? wheel[when] : when ? before : now);
    const more = kick?.(m, when);
    into.set(more ? after(more, own) : own, at * 12);
  };
  list.slice(0, MAX_MOVERS).forEach((m, i) => {
    put(m, 0, i);
    put(m, 1, MAX_MOVERS + i);
  });
}
