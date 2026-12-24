/** The clock of the forge's qi wheel: seconds it has turned, and how fast it runs now (1: as fast as the scene's). */
export interface WheelClock {
  seconds: number;
  pace: number;
}
/** It runs down within a second, and takes a little longer to be on its way again. */
const DOWN = 4.2;
const UP = 1.6;

/** The clock `dt` seconds later. `held`: somebody has the pointer or the keyboard on a relic. `push`: how much faster it is driven (kicks.ts). */
export function turnOn({ seconds, pace }: WheelClock, dt: number, held: boolean, push = 0): WheelClock {
  if (dt <= 0) return { seconds, pace };
  // It takes a push quicker than it gets going by itself.
  const [to, rate] = held ? [0, DOWN] : [1 + push, push > 0 ? DOWN : UP];
  let next = to + (pace - to) * Math.exp(-rate * dt);
  if (Math.abs(next - to) < 0.02) next = to;
  // The mean of the two, so that slow and fast screens agree on where it comes to rest.
  return { seconds: seconds + (dt * (pace + next)) / 2, pace: next };
}
