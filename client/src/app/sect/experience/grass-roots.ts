import type { Texture } from "three";
import type { LoadedSet } from "./assets";
import type { SectStore } from "./store";
import { imageClosed } from "./texture-image";

export function earlyGrassRoots(search: string): boolean {
  return new URLSearchParams(search).get("roots") !== "0";
}

/**
 * During the opening, grass can use its own root reader while the scenery's programs
 * still link. Wait for every upload job and each atlas's final onUpdate (imageClosed).
 * A partly filled texture already has a WebGL handle. Other image paths keep waiting
 * for the usual drawable set.
 */
export function canReadGrassRoots(
  set: Pick<LoadedSet, "ready" | "uploaded" | "dropped" | "freed">,
  store: Pick<SectStore, "veiled" | "paused" | "flight" | "gatherFrame">,
  atlases: readonly Texture[],
  early: boolean,
): boolean {
  if (set.dropped || set.freed) return false;
  if (set.ready) return true;
  return early && set.uploaded === true && store.veiled && !store.paused && !store.flight && store.gatherFrame === null &&
    atlases.length > 0 && atlases.every(imageClosed);
}
