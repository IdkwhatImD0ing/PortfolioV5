import type { Vec3 } from "../gpu/math";
import type { Moment } from "../stage";
import { MOON_KEYS, SUN_KEYS } from "./layout";

/** Direction towards the sun from a compass turn (degrees, 0 = where the flight heads, + = right) and a height. */
export function sunAt(turn: number, height: number): Vec3 {
  const a = (turn * Math.PI) / 180;
  const h = (height * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
}

type Row = [number, ...number[]];
/** Smooth curves through rows of [position, values...], without overshooting (monotone cubic). */
function through(rows: Row[], at: number): number[] {
  const n = rows.length;
  if (at <= rows[0][0]) return rows[0].slice(1);
  if (at >= rows[n - 1][0]) return rows[n - 1].slice(1);
  let i = 0;
  while (at > rows[i + 1][0]) i++;
  const h = rows[i + 1][0] - rows[i][0];
  const t = (at - rows[i][0]) / h;
  const rise = (k: number, c: number) => (rows[k + 1][c] - rows[k][c]) / (rows[k + 1][0] - rows[k][0]);
  const slope = (k: number, c: number) => {
    if (k === 0 || k === n - 1) return 0;
    const [a, b] = [rise(k - 1, c), rise(k, c)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return rows[i].slice(1).map((v, j) => {
    const c = j + 1;
    const w = rows[i + 1][c];
    const [a, b] = [slope(i, c) * h, slope(i + 1, c) * h];
    return v * (1 + 2 * t) * (1 - t) ** 2 + a * t * (1 - t) ** 2 + w * t * t * (3 - 2 * t) + b * t * t * (t - 1);
  });
}

/**
 * Light on Huangshan's summit on a clear morning, by the sun's height in degrees: lux facing the sun and its
 * colour, lux on flat ground from the sky and its colour (out/groundwork/sky-air-water.md, section 6).
 */
const SUNLIGHT: Row[] = [
  [-1.2, 0, 1, 0.16, 0],
  [-0.5, 130, 1, 0.18, 0],
  [0, 1100, 1, 0.21, 0],
  [1, 4900, 1, 0.28, 0.01],
  [3, 19200, 1, 0.46, 0.09],
  [6, 41000, 1, 0.62, 0.25],
  [7, 47200, 1, 0.65, 0.3],
  [10, 62000, 1, 0.71, 0.41],
  [20, 89000, 1, 0.79, 0.59],
  [40, 107000, 1, 0.84, 0.71],
];
const SKYLIGHT: Row[] = [
  [-18, 0.0006, 0.3, 0.45, 1],
  [-12, 0.008, 0.3, 0.45, 1],
  [-6, 3.4, 0.33, 0.45, 1],
  [-4, 59, 0.39, 0.49, 1],
  [-2, 330, 0.51, 0.59, 1],
  [1, 1500, 0.59, 0.7, 1],
  [3, 2500, 0.55, 0.69, 1],
  [6, 3900, 0.49, 0.65, 1],
  [10, 5300, 0.46, 0.62, 1],
  [20, 7600, 0.43, 0.58, 1],
  [40, 10500, 0.41, 0.56, 1],
];
function light(rows: Row[], height: number): Vec3 {
  // Lux runs over many powers of ten, so it is drawn on a logarithmic scale.
  const floor = rows === SUNLIGHT ? 1 : 1e-5;
  const lux = Math.max(0, Math.exp(through(rows.map((r): Row => [r[0], Math.log(r[1] + floor)]), height)[0]) - floor);
  const [, r, g, b] = through(rows, height);
  const k = lux / (0.2126 * r + 0.7152 * g + 0.0722 * b);
  return [r * k, g * k, b * k];
}

export const skyLightAt = (height: number) => light(SKYLIGHT, height);

/**
 * The sky is worked out in three colours; the table above came from twenty-one. This is what the first has to
 * be multiplied by to give the second (measured from the finished sky map).
 */
const SKY_FIX: Row[] = [
  [-14, 0.27, 0.56, 0.46],
  [-10, 0.15, 0.41, 0.34],
  [-8, 0.145, 0.31, 0.23],
  [-6, 0.23, 0.52, 0.5],
  [-5, 0.32, 0.65, 0.62],
  [-4, 0.44, 0.89, 0.85],
  [-2, 0.56, 1.06, 1.1],
  [-1, 0.6, 1.02, 1.06],
  [0, 0.71, 1.04, 1.05],
  [1, 0.82, 1.04, 1.02],
  [3, 1.0, 1.08, 1.02],
  [6, 1.2, 1.15, 1.04],
  [10, 1.34, 1.19, 1.05],
  [20, 1.48, 1.19, 1.05],
];

/** The camera's setting as photographers count it: one step up halves the picture's brightness. */
const exposureOf = (ev: number) => 1 / (1.2 * 2 ** ev);
/** The full moon against the sun, both seen from the same air. */
const MOON_PART = 2.5e-6;

/**
 * What is chosen by eye along the path. The meter follows the light by itself; `mood` darkens (+) or brightens
 * (-) in steps. Then: mist by the cloud (per metre), its falloff per metre, far haze (per metre), high cloud, the
 * moon's face (1 = white), wetness, puddles, saturation, contrast, lanterns.
 */
const LOOK: Row[] = [
  [27, 1.0, 0.0012, 0.06, 0.00008, 0.7, 1.6, 0.85, 0.52, 1.5, 1.34, 1.0],
  [44, 0.75, 0.0012, 0.05, 0.00008, 0.75, 1.8, 0.85, 0.52, 1.5, 1.34, 1.0],
  [56, -0.1, 0.004, 0.022, 0.0002, 0.7, 2.2, 0.82, 0.52, 1.34, 1.34, 0.8],
  [70, -0.15, 0.004, 0.02, 0.00024, 0.6, 2.2, 0.8, 0.52, 1.15, 1.38, 0.6],
  [93, -0.2, 0.004, 0.018, 0.00028, 0.6, 2.0, 0.75, 0.52, 1.12, 1.42, 0.5],
  [125, -0.45, 0.0042, 0.018, 0.0003, 0.6, 1.2, 0.72, 0.52, 1.12, 1.48, 0.45],
  [150, -0.6, 0.0052, 0.015, 0.0003, 0.55, 0.6, 0.7, 0.5, 1.22, 1.40, 0.4],
  // The terrace's cliff fills the picture here, in its own shade: the eye opens up to it.
  [180, -0.72, 0.0026, 0.022, 0.00028, 0.55, 0.6, 0.68, 0.5, 1.28, 1.36, 0.38],
  [217, -0.12, 0.0008, 0.04, 0.00028, 0.5, 0.6, 0.65, 0.5, 1.15, 1.45, 0.35],
  // Morning in the forge's shade: the meter would make it day, so it stays a step darker and the fire leads.
  [290, -0.1, 0.0016, 0.03, 0.0004, 0.45, 0.5, 0.6, 0.5, 1.15, 1.45, 0.4],
  [352, -0.05, 0.0012, 0.03, 0.0003, 0.45, 0.5, 0.6, 0.55, 1.18, 1.45, 0.45],
  [410, -0.4, 0.0018, 0.024, 0.00022, 0.45, 0.5, 0.45, 0.45, 1.25, 1.45, 0.35],
  // Late morning to noon: warm haze off the wet woods parts near from far, peak behind peak.
  [470, -0.7, 0.0018, 0.026, 0.00014, 0.45, 0.5, 0.35, 0.4, 1.36, 1.46, 0.3],
  [516, -0.75, 0.0016, 0.026, 0.00014, 0.45, 0.5, 0.3, 0.4, 1.38, 1.48, 0.3],
  [619, -0.85, 0.0016, 0.03, 0.00013, 0.45, 0.5, 0.1, 0.15, 1.38, 1.48, 0.35],
  [700, -0.8, 0.0018, 0.03, 0.00012, 0.45, 0.5, 0.15, 0.2, 1.38, 1.48, 0.3],
  [772, -0.8, 0.0018, 0.03, 0.00012, 0.45, 0.5, 0.3, 0.35, 1.38, 1.5, 0.35],
  [870, -0.75, 0.0018, 0.03, 0.00013, 0.5, 0.5, 0.3, 0.35, 1.36, 1.48, 0.35],
  // Afternoon into gold: long light, and dust in it.
  [974, -0.75, 0.0022, 0.028, 0.00016, 0.55, 0.6, 0.35, 0.4, 1.34, 1.48, 0.35],
  [1103, -0.55, 0.0026, 0.028, 0.0002, 0.6, 0.6, 0.45, 0.45, 1.32, 1.48, 0.35],
  [1208, -0.3, 0.0022, 0.034, 0.00012, 0.7, 0.7, 0.45, 0.45, 1.22, 1.5, 0.5],
  [1300, -0.2, 0.002, 0.034, 0.00014, 0.7, 0.8, 0.5, 0.45, 1.22, 1.46, 0.6],
  // Dusk, then night: the last red on the cliff's head, blue under it.
  [1380, 0.25, 0.0018, 0.035, 0.0002, 0.7, 1.0, 0.6, 0.5, 1.2, 1.45, 0.8],
  [1450, 1.15, 0.0016, 0.04, 0.00014, 0.5, 1.4, 0.55, 0.45, 1.12, 1.42, 0.9],
  [1560, 1.75, 0.0013, 0.045, 0.0001, 0.3, 2.2, 0.45, 0.45, 1.05, 1.4, 1.1],
  [1647, 1.5, 0.0012, 0.045, 0.0001, 0.35, 2.8, 0.45, 0.45, 1.02, 1.4, 1.1],
];

/**
 * How blue the shade is graded: 0 as by day, 1 as at dusk. The eye sees dusk bluer than the light is, since it
 * no longer trusts its red cones; a picture without this reads as brown.
 */
const COOL: Row[] = [
  [140, 0],
  [172, 0.45],
  [190, 0.4],
  [217, 0.1],
  [260, 0],
  [1208, 0],
  [1290, 0.35],
  [1330, 0.85],
  [1380, 1],
  [1450, 1],
  [1560, 0.9],
  [1647, 0.9],
];
/** How far the eye opens up in wide shade (passes/lens.ts). The first stretch was made without it. */
const LIFT: Row[] = [
  [140, 0],
  [168, 0.42],
  [188, 0.42],
  [217, 0.12],
  [240, 0.42],
  [300, 0.45],
  [352, 0.28],
  [420, 0.4],
  [1300, 0.45],
  [1350, 0.5],
  [1380, 0.36],
  [1647, 0.3],
];
/** How lumpy the cloud sea is (1 = as in the first stretch), and how far its last kilometres take on the sky's colour. */
const SEA: Row[] = [
  [217, 1, 0],
  [300, 1.1, 0.7],
  [516, 1.35, 0.8],
  [685, 1.6, 0.8],
  [974, 1.45, 0.8],
  [1208, 1.4, 0.85],
  [1380, 1.25, 0.9],
  [1647, 1.2, 1],
];
/** How much of the sky heaped clouds take. */
const HEAPS: Row[] = [
  [27, 0.55],
  [93, 0.5],
  [217, 0.5],
  [352, 0.6],
  [516, 0.68],
  [772, 0.62],
  [974, 0.6],
  [1103, 0.62],
  [1208, 0.4],
  [1380, 0.5],
  [1500, 0.35],
  [1647, 0.25],
];
/**
 * The colour of the clear sky is chosen, not measured, once the sun is up: jade blue over the green mountains by day, as in
 * the paintings, and as it is at both ends of the day. Multiplies SKY_FIX.
 */
const JADE: Row[] = [
  [217, 1, 1, 1],
  [300, 0.92, 1.0, 1.08],
  [440, 0.66, 0.96, 1.2],
  [516, 0.6, 0.94, 1.22],
  [870, 0.6, 0.95, 1.22],
  [974, 0.66, 0.96, 1.18],
  [1103, 0.82, 0.98, 1.1],
  [1208, 1, 1, 1],
];
/**
 * Nightfall. The meter opens thirtyfold within a few steps of the sun, and what is left of the day's red outlives its blue: left
 * alone, the sky swells once more after sunset and passes through violet. By the sun's height, what its red, green and blue are
 * multiplied by so that it only ever gets darker and stays blue (fitted to pictures of the open sky, frames 1390 to 1560). The
 * moon's light takes the green's share alone: it has its own colour, and amber clouds would turn olive.
 */
const NIGHTFALL: Row[] = [
  [-18.5, 1.161, 1.161, 1.161],
  [-17.5, 1.182, 1.182, 1.182],
  [-16.1, 1.174, 1.174, 1.174],
  [-15, 0.66, 1.128, 1.488],
  [-14.1, 0.495, 0.911, 1.065],
  [-12.9, 0.338, 0.617, 0.599],
  [-11.6, 0.394, 0.55, 0.521],
  [-10.2, 0.711, 0.764, 0.758],
  [-9, 1.238, 1.314, 1.372],
  [-7.8, 1.767, 2.041, 2.275],
  [-6.6, 1.298, 1.476, 1.507],
  [-5.6, 1.041, 1.18, 1.229],
  [-4.3, 1.027, 1.283, 1.412],
  [-3.2, 0.888, 1.064, 1.153],
  [-2, 0.954, 0.954, 0.954],
];
/** Below this height of the sun the moon is what lights the scene. */
export const NIGHT_FROM = -4.5;
/** Full night: what is left of the moonlit air's colour, and how much of the shade's light goes with it. */
const NIGHT = { air: [0.2, 0.17, 0.16] as Vec3, shade: 0.45 };
const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

const lum = (c: Vec3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const add = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

const silver = (c: Vec3): Vec3 => [lum(c) * 0.72, lum(c) * 0.98, lum(c) * 1.42];

/**
 * While the flight rests the day goes on by itself, so that shadows creep over the ground: so many frames of the path a
 * second, and no further than this ahead of the visitor. Scrolling on uses the lead up again; the sun never jumps back.
 */
export const DRIFT = { rate: 1.1, most: 70, easeIn: 2.5 };
/** The lead after a frame that moved the visitor by `went` frames of the path, or let him rest for `rested` seconds in all. */
export function driftOn(lead: number, went: number, rested: number, dt: number): number {
  const used = Math.max(0, lead - Math.abs(went));
  const slow = 1 - Math.min(1, used / DRIFT.most);
  return went !== 0 ? used : used + DRIFT.rate * Math.min(1, rested / DRIFT.easeIn) * Math.min(1, slow * 4) * dt;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The light at a point of the path. `ahead`: how far sun and moon are in front of the visitor (DRIFT), in frames. */
export function momentAt(at: number, ahead = 0): Moment {
  const [turn, height] = through(SUN_KEYS as Row[], at + ahead);
  const [moonTurn, moonHeight] = through(MOON_KEYS as Row[], at + ahead);
  const [mood, mist, fall, haze, high, face, wet, pools, saturation, contrast, lamps] = through(LOOK, at);
  const [cool] = through(COOL, at);
  const [lift] = through(LIFT, at);
  const [lumps, horizon] = through(SEA, at);
  const jade = through(JADE, at) as Vec3;
  // The moon takes over long after the last sunlight and before its own first, so the change of hands is dark.
  const night = height < NIGHT_FROM;
  // The sky's picture is one half, mirrored about the sun, and has the moon across from it. Once the last glow is gone it
  // turns about the moon instead.
  const dayDir = sunAt(turn + (moonTurn + 180 - turn) * smooth(-9, -15, height), height);
  // The meter would make moonlight a blue evening. In full night the air itself is nearly black and only what the moon
  // strikes is bright.
  const deep = smooth(-5, -13, height);
  const moonDir = sunAt(moonTurn, moonHeight);
  // It comes in as its rim does, not at a blow.
  const moonPart = height < -2 ? MOON_PART * smooth(-1.6, 1.4, moonHeight) : 0;
  const falling = through(NIGHTFALL, height);
  // A low moon is as orange as a low sun, but eyes in the dark see it silver.
  const moonlight = silver(light(SUNLIGHT, moonHeight));
  const sunLight = night ? add([0, 0, 0], moonlight, moonPart) : light(SUNLIGHT, height);
  const [sunSky, moonSky] = [skyLightAt(height), add([0, 0, 0], skyLightAt(moonHeight), moonPart)];
  const metered = add(sunSky, moonSky, 1);
  const skyLight = add(sunSky, moonSky, 1 - NIGHT.shade * deep);
  const fixMoon = through(SKY_FIX, moonHeight);
  const exposure = exposureOf(Math.log2(lum(metered) + 0.12 * lum(sunLight)) + mood);
  return {
    sunDir: night ? moonDir : dayDir,
    sunLight,
    skyLight,
    sunBounce: sunLight,
    sunRadius: 0.0075,
    exposure,
    haze: [mist, -40, fall, haze],
    cloud: [0, 1, lumps, 0.7],
    wind: [0.8, 0.3, 0.6],
    wet: [wet, pools, 0, 0],
    grade: [0.045, 0.22, 0.018, saturation],
    curve: [contrast, 0.42, lift, horizon],
    tintLow: mix([0.96, 1.0, 1.05], [0.83, 0.98, 1.21], cool),
    tintHigh: mix([1.03, 1.0, 0.96], [1.02, 1.0, 0.98], cool),
    air: [...(through(SKY_FIX, height).map((v, i) => v * jade[i] * falling[i]) as Vec3), high],
    heaps: through(HEAPS, at)[0],
    moonAir: [fixMoon[0] * 0.66, fixMoon[1] * 0.94, fixMoon[2] * 1.3].map((v, i) => v * falling[1] * (1 - deep * (1 - NIGHT.air[i]))) as Vec3,
    dayDir,
    moonPart,
    moonDir,
    moonRadius: 0.078,
    moonLight: [face / exposure, (face * 0.97) / exposure, (face * 0.9) / exposure],
    lamps,
  };
}
