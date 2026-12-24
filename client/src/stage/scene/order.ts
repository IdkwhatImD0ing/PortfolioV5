import { covers, needs } from "@/lib/sect/stage-files";
import { STOPS } from "./layout";
import type { SceneIndex } from "./types";

/**
 * Which pack comes next once the visitor is in. On a slow line he scrolls faster than the files arrive, and then what
 * he sees shall still make sense: mountains in the cloud first, then the buildings on them, then the green. Nothing
 * stands on rock that is not there yet.
 */
type Pack = Pick<SceneIndex["packs"][number], "id" | "range" | "first">;
export type PackKind = "ground" | "building" | "light" | "water" | "plants";

export function kindOf(id: string): PackKind {
  if (id.startsWith("rock-")) return "ground";
  if (id.startsWith("light-")) return "light";
  if (id.startsWith("plants-")) return "plants";
  return id === "water" ? "water" : "building";
}

/** What a pack belongs to: "forge" for "rock-forge", "light-forge" and "forge-site". */
const placeOf = (id: string) => id.replace(/^(rock|plants|light)-/, "").split("-")[0];

/** The rock a pack stands on, or null for rock itself and for what has none of its own. */
export function groundOf(id: string): string | null {
  if (kindOf(id) === "ground") return null;
  const place = placeOf(id);
  if (place === "gate") return "rock-first";
  if (place === "bridge" || place === "terrace") return "rock-later";
  if (place === "range") return "rock-range";
  if (place === "green") return "rock-green";
  return STOPS.some((s) => s.id === place) ? `rock-${place}` : null;
}

/** Film frame at which the flight stops at what a pack belongs to; undefined for the far ranges. */
function holdOf(id: string): number | undefined {
  const place = placeOf(id);
  const early: Record<string, number> = { gate: 93, first: 93, bridge: 180, terrace: 217, later: 217, all: 217 };
  return early[place] ?? STOPS.find((s) => s.id === place)?.hold;
}

/** On the way the rock of the places ahead goes before the houses of the one that is just passing by. */
const MOVING: Record<PackKind, number> = { ground: 0, building: 40, light: 60, water: 70, plants: 110 };
/** At rest the place he looks at is finished first. */
const RESTING: Record<PackKind, number> = { ground: 0, building: 4, light: 6, water: 6, plants: 8 };
/** What each stop is there for: of its buildings this one first. */
const SUBJECTS = new Set(["terrace-mirror", "forge-ding", "arena-sword", "library-pagoda", "steles-stones", "scroll-jade", "formation-plaza", "abode-cave", "summit-pavilion"]);
/** Frames to either side of a stop that still show it from near. */
const HERE = 75;
/** Counted from here on, a pack is not wanted for this place or the next one. */
export const FAR = 150;

/** How long a pack may wait, in frames of the flight: the smallest comes next. */
export function patience(p: Pack, frame: number, moving: boolean): number {
  const [from, to] = Array.isArray(p.first) ? p.first : p.range;
  const away = needs(p, frame) ? 0 : frame < from ? from - frame : (frame - to) * 2;
  const hold = holdOf(p.id);
  // The far ranges stand behind every stop: as near as the next one.
  const off = hold === undefined ? 200 : Math.abs(hold - frame);
  // What the flight has left behind for good is only for the way back.
  const gone = !covers(p, frame) && frame > p.range[1] ? 1000 : 0;
  const near = moving ? Math.min(off * 0.2, 80) : off < HERE ? 0 : 20 + Math.min(off * 0.05, 30);
  const kind = (moving ? MOVING : RESTING)[kindOf(p.id)];
  return away + gone + near + (SUBJECTS.has(p.id) ? kind * 0.8 : kind);
}

/** The pack to ask for next, of those `waiting`; a pack whose rock is waiting too lets that go first. */
export function nextPack<P extends Pack>(waiting: readonly P[], frame: number, moving: boolean): { pack: P; wait: number } | null {
  let best: { pack: P; wait: number } | null = null;
  for (const pack of waiting) {
    const wait = patience(pack, frame, moving);
    if (!best || wait < best.wait) best = { pack, wait };
  }
  // What clings to the rock of all places (scripts/stage/green/cling.mjs) comes when the last of it is there.
  if (best?.pack.id === "plants-cling") return nextPack(waiting.filter((p) => kindOf(p.id) === "ground"), frame, moving) ?? best;
  const ground = best && groundOf(best.pack.id);
  const under = ground ? waiting.find((p) => p.id === ground) : undefined;
  return best && under ? { pack: under, wait: best.wait } : best;
}

/** The rock the flight comes to next: what an idle line may fetch while the visitor still reads the title. */
export function nextGround<P extends Pack>(waiting: readonly P[], frame: number): P | null {
  const next = nextPack(waiting.filter((p) => kindOf(p.id) === "ground"), frame, true);
  return next && next.wait < FAR ? next.pack : null;
}
