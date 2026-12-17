import {
  camIndex, emptyInstances, mergeInstances, scatterSteps, sheetIndex,
  type GrassInstances, type GrassTier, type GroundSoup, type Pond, type RockSoup,
} from "@/lib/sect/grass";
import { fringeInstances, grassEdgeSteps, rimClumps } from "@/lib/sect/grass-edge";

/** Only scratch arrays from collectSoups and cameraPoints. Never send a mesh or atlas texture. */
export interface GrassInput {
  id: string;
  ground: GroundSoup;
  rock: RockSoup;
  sheets: Float32Array;
  ponds: Pond[];
  cams: Float32Array;
  tier: GrassTier;
}

export interface Placement {
  all: GrassInstances;
  fringe: number;
  rim: number;
}

// The buried bank continues below the first paving of the mirror bridge.
// Keep its tufts and edge shrubs clear of the stair between the two rails.
export function underMirrorSteps(x: number, y: number, z: number): boolean {
  return y > 68 && y < 70.5 && z > -141 && z < -132 && x > -79.5 && x < -72.45;
}

/** The worker drains these steps immediately. The fallback pauses between them to let frames through. */
export function* placeGrass({ id, ground, rock, sheets, ponds, cams, tier }: GrassInput): Generator<unknown, Placement> {
  const opts = {
    ponds, sheets: sheets.length ? sheetIndex(sheets) : null,
    excluded: id === "mirror" ? underMirrorSteps : undefined,
  };
  const index = camIndex(cams);
  yield;
  const tufts = yield* scatterSteps(ground, index, { tier, ...opts });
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
