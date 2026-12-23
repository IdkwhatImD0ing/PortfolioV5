import { gustAt } from "../wgsl/wind";
import { after, around, type Mover, type Rows } from "./movers";

/** Degrees a paper lantern leans when the wind blows at its common strength, and how far it then swings by itself. */
const LEAN = 2.6;
const SWING = 2.4;

/**
 * What the wind does to a thing that hangs (Mover.hang) after `seconds`: it leans with the gusts that come over the land, the
 * same that lift the flags, a little behind them since it has weight, and swings as a pendulum of its length does, the more
 * the harder it has blown just before.
 */
export function swayOf(m: Mover, seconds: number, wind: readonly number[]): Rows | null {
  if (!m.hang) return null;
  const { at, long } = m.hang;
  const l = Math.hypot(wind[0], wind[1]) || 1;
  const way = [wind[0] / l, wind[1] / l] as const;
  const blew = (ago: number) => gustAt(at[0], at[2], seconds - ago, way);
  const lean = LEAN * (0.2 * blew(0.2) + 0.35 * blew(0.7) + 0.3 * blew(1.3) + 0.15 * blew(2.0));
  const stirred = 0.25 * blew(1) + 0.25 * blew(2.5) + 0.25 * blew(4) + 0.25 * blew(5.5);
  // Its middle hangs at about two thirds of its length.
  const period = 2 * Math.PI * Math.sqrt((0.67 * long) / 9.81);
  const own = at[0] * 1.7 + at[2] * 0.9;
  const RAD = Math.PI / 180;
  const along = lean + SWING * stirred * Math.sin((seconds / period) * 2 * Math.PI + own);
  const across = 0.45 * SWING * stirred * Math.sin((seconds / (period * 1.04)) * 2 * Math.PI + own * 2.3);
  return after(around(at, [way[0], 0, way[1]], across * RAD), around(at, [-way[1], 0, way[0]], along * RAD));
}
