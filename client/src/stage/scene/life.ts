import type { Vec3 } from "../gpu/math";
import type { AnswerName } from "./answers";
import { DRIPS, FLURRY, HERO, KOI_UP, PETAL, slotsOf, STREAMS } from "../wgsl/water-events";
import { BLOSSOM, COURT, FALL, POND, stopOf, stopPoint } from "./layout";
import { NIGHT_GLOWS, NIGHT_LIGHTS } from "./night-lights";
import { SENT } from "./sent";

/**
 * The small living things: petals, leaves, birds, cranes, fireflies, dust, butterflies, embers, sparks, smoke, koi, sky lanterns.
 *
 * One plain table. To give a stop its life, add entries to LIFE; nothing else has to change. Every entry has
 *
 *   kind     what it is (below)
 *   at       the middle of its place, world metres
 *   size     half of its place's width, height and depth, metres
 *   frames   first and last film frame it shows in. It comes and goes over `fade` frames inside them (10)
 *   count    how many on High. Medium draws 0.6 of them, Low 0.35, the first ones of the list
 *
 * and, where the kind's own numbers (KINDS in passes/life/tables.ts) do not fit,
 *
 *   as       another thing that moves the same way: ginkgo, bamboo, leaf, grass, paper or ash for what falls, drifts or lies
 *            (LOOKS in passes/life/tables.ts), hawk for a crane that soars, dragonfly for a butterfly
 *   carry    how much of the wind it takes along: 1 as it comes, 0 none, 3 a gale. Fallen things with some are stirred by it
 *   span     smallest and largest thing, metres (a petal's length, a bird's wings from tip to tip)
 *   speed    metres a second (a petal's sinking, a bird's flight, an ember's rise, a spark's start)
 *   life     seconds of one fall, ember, spark or thread of smoke
 *   tint     linear rgb: a colour for what is lit, light in the finished picture for what glows
 *   lift     how far a rising wind carries a falling petal before it sinks, metres
 *   floor    height where a falling petal lands and is gone
 *   heading  where a flock flies: degrees, 0 = -z, + = right
 *   start    how far along its way a flock or a crane is when the clock starts, 0 to 1
 *   by       [frame, share] pairs: how much of `count` shows at each frame (drift and dust)
 *   spots    [x, z, spread, share] in metres from `at`: where fallen petals gathered
 *   moon     cranes: they circle this many metres from the lens on the way to the moon, wherever the lens stands. `at` then only
 *            says where that is at the hold, for the tests
 *   keep     lanterns: places of the sky that stay free of them. Seen from `eye`, ovals of [turn, height, half width, half
 *            height] in degrees (turn: 0 = -z, + = right); and none comes nearer to the eye than `near` metres
 *
 * What `at` and `size` mean to each kind:
 *
 *   petals       the tree's crown. They let go there, tumble, and go with the wind
 *   drift        petals around the camera wherever it is: `at` is not used, `size` is the box ahead of the lens
 *   fallen       lying on flat ground at the height of `at`, by `spots`
 *   floating     the same on still water, slowly turning
 *   birds        a flock's way: `at` is its middle, size[0] half its length; it moves size[1] up or down and
 *                size[2] nearer or farther each time it comes round. Keep it 30 m over the cloud; the test beside
 *                passes/life/tables.ts says where it would hit rock
 *   cranes       circle `at` on an oval of size[0] by size[2], rising and sinking size[1]. Negative speed: leftwards
 *   butterflies  loops inside the place
 *   fireflies    hover inside the place and blink
 *   dust         around the camera like `drift`; only shows where the sun strikes it
 *   embers       rise out of `at` (a bowl of size[0] by size[2])
 *   sparks       burst out of `at` in an arc and fall
 *   smoke        `count` ribbons from `at`, size[1] tall, spreading to size[0] at the top
 *   swallows     each on its own wide, fast loops inside the place: swallows, swifts, bats
 *   flush        a handful of small birds that burst up from `at` every `life` seconds, swing out size[0] along `heading`,
 *                size[1] up and size[2] to the side, and come back to it. Put `at` just behind a roof's ridge: it hides them
 *   koi          backs of fish that go round in flat water at the height of `at`, on ovals within size[0] by size[2]
 *   motes        eight streams from the formation's columns into its sphere, `speed` = how far they bend on the way, size[1] = the
 *                sphere's height over the floor. They leave slowly and small and end fast and bright
 *   lanterns     sky lanterns rising out of the cloud under their place (or from `floor`), at `speed`, for `life` seconds,
 *                with the wind. at[1] is not a height but how far under the cloud's top they start (minus)
 *   lights       lit windows and lanterns far below at night, at `points`, still. They come up beyond 60 metres, where the real
 *                ones have become too small to see
 *   gusts        veils of dust that run low over a floor at the height of `at`, `carry` times as fast as the wind, on a
 *                strip of size[0] along it and size[2] across
 *   falls, riser, dips  petals, koi and dragonflies that touch water, at the moments of wgsl/water-events.ts, where the
 *                surface draws their rings. `start`: which of its STREAMS; `lift`: how many of the entry share its events
 *   drips        drops from the eaves, from `points` down to the court
 *
 * and what a tap sets free (`tap`: which, by its name in scene/answers.ts). Without one they are not there and cost nothing.
 * `lift` of them belong to each tap, `count` is twice that: two taps may still be under way at once
 *
 *   flurry       petals of the shaken blossom tree, some for the pond (wgsl/water-events.ts flurryAt)
 *   burst        loose stuff swept over the floor whose middle is `at` and that reaches size[0]; it flies size[1]
 *   ring         a wall of dust on the same floor: it gets size[1] high and runs size[2] far
 *   spray        sparks thrown up out of a bowl (size[0] wide) at `speed`. All of them fly at every tap: no `lift`
 *   sent         the lanterns the visitor sends up himself (scene/sent.ts); at and size are not used
 */
