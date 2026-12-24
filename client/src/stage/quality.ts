/**
 * What each quality level draws, in plain numbers (no WebGPU in here). The page's levels and their screen sizes are in
 * sect-scene.ts; what they cost and how that was found out is in docs/scene/quality-levels.md.
 */
export interface StageQuality {
  /** Drawing size as a part of the canvas size. */
  renderScale: number;
  shadowSize: number;
  /** Largest error of a level of detail, in pixels. */
  lodPixels: number;
  /** Things smaller than this many pixels are left out. */
  minPixels: number;
  /** How far each of the four sun shadow maps reaches, metres. */
  cascades: number[];
  /** Largest error of a shadow's level of detail, in pixels of its map. */
  shadowError: number;
  /** Things smaller than this many pixels of a shadow map throw none into it. */
  shadowMin: number;
  /** A map is drawn anew every so many frames; between them the last one stands. */
  shadowEvery: number[];
  /** Sharpness of a texture seen at a slant. */
  aniso: number;
  /** Side of the pictures that hold the relief, as a part of the colours' side. */
  bumps: number;
  /** Fewer samples for soft shadows, mirrors and the darkening where surfaces meet (passes/lighting.ts LEAN). */
  lean: boolean;
  /** Room on the card, fixed when the stage is made (geo/geometry.ts GeometryCaps). */
  room: { /** Corners of triangles, and how many of them are for solid things (the others are for leaves). */ indices: number; solid: number; chunks: number; visible: number; hidden: number };
  /** Sky, clouds and mist (passes/air.ts AIR). */
  air?: "high" | "medium" | "low";
  /** The part of the petals, birds and other small living things that is drawn, 0 to 1. */
  life?: number;
  /**
   * Set for devices with little memory (docs/scene/phone-memory.md). A phone's browser gives the page's graphics process
   * about 300 MB, and shaders under construction are most of what is in there.
   */
  thrift?: Thrift;
  /** Cloth: small steps a second, and how far off it still moves, as a part of how far one sees it (passes/cloth.ts). */
  cloth?: { rate: number; share: number };
}

export interface Thrift {
  /** Shaders built side by side. */
  builds: number;
  /** Pictures and packs unpacked or on their way to the card at one time. */
  loads: number;
  /** Threads that unpack them. */
  workers: number;
  /** Largest side of the pictures of walls, floors and rock. */
  tiles: number;
}

export const HIGH: StageQuality = {
  renderScale: 1,
  shadowSize: 2048,
  lodPixels: 1,
  minPixels: 1.2,
  cascades: [24, 90, 330, 1500],
  shadowError: 1,
  shadowMin: 3,
  // The two far maps take turns: half a millisecond at the heaviest places, and nobody sees a far shadow move at 60 a second.
  shadowEvery: [1, 1, 2, 2],
  aniso: 8,
  lean: false,
  bumps: 1,
  room: { indices: 24_000_000, solid: 12_000_000, chunks: 262_144, visible: 196_608, hidden: 262_144 },
  air: "high",
  life: 1,
  cloth: { rate: 480, share: 1 },
};
export const MEDIUM: StageQuality = {
  ...HIGH,
  renderScale: 0.75,
  shadowSize: 1536,
  lodPixels: 1.5,
  minPixels: 1.6,
  shadowMin: 4,
  shadowEvery: [1, 1, 2, 2],
  aniso: 4,
  air: "medium",
  life: 0.6,
  cloth: { rate: 360, share: 0.7 },
};
export const LOW: StageQuality = {
  ...HIGH,
  renderScale: 0.67,
  shadowSize: 1024,
  lodPixels: 4,
  minPixels: 6,
  shadowError: 1.6,
  shadowMin: 6,
  shadowEvery: [2, 2, 4, 4],
  aniso: 2,
  lean: true,
  bumps: 0.5,
  // Counted along the whole flight on three screens, for the lens and every shadow map. Leaves need up to 4.9 million corners
  // (the lens at the steles, a phone held sideways): with less, trees there stood bare. Solid things need up to 2.02 million, and
  // not in the lens but in the third shadow map, at the mission hall.
  room: { indices: 8_400_000, solid: 2_700_000, chunks: 98_304, visible: 65_536, hidden: 131_072 },
  air: "low",
  life: 0.35,
  cloth: { rate: 240, share: 0.4 },
  thrift: { builds: 2, loads: 3, workers: 2, tiles: 512 },
};

/** In which frame of its own round each map is drawn, so that as few as possible fall on one frame. */
export function shadowTurns(every: readonly number[]): number[] {
  const round = every.reduce((a, b) => Math.max(a, b), 1) * 12;
  const load = new Array<number>(round).fill(0);
  return every.map((n) => {
    let best = 0;
    let least = Infinity;
    for (let from = 0; from < n; from++) {
      let sum = 0;
      for (let f = from; f < round; f += n) sum += load[f] ** 2;
      if (sum < least) [least, best] = [sum, from];
    }
    for (let f = best; f < round; f += n) load[f]++;
    return best;
  });
}

/** A standing shadow map no longer fits the view when its middle has gone this part of its radius. */
export const SHADOW_DRIFT = 0.06;
