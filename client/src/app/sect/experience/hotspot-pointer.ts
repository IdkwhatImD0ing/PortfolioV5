/**
 * The pointer over the canvas, one copy for both scenes: which hotspot it is on (at most a pick every 50 ms
 * while it moves, and a few a second while flying), the label that follows the hotspot, the card of a Jin
 * Yong reference, clicks and taps. picking.ts has the rules.
 *
 * After each hotspot pick the references are tested by their boxes alone: with a hotspot under the
 * pointer, only a reference that hotspot holds (its label names it); with none, the nearest unhidden
 * reference box, which onLore reports for its card. A reference is never clicked: a tap on one (touch)
 * only shows its card.
 */
import { isDragging, lookCursor, takeClick } from "@/lib/sect/free-look";
import { isLoreId, type LoreHit, type LoreId } from "@/lib/sect/lore";
import type { PickBox } from "@/lib/sect/pick";
import type { LoreBox, Vec3 } from "@/lib/sect/types";
import { labelAnchor, MOON_HOTSPOT, pickHotspot, pickLore, pointerRay, type MoonDisc, type PickHit, type PickScene, type PickView } from "./picking";
import { wake, wakeHover, type SectStore } from "./store";

/** Seconds between two picks while the pointer moves, and while it rests over a moving view. */
const PICK_MOVING_S = 0.05;
const PICK_RESTING_S = 0.25;
/** A second tap this soon (ms) and this close (px) to a tap the scene used opens the reader. */
const AGAIN_MS = 650;
const AGAIN_PX = 28;
/** A ripple on the pond is drawn at the full rate this long (ms). */
const RIPPLE_MS = 3400;
/** A moving pointer is told to the scene's water and air at most this often (ms). */
const STIR_MS = 60;
/** A pointer this fast (canvas widths a second) is a quick movement: the fish shy from it. */
const QUICK = 1.4;

export interface PointerHost {
  el: HTMLElement;
  store: SectStore;
  /** The Jin Yong references' boxes. */
  lore: readonly LoreBox[];
  scene(): PickScene;
  /** The view as it was last drawn. */
  view(): PickView;
  /** A hotspot's box, for its label. */
  box(id: string): PickBox | undefined;
  /** The moon as it was last drawn, or null for a sky without one. */
  moon(): MoonDisc | null;
  /** The moon can be clicked (a second click opens the voice panel) from this frame on (the summit), or never. */
  moonFromFrame(): number | null;
  /** A click landed on a hotspot. True: the scene used it (a ripple), so nothing opens. */
  tap(id: string, point: Vec3): boolean;
  /** The hotspot under the pointer and where its label goes (CSS px), or null for the place when it is behind the camera. */
  onHover(id: string | null, at: readonly [number, number] | null): void;
  onSelect(id: string): void;
  /** The pointer is moving: the ray under it, and how quickly it goes (0 to 1). For water and small living things. */
  stir?(origin: Vec3, dir: Vec3, hard: number): void;
  /** A click that no hotspot took, for whatever lies under it that answers: water, cloud, a fall, the open sky. */
  poke?(origin: Vec3, dir: Vec3): void;
  /** What such a click would do there, as an id for the label (lib/sect/tap-line.ts), or null. */
  offers?(origin: Vec3, dir: Vec3): string | null;
  onLore?(hit: LoreHit | null, how: "hover" | "tap"): void;
}

export interface HotspotPointer {
  /** Once a drawn frame, after the camera (`seconds`: any clock that runs on). */
  frame(seconds: number): void;
  dispose(): void;
}