export type LifeKind = "petals" | "drift" | "fallen" | "floating" | "birds" | "cranes" | "butterflies" | "fireflies" | "dust" | "embers" | "sparks" | "smoke" | "swallows" | "flush" | "koi" | "motes" | "lanterns" | "gusts" | "lights" | "falls" | "riser" | "dips" | "drips" | "flurry" | "burst" | "ring" | "spray" | "sent";
export type LifeLook = "petal" | "ginkgo" | "bamboo" | "leaf" | "grass" | "paper" | "ash";

export interface LifeEntry {
  kind: LifeKind;
  at: Vec3;
  size: Vec3;
  frames: [number, number];
  count: number;
  fade?: number;
  span?: [number, number];
  speed?: number;
  life?: number;
  tint?: Vec3;
  lift?: number;
  floor?: number;
  heading?: number;
  start?: number;
  by?: [frame: number, share: number][];
  spots?: [x: number, z: number, spread: number, share: number][];
  points?: [x: number, y: number, z: number, size: number][];
  as?: LifeLook | "hawk" | "dragonfly";
  carry?: number;
  /** The tap that sets it free. */
  tap?: AnswerName;
  moon?: number;
  /** What is there anyway and answers a tap (scene/answers.ts): smoke and embers grow thicker for a while, cranes beat their wings. */
  on?: AnswerName;
  keep?: { eye: Vec3; free: [turn: number, height: number, wide: number, high: number][]; near: number }[];
}

const [FORGE, ARENA, MISSION, LIBRARY, STELES, SCROLL] = (["forge", "arena", "mission", "library", "steles", "scroll"] as const).map(stopOf);
/** Where the three ropes of metal strike their basins (blender/xianxia-sect/stage/forge/ding.py: SP). */
const POURS = [-45, 75, 195].map((a) => stopPoint(FORGE, 4.95 * Math.cos((a * Math.PI) / 180), -9 + 4.95 * Math.sin((a * Math.PI) / 180), 1.55));
/** What the sky lanterns leave free, from the last holds: the moon for all of them, the pavilion and the arch for the near ones; and the flight itself. */
const MOON: LifeEntry["keep"] = [
  { eye: [-18.3, 328.4, -1426.6], free: [[18.8, 12.5, 7, 6.5]], near: 24 },
  { eye: [-21.3, 333, -1444.4], free: [[20.3, 16.4, 7, 6.5]], near: 20 },
];
const KEEP: LifeEntry["keep"] = [
  ...MOON,
  { eye: [-18.3, 328.4, -1426.6], free: [[14, -1, 11, 11]], near: 24 },
  { eye: [74.7, 325.3, -1420], free: [[-43, 2, 15, 10]], near: 22 },
  ...([[126.3, 284.7, -1354.6], [101.8, 312.8, -1402.8], [42.4, 328, -1418.9], [16.4, 329, -1418.2], [-4.1, 328.8, -1421.2]] as Vec3[]).map((eye) => ({ eye, free: [], near: 18 })),
];

