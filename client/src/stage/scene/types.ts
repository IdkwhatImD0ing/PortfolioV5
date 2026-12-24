import type { ProbeGrid } from "../bake/volume";
import type { PackEntry } from "../pack/pack";

/** One row of the material table (see Material in wgsl/surface.ts). Texture layers are named by file. */
export interface MaterialDef {
  name: string;
  base?: string | null;
  worn?: string | null;
  top?: string | null;
  /** Which stack the base layer lives in. */
  set?: "tile" | "scan" | "leaf";
  projected?: boolean;
  pools?: boolean;
  /** Broken stone: hard edges between faces. */
  crisp?: boolean;
  /** Still water: only a mirror over a dark bed. */
  water?: boolean;
  scale?: number;
  wornScale?: number;
  topScale?: number;
  bump?: number;
  tint?: [number, number, number];
  rough?: number;
  wornTint?: [number, number, number];
  wornAmount?: number;
  topTint?: [number, number, number];
  topAmount?: number;
  metal?: number;
  glow?: number;
  through?: number;
  wet?: number;
}

export interface TextureEntry {
  name: string;
  set: "tile" | "scan" | "leaf";
  layer: number;
  color: string;
  normal: string;
  bytes: number;
  /** Half-size files for a fast first load; they load into the same layer. */
  color1k?: string;
  normal1k?: string;
  bytes1k?: number;
}

export interface LampDef {
  position: [number, number, number];
  color: [number, number, number];
  /** Metres. */
  reach: number;
  size?: number;
  flicker?: number;
  /** It goes along with this mover's ride round its ring (scene/movers.ts); `position` is where it hangs beside the thing at rest. */
  rides?: string;
}

/** The scene's index: small, loaded first, and enough to size everything on the card. */
export interface SceneIndex {
  version: number;
  packs: (PackEntry & { id: string; /** path positions between which it can be seen */ range: [number, number]; /** the stretch whose picture waits for it (layout.ts, neededAt); true or absent: all of its range, false: never */ first?: boolean | [number, number]; /** a piece of the baked light and not a pack: which grids of `volume` it holds */ light?: number[]; /** the light copy for phones (scripts/stage/low-packs.mjs) */ low?: PackEntry & { rev?: string } })[];
  textures: TextureEntry[];
  sizes: { tile: number; scan: number; leaf: number };
  materials: MaterialDef[];
  lamps: LampDef[];
  /** Probe light, finest grid first (bake/volume.ts). */
  volume?: { grids: ProbeGrid[] };
}
