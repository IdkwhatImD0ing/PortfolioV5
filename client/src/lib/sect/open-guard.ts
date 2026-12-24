/**
 * A double click must not close what its first click opened, nor press something inside it: for a moment after opening,
 * a pointer's presses are ignored. Keys are never held back.
 */
export const OPEN_GUARD_MS = 400;

/** `detail`: the event's click count, 0 for a click a key made. `openedAt` and `now` on the same clock, ms. */
export const pressedTooSoon = (detail: number, openedAt: number, now: number): boolean => detail > 0 && now - openedAt < OPEN_GUARD_MS;
