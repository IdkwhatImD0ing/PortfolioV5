/**
 * While someone reads (a reader's ink lies over the left of the picture), the view turns a little, so the place's landmark
 * stands in the clear part on the right. Only the turn: the camera stays where the stop put it.
 *
 * Pure: plain numbers.
 */
import type { AreaId } from "./areas";

/**
 * Degrees to the left at each stop, on a 16:9 screen: from where the landmark stands in the stop's own picture to about four
 * fifths of the way across. Chosen by eye on the pages themselves. The summit's moon and pavilion stand there anyway.
 */
export const READING_TURN: Readonly<Record<AreaId, number>> = {
  gate: 17,
  mirror: 19,
  forge: 17,
  arena: 21,
  mission: 21,
  library: 16,
  steles: 17,
  scroll: 10,
  formation: 10,
  abode: 15,
  summit: 3,
};

/** The turn for a window, radians: none where the ink comes from below (reading.css: under 48rem wide) or the picture is upright. */
export function readingTurn(area: AreaId | null, width: number, height: number): number {
  if (!area || width < 768 || width < height * 1.15) return 0;
  // A wider picture sees more to the side, so the same place on the screen is more of a turn. On a narrow one the ink reaches further.
  const share = Math.min(1.25, Math.max(0.96, width / height / (16 / 9)));
  return (READING_TURN[area] * share * Math.PI) / 180;
}

/** The turn under way: where it is, where it goes, how fast (radians, seconds). */
export interface Aside {
  yaw: number;
  to: number;
  speed: number;
}

/** Sets how long the turn takes: it has all but settled after about four times this, seconds. Slow on purpose: quick turns make people sick. */
const SETTLE = 0.72;

/** One step of `dt` seconds: it starts and ends softly and never swings past. True while it moves. */
export function stepAside(a: Aside, dt: number, atOnce: boolean): boolean {
  if (a.yaw === a.to && a.speed === 0) return false;
  if (atOnce) {
    a.yaw = a.to;
    a.speed = 0;
    return true;
  }
  const w = 2 / SETTLE;
  const x = w * Math.min(dt, 0.1);
  const fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const off = a.yaw - a.to;
  const pull = (a.speed + w * off) * Math.min(dt, 0.1);
  a.speed = (a.speed - w * pull) * fade;
  a.yaw = a.to + (off + pull) * fade;
  if (Math.abs(a.yaw - a.to) < 2e-4 && Math.abs(a.speed) < 1e-3) {
    a.yaw = a.to;
    a.speed = 0;
  }
  return true;
}
