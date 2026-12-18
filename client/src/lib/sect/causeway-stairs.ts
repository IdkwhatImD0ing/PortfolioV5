import { type RailPoint, STEP_CUTS } from "./causeway-route";

export type Tint = readonly [number, number, number];
export type Flight = { x: number; y: number; z: number; rows: string };
export type FlightBook = { revision: string; walls: string[]; stairs: Flight[] };

export const GAIN = 3;
export const RAIL = {
  trim: 0, outer: 1, inner: 2, post: 3, lantern: 4, tread: 5, approach: 6, relief: 7,
} as const;

const limestone: Tint = [.54, .495, .413];
const pale: Tint = [.615, .571, .48];

/** Fixed buffers per streamed stair. Keep the position/index layout of the
 * original coping. Eight extra bytes on close sets carry local dimensions,
 * the material, and separate sun and sky access for that surface. */
export class StairBuilder {
  private readonly position: Float32Array;
  private readonly color: Uint16Array;
  private readonly index: Uint16Array;
  private readonly metric: Int16Array | null;
  count = 0;
  private nIndex = 0;
  kind: number = RAIL.trim;
  light = 255;

  constructor(capacity: number, readonly detailed: boolean) {
    this.position = new Float32Array(capacity * 3);
    this.color = new Uint16Array(capacity * 3);
    this.metric = detailed ? new Int16Array(capacity * 4) : null;
    this.index = new Uint16Array(capacity * 6);
  }

  /** Local axes point out, up, and along the wall towards the next stone. */
  vertex(
    p: RailPoint, u: number, h: number, v: number, tint: Tint, gain: number,
    x = u, y = h, z = v, kind = this.kind, light = this.light,
  ) {
    const i = this.count++, j = i * 3;
    this.position[j] = p.x + p.nx * u - p.nz * v;
    this.position[j + 1] = p.y + h;
    this.position[j + 2] = p.z + p.nz * u + p.nx * v;
    const k = 65535 / GAIN * gain;
    this.color[j] = Math.round(tint[0] * k);
    this.color[j + 1] = Math.round(tint[1] * k);
    this.color[j + 2] = Math.round(tint[2] * k);
    if (this.metric) {
      this.metric[4 * i] = Math.round(100 * x);
      this.metric[4 * i + 1] = Math.round(100 * y);
      this.metric[4 * i + 2] = Math.round(256 * z);
      this.metric[4 * i + 3] = 256 * kind + light;
    }
  }

  triangle(a: number, b: number, c: number) {
    this.index[this.nIndex++] = a;
    this.index[this.nIndex++] = b;
    this.index[this.nIndex++] = c;
  }

  join(start: number, count: number, closed: boolean) {
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = start + i;
      const b = start + ((i + 1) % count);
      this.triangle(a, a + count, b + count);
      this.triangle(a, b + count, b);
    }
  }

  /** The two polished paths don't follow the exact same centreline on each
   * tread. Round over the lip into the existing riser and darken the bed. */
  *flight(data: Flight) {
    const bytes = atob(data.rows);
    const stride = 9 + STEP_CUTS.length;
    const short = (k: number) => ((bytes.charCodeAt(k) | (bytes.charCodeAt(k + 1) << 8)) << 16) >> 16;
    const p = { x: 0, y: 0, z: 0, nx: 1, nz: 0 };
    const first = this.count;
    let distance = 0, landing = 0, blocks = 0;
    for (let j = 0; j < bytes.length; j += stride) {
      if (j % (24 * stride) === 0) yield;
      const x = (data.x + short(j)) / 100, z = (data.z + short(j + 4)) / 100;
      const theta = short(j + 6) * Math.PI / 18000;
      const rise = bytes.charCodeAt(j + 8) / 1000;
      if (j) distance += Math.hypot(p.x - x, p.z - z);
      p.x = x;
      p.y = (data.y + short(j + 2)) / 100;
      p.z = z;
      p.nx = Math.cos(theta);
      p.nz = Math.sin(theta);
      const phase = x * 4.17 + z * 6.51;
      const repair = rise > .1 && Math.sin(phase * 52.65) < -.992;
      const gain = repair ? 1.064 : .996 + .057 * Math.sin(phase * 7.3);
      const drift = .17 * Math.sin(distance * .34);
      const tint = repair ? pale : limestone;
      for (let row = rise > .02 ? 0 : 4; row <= 4; row++) {
        // Set out a whole number of paving courses from the previous lip
        // to the next riser. A long turn appears as short stone flags.
        if (row === 4 && (!j || rise > .02)) {
          let length = 0;
          for (let k = j + stride; k < bytes.length; k += stride) {
            length += Math.hypot(short(k) - short(k - stride), short(k + 4) - short(k + 4 - stride)) / 100;
            if (bytes.charCodeAt(k + 8) > 20) break;
          }
          landing = distance;
          blocks = length > .68 ? Math.max(1, Math.round(length / .894)) / length : 0;
        }
        for (let k = 0; k < STEP_CUTS.length; k++) {
          const t = STEP_CUTS[k];
          const u = 2.516 * t;
          const wear = repair ? 0 : Math.exp(-2.9 * (Math.abs(u + drift) - 1.03) ** 2);
          const knock = Math.max(0, Math.cos(91.9 * phase + 7.1 * t) - .75);
          const edge = 1 - .33 * (t * t) ** 4;
          let h = .036 - .01 * wear, v = 0, shade = 1, bevel = 1;
          if (row === 0) {
            h -= rise; v = -.101; shade = .93; bevel = .55;
          } else if (row === 1) {
            h -= rise + .007; v = -.032; shade = .62; bevel = 0;
          } else if (row === 2) {
            h = -.043 - .013 * wear; v = -.044; shade = .871; bevel = .29;
          } else if (row === 3) {
            h = .012 - .014 * wear - .11 * knock;
            v = -.062 + .017 * wear + .058 * knock; shade = 1.068; bevel = .91;
          } else if (rise > .02) v = .022;
          if (row === 4 && (!j || j + stride === bytes.length)) h = .014;
          if (blocks && (row === 0 || row === 4)) bevel = 2 + (distance - landing) * blocks;
          this.vertex(p, u, h, v, tint, gain * shade * edge,
            u, distance + v, bevel, RAIL.tread, bytes.charCodeAt(j + 9 + k));
        }
        const n = STEP_CUTS.length;
        if (this.count > first + n) this.join(this.count - 2 * n, n, false);
      }
    }
  }

  finish() {
    if (!this.nIndex || this.count > 65535 || this.count * 3 > this.position.length || this.nIndex > this.index.length) {
      return null;
    }
    return {
      position: this.position.slice(0, this.count * 3),
      color: this.color.slice(0, this.count * 3),
      index: this.index.slice(0, this.nIndex),
      metric: this.metric?.slice(0, this.count * 4),
    };
  }
}