export const LIFE: LifeEntry[] = [
  // ---- everywhere on the flight: what the wind brings past the lens. The gorge lies in shade and has none.
  {
    kind: "drift", at: [0, 0, 0], size: [6.5, 4.4, 6.5], frames: [27, 285], count: 340,
    by: [[27, 0], [44, 0.05], [62, 0.14], [78, 0.34], [93, 0.55], [128, 0.6], [146, 0.2], [160, 0], [180, 0], [196, 0.5], [210, 1], [235, 0.8], [262, 0.2], [285, 0]],
  },
  { kind: "dust", at: [0, 0, 0], size: [7, 4.5, 7], frames: [58, 285], count: 260, by: [[58, 0], [76, 0.8], [125, 1], [150, 0.3], [165, 0.2], [195, 1], [240, 0.8], [285, 0]] },

  // ---- the stair before sunrise
  { kind: "fireflies", at: [-14.5, 12, 88], size: [5, 14, 40], frames: [20, 57], count: 44, fade: 12 },
  { kind: "fireflies", at: [15, 12, 88], size: [5, 14, 40], frames: [20, 57], count: 38, fade: 12 },
  { kind: "birds", at: [-60, 86, -40], size: [130, 5, 5], frames: [20, 78], count: 11, heading: 72, start: 0.42, span: [1.7, 2], speed: 9 },

  // ---- the court
  { kind: "petals", at: [-29.3, 43.6, -18], size: [3.4, 1.7, 3.4], frames: [58, 175], count: 110, floor: COURT.y, life: 11 },
  { kind: "petals", at: [29.4, 43.6, -8], size: [3.2, 1.6, 3.2], frames: [58, 160], count: 60, floor: COURT.y, life: 9 },
  {
    kind: "fallen", at: [0, COURT.y + 0.012, 0], size: [27, 0, 42], frames: [56, 200], count: 1250, fade: 16,
    // Under the two young cherries, then downwind of whatever breaks the wind: lanterns, burner, balustrade, gate.
    spots: [
      [-23, -19, 4.5, 0.17], [-16, -24, 5, 0.15], [-22, -33, 4, 0.08], [-6, -31, 4, 0.1], [-5.6, -25.4, 1.1, 0.04], [5, -31, 4, 0.08],
      [14, -27, 5, 0.06], [22, -12, 4, 0.07], [24.5, -3, 2.5, 0.05], [1.9, -12.4, 1.5, 0.04], [-5.8, -11.5, 1, 0.03], [-9, -8, 5, 0.04], [9.6, 2.6, 0.9, 0.02], [2, 6, 14, 0.07],
    ],
  },
  { kind: "embers", at: [0, 42.5, -14], size: [0.62, 0.1, 0.62], frames: [60, 200], count: 26 },
  { kind: "smoke", at: [0, 43.3, -14], size: [1.5, 6.2, 1.5], frames: [60, 205], count: 5 },
  // Over the gorge, left of the bridge: white before the shaded cliff, then right below the lens as it crosses.
  { kind: "cranes", at: [-64, 50, -88], size: [24, 3, 22], frames: [62, 205], count: 3, start: 0.1, fade: 14 },
  { kind: "birds", at: [0, 98, -153], size: [170, 5, 5], frames: [66, 176], count: 13, heading: -111, start: 0.3, span: [1.7, 2], speed: 9 },

  // ---- the terrace
  { kind: "petals", at: [BLOSSOM[0], 75.2, BLOSSOM[2]], size: [6.2, 1.9, 6.2], frames: [150, 285], count: 170, floor: 70.4, life: 9 },
  { kind: "petals", at: [BLOSSOM[0] + 2, 75.8, BLOSSOM[2] + 2], size: [5.4, 1.6, 5.4], frames: [150, 285], count: 190, life: 24, lift: 7, speed: 0.55 },
  {
    kind: "floating", at: [POND.center[0], POND.center[1] + 0.006, POND.center[2]], size: [22, 0, 20], frames: [160, 285], count: 900, fade: 16,
    // Rafts along the shore the wind drives them to, and a few still on their way.
    spots: [
      [8.6, -15.4, 1.4, 0.08], [11.4, -13.9, 1.4, 0.11], [15, -13.3, 1.4, 0.11], [17, -10.6, 1.5, 0.12], [18.8, -6.8, 1.5, 0.11], [20.4, -3, 1.4, 0.08], [21.3, 1.4, 1.3, 0.06],
      [13, -10, 2.4, 0.07], [16, -4, 2.2, 0.06], [14.5, 4, 3, 0.07], [6, -11, 4, 0.05], [6, 2, 9, 0.08],
    ],
  },
  { kind: "embers", at: [-100.6, 73.3, -204.5], size: [0.3, 0.06, 0.3], frames: [175, 285], count: 9, span: [0.008, 0.016], on: "CENSER" },
  { kind: "smoke", at: [-100.6, 74.9, -204.5], size: [1.2, 6.5, 1.2], frames: [165, 285], count: 5, on: "CENSER" },
  { kind: "butterflies", at: [-88, 73.6, -214], size: [6, 1.6, 5], frames: [176, 285], count: 5 },
  { kind: "butterflies", at: [-65, 85.9, -154.5], size: [2.2, 0.8, 1.4], frames: [203, 232], count: 2, fade: 5 },
  { kind: "cranes", at: [-58, 92, -230], size: [27, 3, 24], frames: [172, 285], count: 3, start: 0.62, fade: 14 },
  { kind: "birds", at: [-100, 103, -318], size: [150, 6, 8], frames: [174, 262], count: 15, heading: 44, start: 0.3, span: [1.7, 2], speed: 9 },

  // ==== the other nine stops ====

  // ---- everywhere on the way: motes in the sun, and what the wind brings past the lens
  { kind: "dust", at: [0, 0, 0], size: [7, 4.5, 7], frames: [380, 1330], count: 240, fade: 20, by: [[380, 0], [430, 0.7], [560, 0.8], [760, 1], [900, 0.8], [974, 1], [1060, 0.7], [1150, 0.9], [1330, 0.4]] },
  { kind: "drift", at: [0, 0, 0], size: [7.5, 4.8, 7.5], as: "leaf", frames: [236, 720], count: 90, by: [[236, 0], [275, 0.45], [300, 0.1], [330, 0], [395, 0.1], [430, 0.7], [490, 1], [560, 0.9], [640, 0.7], [720, 0]] },
  { kind: "drift", at: [0, 0, 0], size: [6.5, 4.4, 6.5], frames: [715, 905], count: 380, by: [[715, 0], [750, 0.4], [775, 0.8], [835, 0.8], [880, 0.35], [905, 0]] },
  { kind: "drift", at: [0, 0, 0], size: [8, 5, 8], as: "ginkgo", frames: [905, 1070], count: 330, by: [[905, 0], [930, 0.3], [955, 0.8], [980, 1], [1030, 0.9], [1050, 0.3], [1070, 0]] },
  { kind: "drift", at: [0, 0, 0], size: [8, 5, 8], as: "bamboo", frames: [1045, 1190], count: 90, by: [[1045, 0], [1070, 0.7], [1100, 1], [1150, 0.7], [1190, 0]] },
  { kind: "drift", at: [0, 0, 0], size: [6.5, 4.4, 6.5], frames: [1060, 1200], count: 90, by: [[1060, 0], [1085, 0.7], [1130, 1], [1165, 0.5], [1200, 0]] },
  { kind: "drift", at: [0, 0, 0], size: [6.5, 4.4, 6.5], frames: [1350, 1510], count: 70, by: [[1350, 0], [1375, 0.6], [1420, 1], [1470, 0.5], [1510, 0]] },

  // ---- forge: fire out of the shade into the sun
  { kind: "embers", at: [107.7, 103.6, -329.8], size: [2.3, 0.4, 2.3], frames: [215, 470], count: 560, life: 6, speed: 4.4, span: [0.035, 0.085], fade: 20 },
  { kind: "embers", at: [107.7, 106, -329.8], size: [2.6, 1, 2.6], frames: [215, 470], count: 480, life: 15, speed: 3.6, span: [0.045, 0.095], tint: [13, 4, 0.6], fade: 20 },
  { kind: "embers", at: [104, 97, -323], size: [17, 1.5, 17], frames: [285, 430], count: 170, life: 9, speed: 1.1, span: [0.014, 0.03], fade: 16 },
  { kind: "embers", at: [140.9, 121.2, -365.8], size: [0.7, 0.3, 0.7], frames: [225, 470], count: 60, life: 5, speed: 3.4, span: [0.04, 0.07], fade: 20 },
  { kind: "embers", at: [152.5, 121.2, -349.5], size: [0.7, 0.3, 0.7], frames: [225, 470], count: 60, life: 5, speed: 3.4, span: [0.04, 0.07], fade: 20 },
  { kind: "sparks", at: stopPoint(FORGE, 18.4, -1.4, 1.35), size: [0.1, 0.1, 0.1], frames: [300, 420], count: 46, speed: 5, life: 1.5 },
  { kind: "sparks", at: stopPoint(FORGE, -18.6, -1.6, 1.35), size: [0.1, 0.1, 0.1], frames: [300, 420], count: 46, speed: 5, life: 1.7 },
  ...POURS.map((at, i): LifeEntry => ({ kind: "sparks", at, size: [0.1, 0.1, 0.1], frames: [290, 420], count: 48, speed: 3.1, life: 0.8 + 0.1 * i, span: [0.02, 0.045], tint: [16, 7.5, 1.8] })),
  { kind: "drift", at: [0, 0, 0], size: [9, 5.5, 9], as: "ash", frames: [285, 435], count: 210, speed: -0.22, by: [[285, 0], [320, 0.6], [352, 1], [390, 0.8], [435, 0]] },
  { kind: "birds", at: [62, 170, -585], size: [150, 5, 8], frames: [236, 372], count: 12, heading: 118, start: 0.2, span: [1.7, 2], speed: 9, fade: 16 },

  // Crows in the warm air behind the workshops
  { kind: "swallows", at: [66, 116, -402], size: [17, 7, 15], frames: [352, 452], count: 9, speed: 6.5, span: [0.85, 1], tint: [0.014, 0.014, 0.017], fade: 14 },

  // ---- between forge and arena: kites over the gorge
  { kind: "cranes", as: "hawk", at: [38, 168, -450], size: [25, 4, 22], frames: [385, 500], count: 2, start: 0.3, speed: 9, fade: 16 },
  { kind: "swallows", at: [22, 122, -412], size: [30, 9, 26], frames: [420, 510], count: 9, speed: 11, fade: 14 },

  // ---- arena: one wind over the bare rock
  { kind: "drift", at: [0, 0, 0], size: [10, 4, 10], as: "grass", frames: [455, 592], count: 110, carry: 3.2, speed: 0.3, span: [0.05, 0.12], tint: [0.44, 0.40, 0.29], by: [[455, 0], [495, 0.8], [516, 1], [560, 0.8], [592, 0]] },
  { kind: "petals", as: "grass", at: [-52, 120.3, -492], size: [30, 0.7, 26], frames: [470, 560], count: 260, carry: 3.6, speed: 0.1, life: 6, lift: 0.5, floor: 119.4, span: [0.08, 0.17], tint: [0.44, 0.40, 0.29], fade: 14 },
  { kind: "dust", at: [0, 0, 0], size: [9, 3.6, 9], frames: [470, 590], count: 240, carry: 9, span: [0.003, 0.008], fade: 16 },
  { kind: "cranes", as: "hawk", at: [-58, 151, -510], size: [21, 3, 19], frames: [445, 562], count: 2, start: 0.1, speed: 8.5, span: [1.8, 2.1], fade: 14 },
  { kind: "birds", at: [-190, 176, -640], size: [160, 6, 8], frames: [505, 640], count: 13, heading: 62, start: 0.35, span: [1.7, 2], speed: 9, fade: 16 },

  // ---- mission hall: orders torn loose, swallows round the bell, sparrows off the roof
  { kind: "petals", as: "paper", at: stopPoint(MISSION, 0, -31.5, 6), size: [10, 2.4, 10], frames: [560, 672], count: 26, life: 13, lift: 6, speed: 0.75, floor: 139.8 },
  { kind: "petals", as: "paper", at: stopPoint(MISSION, 14, -33, 4), size: [5, 1.6, 5], frames: [575, 672], count: 18, life: 11, lift: 4, speed: 0.7, floor: 139.8 },
  { kind: "drift", at: [0, 0, 0], size: [15, 8, 15], as: "paper", frames: [575, 690], count: 5, speed: 0.4, fade: 16 },
  { kind: "swallows", at: [-119, 159, -624], size: [17, 6, 17], frames: [545, 730], count: 14, speed: 10, span: [0.38, 0.46], fade: 14 },
  { kind: "flush", at: [-160, 158.5, -652], size: [16, 8, 12], frames: [560, 690], count: 16, heading: 60, life: 24, start: 0.3 },
  { kind: "flush", at: stopPoint(MISSION, 2, -28, 8.2), size: [9, 6, 9], frames: [570, 668], count: 9, heading: 20, life: 31, start: 0.8 },

  // ---- the long stair to the library, over the cloud
  { kind: "cranes", at: [-79, 172, -720], size: [28, 3.5, 20], frames: [650, 742], count: 5, start: 0.1, fade: 14 },
  { kind: "birds", at: [40, 215, -930], size: [170, 6, 8], frames: [640, 765], count: 15, heading: 78, start: 0.4, span: [1.7, 2], speed: 9, fade: 16 },

  // ---- library: petals, white cranes before the black mountain, dragonflies
  { kind: "petals", at: stopPoint(LIBRARY, -14, -26, 7), size: [10, 2.6, 10], frames: [715, 880], count: 260, floor: LIBRARY.at[1] - 0.2, life: 12, lift: 2 },
  { kind: "petals", at: stopPoint(LIBRARY, 17, -22, 7), size: [9, 2.4, 9], frames: [715, 880], count: 200, floor: LIBRARY.at[1] - 0.2, life: 12, lift: 2 },
  { kind: "cranes", at: [146, 190, -838], size: [25, 3.5, 20], frames: [715, 850], count: 5, start: 0.55, fade: 14 },
  { kind: "swallows", at: [132, 208, -768.6], size: [21, 9, 21], frames: [715, 930], count: 12, speed: 10, fade: 14 },
  { kind: "butterflies", as: "dragonfly", at: stopPoint(LIBRARY, -21, -15, 1.1), size: [6.5, 0.7, 6.5], frames: [745, 850], count: 14 },
  { kind: "butterflies", at: stopPoint(LIBRARY, -9, -30, 2), size: [5, 1.4, 5], frames: [745, 850], count: 6 },
  { kind: "birds", at: [170, 270, -1110], size: [170, 6, 8], frames: [815, 930], count: 17, heading: 96, start: 0.35, span: [1.7, 2], speed: 9, fade: 16 },
  { kind: "cranes", at: [10, 209, -1005], size: [28, 4, 24], frames: [868, 975], count: 3, start: 0.2, fade: 14 },

  // ---- stele forest: the ginkgo's gold, all the way down the aisle
  { kind: "petals", as: "ginkgo", at: [-7.7, 203, -934], size: [11, 8, 11], frames: [905, 1062], count: 620, life: 19, floor: STELES.at[1], carry: 0.7, span: [0.075, 0.2] },
  { kind: "petals", as: "ginkgo", at: stopPoint(STELES, 0, 6, 14.5), size: [19, 5, 19], frames: [905, 1062], count: 1300, life: 20, span: [0.075, 0.2], floor: STELES.at[1], carry: 0.55 },
  { kind: "petals", as: "ginkgo", at: stopPoint(STELES, 0, -20, 11), size: [15, 4, 15], frames: [905, 1062], count: 800, life: 16, span: [0.07, 0.185], floor: STELES.at[1], carry: 0.55 },
  {
    kind: "fallen", as: "ginkgo", at: [STELES.at[0], STELES.at[1] + 0.02, STELES.at[2]], size: [42, 0, 42], frames: [900, 1064], count: 1500, fade: 16, carry: 1,
    // Down the aisle, thicker towards the tree, and before the pavilion's steps.
    spots: ([[0, -36, 5, 0.06], [0, -28, 5, 0.1], [0, -20, 5, 0.12], [0, -12, 5, 0.13], [0, -4, 5.5, 0.14], [0, 4, 6, 0.15], [0, 11, 6.5, 0.16], [-9, 0, 7, 0.07], [9, 0, 7, 0.07]] as const).map(([x, y, r, k]): [number, number, number, number] => {
      const p = stopPoint(STELES, x, y);
      return [p[0] - STELES.at[0], p[2] - STELES.at[2], r, k];
    }),
  },
  { kind: "birds", at: [-130, 246, -1130], size: [150, 6, 8], frames: [935, 1065], count: 13, heading: 58, start: 0.35, span: [1.7, 2], speed: 9, fade: 16 },

  // ---- jade slips: green and white butterflies, bamboo
  { kind: "butterflies", at: [-94.5, 219.6, -1014.5], size: [5, 1.7, 4.5], frames: [1062, 1118], count: 11, span: [0.15, 0.2], tint: [0.88, 0.9, 0.84], fade: 14 },
  { kind: "butterflies", at: [-91.5, 219.2, -1015], size: [5, 1.6, 4.5], frames: [1062, 1118], count: 11, span: [0.15, 0.2], tint: [0.3, 0.75, 0.26], fade: 14 },
  { kind: "petals", as: "bamboo", at: stopPoint(SCROLL, 13, 18, 9), size: [10, 3, 10], frames: [1040, 1175], count: 150, life: 13, floor: SCROLL.at[1] },
  { kind: "swallows", at: [-112, 226, -1078], size: [22, 7, 22], frames: [1080, 1195], count: 9, speed: 10, fade: 14 },
  { kind: "cranes", at: [-28, 262, -1190], size: [30, 4, 26], frames: [1115, 1225], count: 4, start: 0.4, fade: 14 },

  // ---- formation: motes drawn into the machine, cranes far below the visitor
  { kind: "motes", at: [65, 220.6, -1195], size: [44, 10.6, 44], frames: [1120, 1400], count: 250, speed: 0.42, life: 11, span: [0.12, 0.46], tint: [12, 6.8, 2], fade: 24 },
  { kind: "cranes", at: [44, 292, -1178], size: [31, 3, 25], frames: [1205, 1335], count: 5, start: 0.6, fade: 12 },
  ...[[43.7, 225, -1159.1], [25.1, 225, -1182.6]].map((at): LifeEntry => ({ kind: "embers", at: at as Vec3, size: [1, 0.3, 1], frames: [1120, 1360], count: 60, life: 5, speed: 3, span: [0.05, 0.09], fade: 20 })),
  { kind: "birds", at: [268, 274, -1262], size: [120, 5, 6], frames: [1285, 1362], count: 13, heading: 40, start: 0.4, span: [1.7, 2], speed: 9, fade: 14 },

  // ---- cave abode: fireflies, bats, koi
  { kind: "fireflies", at: [185, 252.6, -1334], size: [25, 2.6, 19], frames: [1335, 1500], count: 170, fade: 18, span: [0.045, 0.075] },
  { kind: "fireflies", at: [205, 252, -1336], size: [11, 2, 9], frames: [1335, 1470], count: 60, fade: 18, span: [0.045, 0.075] },
  { kind: "fireflies", at: [194, 262, -1312], size: [14, 6, 12], frames: [1365, 1470], count: 46, fade: 16, span: [0.022, 0.035] },
  { kind: "swallows", at: [158, 283, -1330], size: [24, 9, 15], frames: [1325, 1500], count: 26, speed: 8, lift: 0.45, span: [0.34, 0.46], tint: [0.012, 0.011, 0.013], fade: 16 },
  { kind: "petals", at: [176.6, 256.5, -1357.3], size: [4, 1.8, 4], frames: [1345, 1490], count: 130, life: 9, floor: 250.2 },
  { kind: "koi", at: [FALL.pool[0], FALL.pool[1] + 0.02, FALL.pool[2]], size: [8, 0, 8], frames: [1335, 1470], count: 15 },

  // ---- up the last stair into the night
  { kind: "swallows", at: [131, 281, -1391], size: [19, 7, 15], frames: [1405, 1530], count: 16, speed: 8, lift: 0.45, span: [0.34, 0.46], tint: [0.012, 0.011, 0.013], fade: 16 },
  { kind: "fireflies", at: [128, 268, -1385], size: [26, 12, 26], frames: [1455, 1560], count: 60, fade: 18, span: [0.03, 0.05] },
  { kind: "fireflies", at: [6, 322.5, -1466], size: [24, 2, 16], frames: [1560, 1729], count: 34, fade: 20, span: [0.03, 0.045] },

  // ---- summit: the sky lanterns of the whole sect
  // Near ones, left of the pavilion and over the open cloud: as big as a barrel, with the flame to be seen. They live long
  // enough to leave the picture at the top: none goes out before the visitor's eyes.
  { kind: "lanterns", at: [-58, -10, -1486], size: [30, 0, 30], frames: [1490, 1800], count: 150, life: 240, carry: 0.4, keep: KEEP, fade: 30, span: [1.35, 1.8] },
  { kind: "lanterns", at: [-34, -10, -1392], size: [40, 0, 24], frames: [1490, 1800], count: 48, life: 240, carry: 0.4, keep: KEEP, fade: 30, span: [1.35, 1.8] },
  { kind: "lanterns", at: [62, -10, -1520], size: [34, 0, 30], frames: [1490, 1800], count: 48, life: 240, carry: 0.4, keep: KEEP, fade: 30, span: [1.35, 1.8] },
  // Farther out over the cloud.
  { kind: "lanterns", at: [-90, -10, -1620], size: [170, 0, 100], frames: [1475, 1800], count: 250, life: 300, speed: 0.85, carry: 0.6, keep: MOON, fade: 30 },
  { kind: "lanterns", at: [-230, -10, -1450], size: [120, 0, 130], frames: [1475, 1800], count: 145, life: 300, speed: 0.85, carry: 0.6, keep: MOON, fade: 30 },
  // Like stars, all round, and thickest over the stops the flight came by.
  { kind: "lanterns", at: [-40, -10, -2000], size: [620, 0, 330], frames: [1470, 1800], count: 460, life: 420, speed: 0.95, carry: 0.6, keep: MOON, fade: 30 },
  { kind: "lanterns", at: [-560, -10, -1520], size: [260, 0, 420], frames: [1470, 1800], count: 210, life: 420, speed: 0.95, carry: 0.6, keep: MOON, fade: 30 },
  { kind: "lanterns", at: [420, -10, -1620], size: [250, 0, 330], frames: [1470, 1800], count: 150, life: 420, speed: 0.95, carry: 0.6, keep: MOON, fade: 30 },
  // Whoever turns round sees every window and lantern of the way he came, back to the gate; over each place its own glow.
  ...Object.values(NIGHT_LIGHTS).map((points): LifeEntry => ({ kind: "lights", at: [0, 0, 0], size: [0, 0, 0], points, frames: [1440, 1800], fade: 40, count: points.length })),
  { kind: "lights", at: [0, 0, 0], size: [0, 0, 0], points: NIGHT_GLOWS, frames: [1440, 1800], fade: 40, count: NIGHT_GLOWS.length, span: [2, 34], tint: [0.27, 0.105, 0.028] },
  { kind: "lanterns", at: [20, -10, -1000], size: [260, 0, 380], frames: [1470, 1800], count: 360, life: 300, speed: 0.85, carry: 0.6, fade: 30 },
  // Two cranes before the moon, the last picture of the flight: at any moment one of them is wholly inside the disc.
  { kind: "cranes", at: [0.9, 341.4, -1482], size: [4.6, 1, 14], moon: 60, frames: [1575, 1800], count: 2, start: 0.1, speed: 4.6, span: [3.5, 3.7], fade: 16, on: "CRANE" },

  // ---- what touches water: petals, koi and dragonflies on the three ponds, drops off the eaves of the gates
  ...STREAMS.map((s, i): LifeEntry => {
    const kind = s.kind === PETAL || s.kind === HERO ? "falls" : s.kind === KOI_UP ? "riser" : "dips";
    // Each pond's run while the flight can see it.
    const frames: [number, number] = ([[80, 320], [690, 900], [1320, 1490]] as const)[s.pond].slice() as [number, number];
    const many = kind === "falls" ? slotsOf(s) : 2;
    return { kind, at: [s.x, [POND.center[1], stopPoint(stopOf("library"), 0, 0, -0.35)[1], FALL.pool[1]][s.pond], s.z], size: [30, 8, 30], frames, count: many, start: i, lift: many };
  }),
  { kind: "drips", at: [0, COURT.y, 0], size: [20, 24, 40], frames: [50, 185], count: DRIPS.length, points: DRIPS.map(([x, y, z]): [number, number, number, number] => [x, y, z, 1]) },
  // ---- what a tap sets free: the blossom's flurry, and the dust and leaves before the wave of the great sword
  { kind: "flurry", tap: "BLOSSOM", at: [BLOSSOM[0] - 2, 75, BLOSSOM[2] + 14], size: [24, 8, 26], frames: [120, 320], count: FLURRY * 2, lift: FLURRY },
  { kind: "ring", tap: "SWORD", at: [ARENA.at[0], ARENA.at[1], ARENA.at[2]], size: [45, 1.4, 62], frames: [400, 640], count: 252, lift: 126 },
  { kind: "burst", tap: "SWORD", as: "leaf", at: [ARENA.at[0], ARENA.at[1], ARENA.at[2]], size: [45, 40, 45], frames: [400, 640], count: 520, lift: 260, span: [0.12, 0.26], tint: [0.5, 0.2, 0.06] },
  { kind: "burst", tap: "SWORD", as: "grass", at: [ARENA.at[0], ARENA.at[1], ARENA.at[2]], size: [45, 48, 45], frames: [400, 640], count: 280, lift: 140, span: [0.14, 0.3], tint: [0.44, 0.4, 0.29] },
  // And the ginkgo's gold, blown off the path before the steles.
  { kind: "burst", tap: "LETTERS", as: "ginkgo", at: [STELES.at[0], STELES.at[1], STELES.at[2]], size: [66, 48, 66], frames: [860, 1070], count: 600, lift: 300, span: [0.1, 0.22] },
  // Koi under the lily-free water of the terrace pond.
  { kind: "koi", at: [POND.center[0] + 8, POND.center[1] + 0.012, POND.center[2] - 6], size: [8, 0, 6], frames: [110, 300], count: 9, span: [0.6, 0.9] },

  // ---- the sparks of a stoked fire, and the lanterns the visitor lights
  { kind: "spray", tap: "FIRE", at: [107.7, 103.2, -329.8], size: [2.3, 0.3, 2.3], frames: [225, 470], count: 900 },
  { kind: "spray", tap: "CENSER", at: [-100.6, 73.5, -204.5], size: [0.3, 0.05, 0.3], frames: [165, 285], count: 100, speed: 3.6, life: 1.5, span: [0.008, 0.02] },
  { kind: "sent", at: [0, 330, -1500], size: [60, 40, 60], frames: [1480, 1800], fade: 16, count: SENT, span: [1.6, 1.9] },
];