export function createHotspotPointer(h: PointerHost): HotspotPointer {
  const { el, store } = h;
  /** NDC (x, y), the window position (cx, cy, CSS px) and the kind ("mouse", "pen", "touch") of the pointer. */
  const p = { x: 0, y: 0, cx: 0, cy: 0, kind: "mouse", inside: false, dirty: false };
  /** The kind of pointer that pressed last: a touch or a pen taps references, a mouse hovers them. */
  let pressedBy = "mouse";
  let last: PickHit | null = null;
  /** The reference the last pick found under the pointer (host: the hotspot that holds it). */
  let lore: { id: LoreId; host: string | null } | null = null;
  /** The reference whose hover card was last sent up, so the cursor can move the card between frames. */
  let loreShown: { id: LoreId; host: string | null } | null = null;
  let lastPick = 0;
  let lastTap: { x: number; y: number; time: number } | null = null;
  const loreBoxes = h.lore.filter((b) => isLoreId(b.id));
  const moonNow = () => {
    const from = h.moonFromFrame();
    return from !== null && store.frame >= from ? h.moon() : null;
  };

  const setFrom = (e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    p.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    p.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    p.cx = e.clientX;
    p.cy = e.clientY;
    p.inside = true;
  };
  const pick = (clicked = false): PickHit | null => {
    last = null;
    lore = null;
    // Nothing is under the pointer while a drag turns the view (no label sweeping across).
    if (!p.inside || store.paused || isDragging(store.look)) return null;
    const view = h.view();
    last = pickHotspot(h.scene(), view, [p.x, p.y], moonNow(), clicked);
    lore = pickLore(h.scene(), view, [p.x, p.y], loreBoxes, last);
    return last;
  };
  const offered = (): string | null => {
    const { origin, dir } = pointerRay(h.view(), [p.x, p.y]);
    return h.offers!(origin, dir);
  };
  const anchor = (): [number, number] | null => {
    if (!last) return null;
    const top = last.id === MOON_HOTSPOT ? h.moon() : h.box(last.id);
    return top ? labelAnchor(h.view(), last.point, top) : null;
  };

  const down = (e: PointerEvent) => {
    pressedBy = e.pointerType || "mouse";
    p.kind = pressedBy;
  };
  /** A hover card's move to the cursor waits for the next display frame (one React update at most per frame). */
  let cardFrame = 0;
  const followCard = () => {
    cardFrame = 0;
    if (loreShown && p.inside) h.onLore?.({ ...loreShown, at: [p.cx, p.cy] }, "hover");
  };
  /** Where the scene was last told of the pointer, and when (ms). */
  let stirred = { x: 0, y: 0, time: -1e9 };
  const stir = (time: number) => {
    // A mouse that drags is turning the view; a finger has no other way to move.
    if (!h.stir || store.paused || store.reducedMotion || (p.kind === "mouse" && isDragging(store.look)) || time - stirred.time < STIR_MS) return;
    const gap = time - stirred.time;
    const hard = gap > 250 ? 0 : Math.min(1, Math.hypot(p.x - stirred.x, p.y - stirred.y) / 2 / (gap / 1000) / QUICK);
    stirred = { x: p.x, y: p.y, time };
    const { origin, dir } = pointerRay(h.view(), [p.x, p.y]);
    h.stir(origin, dir, hard);
  };
  const move = (e: PointerEvent) => {
    setFrom(e);
    p.kind = e.pointerType || "mouse";
    stir(e.timeStamp);
    p.dirty = true;
    // The pointer only changes the pick and the card, which render at the idle rate; the card
    // follows the cursor from here, not from the frame loop, so it keeps up at any frame rate.
    wakeHover(store, 200);
    if (loreShown && cardFrame === 0) cardFrame = requestAnimationFrame(followCard);
  };
  const leave = () => {
    p.inside = false;
    p.dirty = true;
    wakeHover(store, 200);
  };
  /** A click on whatever lies under the pointer. False: this scene has no such answers. */
  const poke = (): boolean => {
    if (!h.poke) return false;
    const { origin, dir } = pointerRay(h.view(), [p.x, p.y]);
    h.poke(origin, dir);
    return true;
  };
  const click = (e: MouseEvent) => {
    const prior = lastTap;
    lastTap = null;
    // The click that ends a drag (free look) is not a pick.
    if (takeClick(store.look)) return;
    setFrom(e);
    const hit = pick(true);
    if (hit) {
      // A tap the scene answers by itself (a wave on the pond) does not open the reader over its own
      // wave. A second tap in place does, and so do the list, the map and the single tap with
      // reduced motion.
      const again = e.detail >= 2 || (prior !== null && e.timeStamp - prior.time < AGAIN_MS && Math.hypot(prior.x - e.clientX, prior.y - e.clientY) < AGAIN_PX);
      // The moon is in the sky and answers as the sky does: a lantern goes up there.
      const answered = () => (hit.id !== MOON_HOTSPOT ? h.tap(hit.id, hit.point) : poke());
      if (!again && !store.reducedMotion && answered()) {
        lastTap = { x: e.clientX, y: e.clientY, time: e.timeStamp };
        wake(store, RIPPLE_MS);
        return;
      }
      h.onSelect(hit.id);
      return;
    }
    if (!store.reducedMotion) poke();
    if (pressedBy !== "mouse") {
      // A tap names the reference under it (its card shows for a few seconds); a tap on nothing
      // hides the card. Neither opens or flies anywhere.
      h.onLore?.(lore && !lore.host ? { ...lore, at: [e.clientX, e.clientY] } : null, "tap");
    }
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerleave", leave);
  el.addEventListener("click", click);

  return {
    frame(seconds) {
      const throttled = seconds - lastPick < PICK_MOVING_S;
      if ((p.dirty && !throttled) || (p.inside && seconds - lastPick > PICK_RESTING_S)) {
        p.dirty = false;
        lastPick = seconds;
        const id = pick()?.id ?? null;
        if (id !== store.hovered) {
          store.hovered = id;
          el.style.cursor = lookCursor(id !== null, isDragging(store.look));
        }
        // Open sky that would answer says so beside a mouse (a finger never hovers).
        const offer = !id && p.inside && p.kind === "mouse" && !store.paused && !store.reducedMotion && !isDragging(store.look) && h.offers ? offered() : null;
        h.onHover(id ?? offer, offer ? [p.cx, p.cy - 22] : anchor());
        // The reference under the pointer, if any (no glow, no cursor change: the card is the only sign).
        // A finger never hovers: its card comes from the tap alone (the pointer a lifted finger leaves
        // behind would bring a dismissed card back); a reference a hotspot holds rides on its label.
        const own = lore && (lore.host !== null || p.kind !== "touch") ? lore : null;
        loreShown = own;
        h.onLore?.(own ? { ...own, at: [p.cx, p.cy] } : null, "hover");
      } else if (store.hovered && !p.dirty) {
        // Keep the label on the object while the camera moves (hidden while it is behind the camera).
        h.onHover(store.hovered, anchor());
      }
    },
    dispose() {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("click", click);
      if (cardFrame) cancelAnimationFrame(cardFrame);
    },
  };
}
