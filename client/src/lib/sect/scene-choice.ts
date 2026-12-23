/**
 * Which of the two scenes a visit shows, decided once, before any scene's code or files are asked for:
 * the old one (three.js and WebGL 2, app/sect/experience/old-scene.tsx) or the new one (its own WebGPU
 * renderer, src/stage). ?scene=new and ?scene=old ask for one; otherwise DEFAULT_SCENE. The new scene
 * needs a graphics card WebGPU can use, so "new" without one is the old scene. So is "new" on a card that has
 * already failed at it in this tab (CardTrouble, giveUpNewScene).
 */
import type { Tier } from "./runtime";

export type SceneKind = "old" | "new";

/** What a visit without ?scene= gets. */
export const DEFAULT_SCENE: SceneKind = "new";

/** The new scene's folder under public/sect/. */
export const STAGE_SET = "stage";

/** The scene the address asks for. */
export function askedScene(search: string, fallback: SceneKind = DEFAULT_SCENE): SceneKind {
  const v = new URLSearchParams(search).get("scene")?.trim().toLowerCase();
  return v === "new" || v === "old" ? v : fallback;
}

/** The card could not draw the new scene, though it said it could. Trouble with the network is not that. */
export class CardTrouble extends Error {}

/** The tab's mark for that (content-start.ts POSTER_SCRIPT reads it too). */
export const GAVE_UP = "sect.scene.failed";
type Shelf = Pick<Storage, "getItem" | "setItem">;

/** The scene this visit starts with: what the address asks for, but not again what failed on this card a moment ago. */
export function firstScene(search: string, shelf: Shelf | null): SceneKind {
  const asked = askedScene(search);
  if (asked === "new" && !new URLSearchParams(search).has("scene") && shelf?.getItem(GAVE_UP) === "1") return "old";
  return asked;
}

/** From now on this tab gets the old scene. False when that cannot be kept, or when the address asks for the new one. */
export function giveUpNewScene(search: string, shelf: Shelf | null): boolean {
  if (!shelf || new URLSearchParams(search).has("scene")) return false;
  try {
    shelf.setItem(GAVE_UP, "1");
    return shelf.getItem(GAVE_UP) === "1";
  } catch {
    return false;
  }
}

/** What the page reads of a WebGPU adapter (GPUAdapter has all of it). */
export interface AdapterLike {
  info?: { vendor?: string; architecture?: string; description?: string; isFallbackAdapter?: boolean };
  isFallbackAdapter?: boolean;
  limits?: { readonly [name: string]: number } | object;
}

/** What Low cannot do without. It is what WebGPU promises everywhere, so only a browser that breaks the promise fails. */
const NEEDS: Readonly<Record<string, number>> = {
  maxStorageBuffersPerShaderStage: 8,
  maxStorageBufferBindingSize: 128 * 1048576,
  maxBufferSize: 256 * 1048576,
  maxTextureArrayLayers: 256,
  maxColorAttachmentBytesPerSample: 32,
};
/** High and Medium hold all the scene's detail, and its vertices are one buffer (170 MB and more, src/stage/stage.ts roomNeeded). */
const NEEDS_ALL: Readonly<Record<string, number>> = { ...NEEDS, maxStorageBufferBindingSize: 256 * 1048576 };

const offers = (a: AdapterLike, needs: Readonly<Record<string, number>>) => {
  const limits = (a.limits ?? {}) as Readonly<Record<string, number | undefined>>;
  return Object.entries(needs).every(([name, need]) => (limits[name] ?? 0) >= need);
};

/** The new scene can run on this adapter: a real graphics card with room for it, at least on Low. */
export function adapterFits(a: AdapterLike | null | undefined): boolean {
  return !!a && !a.isFallbackAdapter && !a.info?.isFallbackAdapter && offers(a, NEEDS);
}

/** This card's buffers are too small for all the detail: whatever tier is asked for, it gets Low's files and Low's look. */
export function onlyLow(a: AdapterLike | null | undefined): boolean {
  return !!a && !offers(a, NEEDS_ALL);
}

/** An adapter that has not answered by then (ms) does not hold the page: the old scene it is. */
export const ADAPTER_WAIT_MS = 1500;

/** The one adapter question, asked before either scene's import. Null: none, or none that fits, or no answer in time. */
export async function newSceneAdapter(
  gpu: { requestAdapter(o?: { powerPreference?: "high-performance" }): Promise<AdapterLike | null> } | undefined,
  waitMs = ADAPTER_WAIT_MS,
): Promise<AdapterLike | null> {
  if (!gpu) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  try {
    const adapter = await Promise.race([gpu.requestAdapter({ powerPreference: "high-performance" }), late]);
    return adapterFits(adapter) ? adapter : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** What the browser says about the machine beside the adapter. */
export interface Machine {
  coarsePointer: boolean;
  deviceMemory?: number;
  hardwareConcurrency?: number;
}

/**
 * The new scene's tier for a card. WebGPU names the maker and the chip family ("nvidia", "ampere"), not
 * the model, so this is a rough sort: phones and tablets Low, chips built into a laptop's processor
 * Medium, others High. Small machines start one down. The scene then lowers its own drawing size when
 * frames run long.
 */
export function stageTier(a: AdapterLike, m: Machine): Tier {
  if (a.limits && onlyLow(a)) return "low";
  const vendor = (a.info?.vendor ?? "").toLowerCase();
  const chip = `${a.info?.architecture ?? ""} ${a.info?.description ?? ""}`.toLowerCase();
  if (m.coarsePointer || /qualcomm|arm|img|samsung/.test(vendor)) return "low";
  const small = (m.deviceMemory ?? 8) <= 4 || (m.hardwareConcurrency ?? 8) <= 4;
  // Intel's own cards are the Arc ones (the xe-hpg and xe2-hpg families); the rest share the laptop's memory.
  const shared = /intel/.test(vendor) && !/hpg/.test(chip);
  if (shared) return small ? "low" : "mid";
  return small ? "mid" : "high";
}
