/**
 * Free look's input on the canvas (lib/sect/free-look.ts has the maths), one copy for both scenes. A press
 * that moves less than a few pixels stays a click (hotspot picking is untouched); past that it turns the
 * view and the click the browser sends after it is swallowed (hotspot-pointer.ts asks takeClick). A mouse
 * drag turns and tilts; a finger only turns, sideways: the canvas allows vertical pans (touch-action), so
 * a vertical swipe still scrolls the page and arrives here as pointercancel. A finger turns faster than a
 * mouse (FREE_LOOK.touchGain). The left and right arrow keys turn the view while held (up and down still
 * fly between stops). Escape swings the view back to the path the short way round. Neither works while
 * something open over the flight (an input, the map, a reader, the page view, fast travel) has the keys.
 */
import {
  isDragging,
  lookCursor,
  pressCancel,
  pressDown,
  pressMove,
  pressUp,
  radiansPerPixel,
  releaseTurnKeys,
  setTurnKey,
} from "@/lib/sect/free-look";
import { turnKeyIntent } from "@/lib/sect/nav";
import { recenterView, wake, type SectStore } from "./store";

/** Listens on `el` until the returned function is called. `fovY`: the drawn view's vertical field of view now (degrees). */
export function attachLookInput(el: HTMLElement, store: SectStore, fovY: () => number, onLookDrag?: () => void): () => void {
  const look = store.look;
  const prevTouch = el.style.touchAction;
  el.style.touchAction = "pan-y pinch-zoom";
  // A drag stops the page's text from being selected; `locked` holds what to put back, so a drag
  // that ends twice (or one that starts while another never ended) cannot leave it switched off.
  let prevSelect = "";
  let locked = false;
  const endDrag = () => {
    el.style.cursor = lookCursor(store.hovered !== null, false);
    if (!locked) return;
    document.body.style.userSelect = prevSelect;
    locked = false;
  };
  // Drop the press without a pick: a drag ends, a press that never moved far enough just goes.
  const drop = () => {
    const was = isDragging(look);
    look.press = null;
    look.swallowClick = false;
    if (was) endDrag();
  };
  const down = (e: PointerEvent) => {
    if (store.paused || (e.pointerType === "mouse" && e.button !== 0)) return;
    // A second finger (a pinch) or a new press replaces the press: end its drag first.
    const was = isDragging(look);
    pressDown(look, e.pointerId, e.clientX, e.clientY, e.pointerType === "touch");
    if (was && !isDragging(look)) endDrag();
  };
  const move = (e: PointerEvent) => {
    // The button came up somewhere the view did not hear it (over a panel before the drag
    // started, or in another window): the press is over, and hovering must not turn the view.
    if (e.pointerType !== "touch" && (e.buttons & 1) === 0 && look.press?.id === e.pointerId) {
      drop();
      return;
    }
    const r = pressMove(look, e.pointerId, e.clientX, e.clientY, radiansPerPixel(fovY(), el.clientHeight));
    if (!r) return;
    if (r === "start") {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone; the drag ends with its pointerup or pointercancel.
      }
      el.style.cursor = lookCursor(false, true);
      // A mouse drag must not select the text of the panels it passes over.
      if (!locked) {
        prevSelect = document.body.style.userSelect;
        locked = true;
      }
      document.body.style.userSelect = "none";
      window.getSelection()?.removeAllRanges();
      onLookDrag?.();
    }
    wake(store, 250);
  };
  const up = (e: PointerEvent) => {
    if (pressUp(look, e.pointerId)) endDrag();
  };
  const cancel = (e: PointerEvent) => {
    const was = isDragging(look) && look.press?.id === e.pointerId;
    pressCancel(look, e.pointerId);
    if (was) endDrag();
  };
  // Capture lost without a pointerup (a context menu, the element going away), or the window lost
  // focus mid-press: the press ends where it is. Not when something inside `el` loses it: a finger is
  // held by the element it landed on until the drag takes it over (setPointerCapture above).
  const lost = (e: PointerEvent) => {
    if (e.target === el && look.press?.id === e.pointerId) drop();
  };
  const blur = () => {
    if (look.press) drop();
    // A key held when the window lost focus never sends its keyup here.
    releaseTurnKeys(look);
  };
  /**
   * Something else has the keys: an input, a dialog, the map or the graphics popover, a reader,
   * the page view (fallback.tsx marks its Escape handled), or fast travel's ink.
   */
  const keysTaken = (e: KeyboardEvent) => {
    if (e.defaultPrevented || store.paused) return true;
    const t = e.target as HTMLElement | null;
    if (t?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], #sect-quality')) return true;
    return document.querySelector(".sect-map, .sect-travel, #sect-quality:not([hidden]), .sc-scrim, .sc-page") !== null;
  };
  const key = (e: KeyboardEvent) => {
    const turn = turnKeyIntent(e);
    if (turn !== null) {
      if (keysTaken(e)) return;
      e.preventDefault();
      setTurnKey(look, turn, true);
      wake(store, 250);
      return;
    }
    // One Escape, one thing: whatever is open over the flight closes first and the view stays
    // turned.
    if (e.key !== "Escape" || isDragging(look) || keysTaken(e)) return;
    recenterView(store);
  };
  // A key that comes up always lets go, wherever the focus went meanwhile.
  const keyUp = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "Left") setTurnKey(look, 1, false);
    else if (e.key === "ArrowRight" || e.key === "Right") setTurnKey(look, -1, false);
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("lostpointercapture", lost);
  window.addEventListener("blur", blur);
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", keyUp);
  return () => {
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", cancel);
    el.removeEventListener("lostpointercapture", lost);
    window.removeEventListener("blur", blur);
    window.removeEventListener("keydown", key);
    window.removeEventListener("keyup", keyUp);
    releaseTurnKeys(look);
    el.style.touchAction = prevTouch;
    drop();
    if (locked) endDrag();
  };
}
