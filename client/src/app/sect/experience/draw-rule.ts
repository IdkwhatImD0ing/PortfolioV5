/**
 * When a scene draws, one copy for both. Every display frame while something moves; a low idle rate for the
 * water and clouds otherwise, slower still after a while with no input, 2 a second with reduced motion;
 * nothing at all while the map covers the view, or a reader does wholly (a highlight from the reader still wakes it) or
 * while the page view does. Pure but for the store's own wake: the caller passes the time.
 */
import { glowKey, HOVER_BURST_MS, isMoving, wake, type SectStore } from "./store";

/** Idle renders per second at rest, and after IDLE_DIM_MS with no input at all (someone reading, or away). */
export const IDLE_FPS = 30;
export const IDLE_DIM_FPS = 20;
/**
 * The same where the card has plenty of time to spare: petals and leaves that drift at 30 pictures a second are seen to
 * step along. (With no input for a while it is 30 there.)
 */
export const IDLE_EASY_FPS = 60;
export const IDLE_DIM_MS = 20000;
/** Before the opening view is up the veil covers the canvas: idle frames only keep it alive. */
export const IDLE_VEILED_FPS = 10;
export const IDLE_STILL_FPS = 2;
/** What counts as input for the dimmed rate. */
export const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

/** A frame a hair early still counts for its slot (ms). */
const SLACK_MS = 2;

/** What the rule remembers between display frames. */
export interface DrawClock {
  lastIdle: number;
  lastCapped: number;
  /** The caller writes it on INPUT_EVENTS. */
  lastInput: number;
  glow: string;
}

export function createDrawClock(store: SectStore, now: number): DrawClock {
  return { lastIdle: 0, lastCapped: 0, lastInput: now, glow: glowKey(store) };
}

/** More pictures a second than this nobody sees; they only heat the card. */
const MOST_FPS = 165;
/** A picture gets this many times the card time it needs, so the queue never fills and other programs keep their share. */
const ROOM = 1.3;
/** Slower than this (ms a picture) never by skipping: then the scene draws smaller instead. */
const SLOWEST_MS = 17.5;
/** The pace only quickens again after this long with time to spare (ms). */
const CALM_MS = 1500;

/**
 * An even pace for a fast screen. A screen of 240 or 360 pictures a second asks for more than any card can give: drawn as
 * fast as they are asked for, pictures pile up before the card and the flight stutters. So every second, third or
 * fourth display frame is drawn, whichever the card holds with room to spare. Call it once a display frame with the
 * card time of a picture (0 = unknown); it returns the cap for drawStep, 0 for none.
 */
export function createPace(): (now: number, cardMs: number) => number {
  const gaps: number[] = [];
  let last = -1;
  let every = 1;
  let calm = 0;
  return (now, cardMs) => {
    if (last >= 0) {
      gaps.push(now - last);
      if (gaps.length > 48) gaps.shift();
    }
    last = now;
    if (gaps.length < 24) return 0;
    // The screen's own beat: late frames only ever make a gap longer.
    const beat = Math.max(1, [...gaps].sort((a, b) => a - b)[gaps.length >> 2]);
    let wish = Math.max(1, Math.ceil(1000 / MOST_FPS / beat - 0.15));
    while (wish * beat < cardMs * ROOM && (wish + 1) * beat <= SLOWEST_MS) wish++;
    if (wish > every) every = wish;
    else if (wish === every) calm = now;
    else if (now - calm > CALM_MS) {
      every--;
      calm = now;
    }
    return every === 1 ? 0 : 1000 / (every * beat);
  };
}

/**
 * What to do in this display frame. "full": draw, something moves. "capped": draw, something moves, at the
 * render-rate cap. "idle": draw, at rest. Null: not this time.
 */
export type DrawStep = "full" | "capped" | "idle" | null;

/** `maxFps`: a render-rate cap, 0 for none. `veiled`: the opening view has never been up on this canvas. `easy`: a frame costs the card next to nothing. */
export function drawStep(c: DrawClock, store: SectStore, now: number, o: { maxFps: number; veiled: boolean; easy?: boolean }): DrawStep {
  // A hotspot gaining or losing the glow renders at the full rate for a moment, so its fade is smooth.
  const key = glowKey(store);
  if (key !== c.glow) {
    c.glow = key;
    wake(store, HOVER_BURST_MS);
  }
  if (store.paused) return null;
  if (isMoving(store) || now < store.wakeUntil) {
    if (o.maxFps <= 0) return "full";
    if (now - c.lastCapped < 1000 / o.maxFps - SLACK_MS) return null;
    c.lastCapped = now;
    return "capped";
  }
  // The pulse (a ~0.5 Hz glow) and the pointer's pick and card need frames, not every display
  // frame: they render at the idle rate.
  const pointerAwake = now < store.hoverWakeUntil;
  // Under the map or a reader that covers it nothing needs to move.
  if (store.modal && !store.reading && !pointerAwake) return null;
  const pulse = !store.reducedMotion && !store.modal && (store.hovered !== null || store.focused !== null || store.selected !== null);
  // Pulse and pointer frames never go below the normal idle rate (reduced motion, a veil or the
  // dimmed rate would make the pick and the card lag); they are never counted as moving frames.
  const base = store.reducedMotion ? IDLE_STILL_FPS : o.veiled ? IDLE_VEILED_FPS : now - c.lastInput > IDLE_DIM_MS ? (o.easy ? IDLE_FPS : IDLE_DIM_FPS) : o.easy ? IDLE_EASY_FPS : IDLE_FPS;
  const fps = pulse || pointerAwake ? Math.max(base, IDLE_FPS) : base;
  if (now - c.lastIdle < 1000 / Math.min(fps, o.maxFps > 0 ? o.maxFps : fps) - SLACK_MS) return null;
  c.lastIdle = now;
  return "idle";
}
