import type { Vec3 } from "../gpu/math";
import { stopOf } from "./layout";
import type { LampDef } from "./types";

/**
 * The visitor's own sky lanterns. A tap on the open sky over the summit lights one just below the picture (on the terrace,
 * where that is to be seen); it rises straight through the place that was tapped and goes with the others. The touch table
 * forgets a tap after ten seconds and these fly on for more than a minute, so they have a short list of their own. A row is
 * all there is to know: the shader (wgsl/life.ts) and the lamps work out the rest from the clock.
 */
export const SENT = 16;
/** Seconds one can be seen, and how many fly at once: when one more goes up, the oldest goes out softly. */
export const SENT_S = 75;
export const SENT_MOST = 12;
const OUT_S = 2.5;
/** What it slows down to once it has passed the place that was tapped, metres a second. */
const FLOAT = 1.05;

export interface Sent {
  from: Vec3;
  second: number;
  /** The way it leaves the eye, as an angle: sin for x, -cos for z. */
  angle: number;
  /** Metres a second until it passes the place, and how many seconds that takes. */
  rise: number;
  pass: number;
  /** The second at which it has gone out. */
  until: number;
}

const SUMMIT = stopOf("summit");
/** Whoever holds it up stands on the terrace. */
const HAND = SUMMIT.at[1] + 1.4;
/** It hangs a moment before it has the warmth to rise. */
const slow = (t: number) => t - 0.8 * (1 - Math.exp(-t / 0.8));

/** `low`: how far down the picture reaches, radians over the horizon. */
export function light(eye: Vec3, dir: Vec3, low: number, second: number): Sent {
  const flat = Math.hypot(dir[0], dir[2]) || 1e-6;
  const way = [dir[0] / flat, dir[2] / flat];
  // Close enough to be large, on the terrace if that lies there.
  const o = [eye[0] - SUMMIT.at[0], eye[2] - SUMMIT.at[2]];
  const b = o[0] * way[0] + o[1] * way[1];
  const disc = b * b - (o[0] ** 2 + o[1] ** 2 - (SUMMIT.radius - 2) ** 2);
  const [near, far] = disc > 0 ? [-b - Math.sqrt(disc), -b + Math.sqrt(disc)] : [0, Infinity];
  const away = far > 22 ? Math.min(Math.max(30, near + 1), Math.max(22, far), 40) : 30;
  const from: Vec3 = [eye[0] + way[0] * away, Math.max(HAND, eye[1] + away * Math.tan(low) - 0.4), eye[2] + way[1] * away];
  const high = Math.max(3, eye[1] + (away * dir[1]) / flat - from[1]);
  const pass = Math.min(6, Math.max(2.4, high / 3.2));
  return { from, second, angle: Math.atan2(way[0], -way[1]), rise: high / slow(pass), pass, until: second + SENT_S };
}

/** Where it is; the same sums as sentAt in wgsl/life.ts, without its small swaying. `wind`: direction of the wind, x and z. */
export function sentPlace(s: Sent, second: number, wind: readonly [number, number] = [0, 0]): Vec3 {
  const age = Math.max(0, second - s.second);
  const after = Math.max(0, age - s.pass);
  const up = s.rise * slow(age - after) + FLOAT * after + (s.rise * (1 - Math.exp(-s.pass / 0.8)) - FLOAT) * 2 * (1 - Math.exp(-after / 2));
  const out = 1.5 * (after - 5 * (1 - Math.exp(-after / 5)));
  const drift = 0.75 * (after - 6 * (1 - Math.exp(-after / 6)));
  return [s.from[0] + Math.sin(s.angle) * out + wind[0] * drift, s.from[1] + up, s.from[2] - Math.cos(s.angle) * out + wind[1] * drift];
}

export const SENT_WGSL = /* wgsl */ `
/** Where a visitor's lantern is after age seconds (scene/sent.ts sentPlace). a: where it was lit and when; b: way, rise, pass. */
fn sentPlace(a: vec4f, b: vec4f, age: f32, wind: vec2f) -> vec3f {
  let after = max(age - b.z, 0.0); let t = age - after;
  let up = b.y * (t - 0.8 * (1.0 - exp(-t / 0.8))) + ${FLOAT} * after + (b.y * (1.0 - exp(-b.z / 0.8)) - ${FLOAT}) * 2.0 * (1.0 - exp(-after / 2.0));
  let out = 1.5 * (after - 5.0 * (1.0 - exp(-after / 5.0))); let drift = 0.75 * (after - 6.0 * (1.0 - exp(-after / 6.0)));
  return a.xyz + vec3f(sin(b.x) * out + wind.x * drift, up, -cos(b.x) * out + wind.y * drift);
}
`;

export class SentLanterns {
  /** Each keeps its place in the list for as long as it flies: the thing that draws it stays the same. */
  private slots: (Sent | null)[] = Array.from({ length: SENT }, () => null);
  readonly rows = new Float32Array(SENT * 8);

  send(eye: Vec3, dir: Vec3, low: number, second: number): void {
    this.settle(second);
    const flying = this.slots.filter((s): s is Sent => !!s && s.until - second > OUT_S).sort((a, b) => a.second - b.second);
    if (flying.length >= SENT_MOST) flying[0].until = second + OUT_S;
    const free = this.slots.indexOf(null);
    if (free >= 0) this.slots[free] = light(eye, dir, low, second);
  }
  /** Forgets those that are out, writes the rows for the card and says how many there are. */
  settle(second: number): number {
    let n = 0;
    this.rows.fill(0);
    this.slots.forEach((s, i) => {
      if (!s) return;
      if (second >= s.until) this.slots[i] = null;
      else {
        n++;
        this.rows.set([...s.from, s.second, s.angle, s.rise, s.pass, s.until], i * 8);
      }
    });
    return n;
  }
  /** The warm light of those that are still near the ground. */
  lamps(second: number): LampDef[] {
    return this.slots.flatMap((s) => {
      if (!s) return [];
      const position = sentPlace(s, second);
      const near = 1 - Math.min(1, Math.max(0, (position[1] - SUMMIT.at[1] - 6) / 12));
      const lit = Math.min(1, Math.max(0, (second - s.second) / 0.9)) * near;
      return lit > 0.01 ? [{ position, color: [150 * lit, 62 * lit, 16 * lit] as Vec3, reach: 18, size: 0.5 }] : [];
    });
  }
}
