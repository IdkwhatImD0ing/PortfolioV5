import { type Mesh, type Object3D } from "three";
import { pavilionLamps } from "./moonrise-pavilion";
import { climbStairs } from "./moonrise-stairs";
import { distantSanctuary, type HorizonOptions } from "./moonrise-horizon";
import { type HotspotEntry, sliceBudget, type SliceOptions, yieldToBrowser } from "./prepare";

interface RiseOptions extends SliceOptions, HorizonOptions {
  targets: Map<string,Mesh[]>;
  highlights: ReadonlyMap<string,Pick<HotspotEntry,"uniform">>;
}

/** Prepare the moonlit flight in the same slices as the rail itself.
 * No changes to the active scene until the full set has been made. */
export async function addMoonrise(
  root: Object3D, id: "global"|"abode"|"summit", low: boolean, opts: RiseOptions,
) {
  if (opts.signal?.aborted || root.userData.moonrise) return;
  const build = id==="global" ? distantSanctuary(root,low,opts):
    id==="abode" ? climbStairs(root,low):
    pavilionLamps(root,opts.targets,low,opts.highlights.get("summit")?.uniform,opts.highlights.get("summit-arch")?.uniform);
  const clock = opts.now ?? (()=>performance.now());
  const budget = sliceBudget(opts.budgetMs);
  let until = clock()+budget();
  let part = build.next();
  while (!part.done) {
    if (clock()>=until) {
      await (opts.pause ?? yieldToBrowser)();
      if (opts.signal?.aborted) return;
      until = clock()+budget();
    }
    part = build.next();
  }
  if (opts.signal?.aborted || !part.value) return;
  part.value();
  root.userData.moonrise = true;
}