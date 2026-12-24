/**
 * What the browser remembers of the last flight. A phone's browser ends a page that takes too much memory and loads it
 * again, and a page that then does the same once more is replaced by an error ("A problem repeatedly occurred"). The page
 * gets no word of it. So a flight leaves a mark while it is on, and takes it back when the visitor leaves: a mark that is
 * still there when the page loads means that the last flight was cut off. Then the portfolio opens as one page, with a link
 * to try the flight again (docs/scene/phone-memory.md).
 */
import type { SceneKind } from "./scene-choice";

export const TRY_KEY = "sect.flight.try";
/** After this long the flight gets another chance by itself: browsers and the scene change. */
export const TRY_FORGET_MS = 3 * 24 * 3600_000;
/** A flight that has lasted this long is fine (ms with the scene up). */
export const TRY_FINE_MS = 60_000;

type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface LastTry {
  /** When it began (Date.now()). */
  at: number;
  scene: SceneKind;
  /** The flight is on: nobody has left it. */
  open: boolean;
  /** How far it came, in plain words. */
  step: string;
  /** What the scene held on the graphics card, in MB. */
  mb: number;
  /** Flights cut off since the last good one. */
  cut: number;
  /** The visitor has asked for the flight after one was cut off: let him, once. */
  again?: boolean;
}

export function readTry(shelf: Shelf | null, now: number): LastTry | null {
  try {
    const t = JSON.parse(shelf?.getItem(TRY_KEY) ?? "null") as LastTry | null;
    if (!t || typeof t !== "object" || typeof t.at !== "number" || typeof t.cut !== "number") return null;
    return now - t.at > TRY_FORGET_MS || t.at > now + 60_000 ? null : t;
  } catch {
    return null;
  }
}

function write(shelf: Shelf | null, t: LastTry | null): void {
  try {
    if (t) shelf?.setItem(TRY_KEY, JSON.stringify(t));
    else shelf?.removeItem(TRY_KEY);
  } catch {
    // Storage blocked or full: then nothing is remembered.
  }
}

/** Flights cut off by now, the one whose mark is still there among them. */
const cutBy = (t: LastTry | null) => (t ? t.cut + (t.open ? 1 : 0) : 0);

/**
 * May this visit fly? A phone is not asked twice. A computer that was switched off in the middle of a flight leaves the same
 * mark, so there it takes two.
 */
export function mayFly(t: LastTry | null, phone: boolean): boolean {
  return cutBy(t) < (phone ? 1 : 2) || (!!t?.again && !t.open);
}

/** The last flight was cut off and this visit does not fly: keeps that, without the mark of a flight that is on. */
export function groundTry(shelf: Shelf | null, now: number): LastTry | null {
  const t = readTry(shelf, now);
  if (!t) return null;
  const kept = { ...t, open: false, again: false, cut: cutBy(t) };
  write(shelf, kept);
  return kept;
}

/** The visitor asks for the flight all the same. */
export function askAgain(shelf: Shelf | null, now: number): void {
  const t = readTry(shelf, now);
  if (t) write(shelf, { ...t, again: true });
}

/** The graphics may go away while nobody looks, and word of it comes with the visitor's return (ms). */
const RETURN_MS = 3000;

/** One flight's mark, from its first download to the visitor's leaving. It is on while the flight is on and the page is seen. */
export class FlightMark {
  private t: LastTry;
  /** The page shows the flight, or is bringing it. */
  private flight = true;
  private seen = true;
  private seenSince = -Infinity;
  /** How long the flight has been up, and when that was last counted. */
  private fine = 0;
  private last: number | null = null;
  /** It has been cut off, and that is the last word on it. */
  private over = false;

  constructor(private readonly shelf: Shelf | null, scene: SceneKind, private readonly clock: () => number = Date.now) {
    const before = readTry(shelf, clock());
    // Whoever asked for this flight may have it again after leaving it: only a crash takes that back.
    this.t = { at: clock(), scene, open: true, step: "start", mb: 0, cut: cutBy(before), ...(before?.again ? { again: true } : {}) };
    write(shelf, this.t);
  }

  /** How far it has come. `flying`: the visitor is in and the scene is drawn. Nothing while it is not on: another tab may be flying. */
  step(step: string, mb: number, flying = false): void {
    if (this.over || !this.t.open) return;
    const now = this.clock();
    if (flying && this.last !== null) this.fine += now - this.last;
    this.last = flying ? now : null;
    this.t = { ...this.t, step, mb: Math.round(mb), ...(this.fine >= TRY_FINE_MS ? { cut: 0 } : {}) };
    write(this.shelf, this.t);
  }

  /** The page shows the flight, or something else in its place (the page view, an error). */
  show(flight: boolean): void {
    this.flight = flight;
    this.settle();
  }

  /** The visitor sees the page, or has left it or looks at another: whatever ends it then is no fault of the flight. */
  look(seen: boolean): void {
    if (seen && !this.seen) this.seenSince = this.clock();
    this.seen = seen;
    this.settle();
  }

  private settle(): void {
    const open = this.flight && this.seen;
    if (this.over || open === this.t.open) return;
    this.last = null;
    this.t = { ...this.t, open };
    write(this.shelf, this.t);
  }

  /**
   * The graphics card has let the scene go. On a phone that is the same want of memory, only the page has lived to tell; but
   * not while the visitor was elsewhere, when phones take the graphics from every page. True when the next visit will stay
   * on the ground for it, so that the page can load again now.
   */
  phoneFell(step: string, phone: boolean): boolean {
    if (!phone || !this.seen || this.clock() - this.seenSince < RETURN_MS) return false;
    this.over = true;
    this.t = { ...this.t, open: false, again: false, step, cut: this.t.cut + 1 };
    write(this.shelf, this.t);
    return !mayFly(readTry(this.shelf, this.clock()), true);
  }
}

/** One line for ?debug=1. */
export function tryLine(t: LastTry | null): string {
  if (!t) return "";
  return `last flight: ${t.scene} scene, ${t.step}, ${t.mb} MB on the card, ${t.open ? "still on" : "over"}, cut off ${t.cut} time${t.cut === 1 ? "" : "s"}, ${new Date(t.at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
