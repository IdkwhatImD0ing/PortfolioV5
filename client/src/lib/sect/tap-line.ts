import { ANSWERS, answerOf } from "@/stage/scene/answers";

/**
 * What the pointer's label says a tap does: for things of the new scene that answer by themselves before anything opens
 * (src/stage/scene/answers.ts), the moon among them, and for things that belong to another stop, where a tap flies.
 * Everything else opens on the first tap and says nothing. The keyboard opens these at once too, from the map's list of
 * places, so the names there promise no answer.
 */
export interface TapLine {
  /** A plain order: "Ring the bell". */
  does: string;
  /** What a second tap in the same place does, where it has anything to show. */
  more?: string;
}
const MORE = "twice to read";
/** The moon (app/sect/experience/picking.ts MOON_HOTSPOT): a second tap opens the voice panel. */
const MOON = "moon";
/** A name and no text behind it (lib/sect/content.ts): nothing to promise a reader. */
const NO_TEXT: ReadonlySet<string> = new Set(["gate-swords", "abode-cranes", "summit-cranes"]);

/**
 * `scene`: which one is drawn; the old one only has the pond. `still`: reduced motion, where the first tap opens.
 * `away`: the name of the stop the thing belongs to, when the camera is not there: opening it flies the visitor to it.
 */
export function tapLine(hotspot: string | null, scene: "old" | "new", still: boolean, away?: string | null): TapLine | null {
  if (!hotspot || hotspot.startsWith(OFFER)) return null;
  const fly = away ? `fly to the ${away}` : null;
  const say = still ? undefined : hotspot === "mirror-pond" ? "Touch the water" : scene !== "new" ? undefined : hotspot === MOON ? "Send up a lantern" : answerOf(hotspot)?.say;
  if (!say) return fly ? { does: `F${fly.slice(1)}` } : null;
  const more = hotspot === MOON ? "twice to ask a senior disciple" : fly ? `twice to ${fly}` : NO_TEXT.has(hotspot) ? undefined : MORE;
  return more ? { does: say, more } : { does: say };
}

/** A phone's one hint at a stop, naming something in its picture there that answers a finger. */
const STOP_TAPS: Readonly<Record<string, string>> = {
  // The swords are out of a phone's picture here.
  gate: "Tap the lions",
  mirror: "Tap the water",
  forge: "Tap the forge",
  arena: "Tap the sword",
  mission: "Tap the bell",
  library: "Tap the pavilion",
  steles: "Tap the steles",
  scroll: "Tap the jade",
  formation: "Tap a pillar",
  abode: "Tap the cave door",
  summit: "Tap the sky",
};
export const stopTap = (stop: string | null): string | null => (stop ? (STOP_TAPS[stop] ?? null) : null);

/** What a tap offers where there is no hotspot (the sky over the summit): an id for the label, and what the label says. */
export const OFFER = "offer:";
export const offerSays = (id: string | null): string | null =>
  id?.startsWith(OFFER) ? (ANSWERS.find((a) => a.name === id.slice(OFFER.length))?.say ?? null) : null;
