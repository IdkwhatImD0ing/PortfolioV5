import { STIRS, STIR_S } from "../../wgsl/water-events";

/**
 * What the visitor's pointer has lately done to the water: small touches along its way over a pond, and the quick movements
 * that koi shy from (its breath through the air is in wgsl/touch.ts). Short lists, each entry [x, y, z, second].
 * A list is only written at intervals long enough that nothing is overwritten while it still shows, so nothing jumps.
 */
export const STARTLES = 4;
export const STARTLE_S = 4;
const STIR_EVERY = STIR_S / STIRS + 0.01;
const STARTLE_EVERY = STARTLE_S / STARTLES + 0.01;

/** A ring buffer of four numbers an entry, packed for the card with only the live ones in front. */
class Trail {
  readonly packed: Float32Array<ArrayBuffer>;
  private list: [number, number, number, number][] = [];
  private last = -1e9;
  constructor(private room: number, private life: number, private every: number) {
    this.packed = new Float32Array(room * 4);
  }
  add(a: number, b: number, c: number, now: number): boolean {
    if (now - this.last < this.every) return false;
    this.last = now;
    this.list.push([a, b, c, now]);
    if (this.list.length > this.room) this.list.shift();
    return true;
  }
  /** Drops what is over and returns how many are left. */
  settle(now: number): number {
    while (this.list.length && now - this.list[0][3] >= this.life) this.list.shift();
    this.packed.fill(0);
    this.list.forEach((e, i) => this.packed.set(e, i * 4));
    return this.list.length;
  }
}

export class Wakes {
  private water = new Trail(STIRS, STIR_S, STIR_EVERY);
  private flight = new Trail(STARTLES, STARTLE_S, STARTLE_EVERY);
  /** (x, z, second, how hard) as wgsl/surface.ts reads them. */
  private stirred = new Float32Array(STIRS * 4);

  /** `hard`: 0 to 1, how fast the finger went. */
  stir(x: number, z: number, now: number, hard: number) {
    this.water.add(x, z, 0.35 + 0.65 * hard, now);
    if (hard > 0.5) this.flight.add(x, z, hard, now);
  }

  /** The stirs for the water, and how many; call once a frame. */
  settle(now: number): number {
    const n = this.water.settle(now);
    for (let i = 0; i < STIRS * 4; i += 4) {
      const [x, z, hard, t] = [this.water.packed[i], this.water.packed[i + 1], this.water.packed[i + 2], this.water.packed[i + 3]];
      this.stirred.set([x, z, t, hard], i);
    }
    return n;
  }
  get stirs(): Float32Array<ArrayBuffer> {
    return this.stirred;
  }
  /** Startles (x, z, how hard, second), and how many. */
  forLife(now: number): { startles: Float32Array<ArrayBuffer>; startleCount: number } {
    const startleCount = this.flight.settle(now);
    return { startles: this.flight.packed, startleCount };
  }
}
