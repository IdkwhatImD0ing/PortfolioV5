import {
  camIndex, emptyInstances, mergeInstances, scatterSteps, sheetIndex,
  type GrassInstances, type GrassTier, type GroundSoup, type Pond, type RockSoup,
} from "@/lib/sect/grass";
import { fringeInstances, grassEdgeSteps, rimClumps } from "@/lib/sect/grass-edge";
import { crossedStone } from "@/lib/sect/causeway-stones";
import { understorySteps } from "@/lib/sect/understory-placement";
import { landingFootprint } from "./footgate-poses";
import { onMusicCourt } from "./reflect/abode-site";

/** Only scratch arrays from collectSoups and cameraPoints. Never send a mesh or atlas texture. */
export interface GrassInput {
  id: string;
  ground: GroundSoup;
  rock: RockSoup;
  sheets: Float32Array;
  ponds: Pond[];
  cams: Float32Array;
  tier: GrassTier;
  /** Optional read-only 64 KiB CPU copy. The original stays with the renderer. */
  bedNoise?: Uint8Array;
}

export interface Placement {
  all: GrassInstances;
  fringe: number;
  rim: number;
}

/** The worker drains these steps immediately. The fallback pauses between them to let frames through. */
export function* placeGrass({ id, ground, rock, sheets, ponds, cams, tier, bedNoise }: GrassInput): Generator<unknown, Placement> {
  const landing = landingFootprint(id);
  const opts = {
    ponds, sheets: sheets.length ? sheetIndex(sheets) : null,
    excluded: id === "abode"
      ? (x: number, y: number, z: number) => !!landing?.(x, y, z) || onMusicCourt(x, y, z)
      : id === "arena" || id === "mission"
        ? (x: number, y: number, z: number) => !!landing?.(x, y, z) || crossedStone(x, y, z)
        : landing,
  };
  const index = camIndex(cams);
  yield;
  const tufts = yield* scatterSteps(ground, index, { tier, ...opts });
  if (bedNoise) yield* understorySteps(tufts, id, bedNoise);
  yield;
  // The fringe and bushes share the edge cache. A malformed boundary needn't cost the lawn.
  try {
    yield* grassEdgeSteps(ground, rock);
  } catch (e) {
    console.warn(`[sect] grass edges for ${id} failed`, e);
    return { all: tufts, fringe: 0, rim: 0 };
  }
  const edge = (name: string, fn: typeof fringeInstances) => {
    try {
      return fn(ground, rock, cams, opts);
    } catch (e) {
      console.warn(`[sect] grass ${name} for ${id} failed`, e);
      return emptyInstances();
    }
  };
  yield;
  const fringe = edge("fringe", fringeInstances);
  yield;
  const rim = edge("rim bushes", rimClumps);
  yield;
  const all = fringe.count || rim.count ? mergeInstances([tufts, fringe, rim]) : tufts;
  return { all, fringe: fringe.count, rim: rim.count };
}

export function inputTransfers({ ground, rock, sheets, cams }: GrassInput): Transferable[] {
  return [ground.pos.buffer, ground.uv.buffer, ground.atlas.buffer, rock.pos.buffer, sheets.buffer, cams.buffer];
}

export function outputTransfers({ all }: Placement): Transferable[] {
  return [all.pos.buffer, all.uv.buffer, all.atlas.buffer, all.a.buffer, all.b.buffer];
}
