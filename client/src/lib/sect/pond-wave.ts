import { BANK, bankRadius, BLOSSOM_DROP, POND_GRID, pondLanding } from "./still-pond";
import { pondStones } from "./pond-stones";
import { WALK_C, WALK_S, walkClearance } from "./pond-walk";
import { lotusPads } from "./pond-lotus";

const { width: W, height: H, samples: S, rate: HZ, range } = POND_GRID;
const CELLS = W * H;
const X0 = BANK.x - (W - 1) / (2 * S);
const Z0 = BANK.z - (H - 1) / (2 * S);
const MAX_DEPTH = 1.5;
const MAX_CLEARANCE = 2;

interface Basin {
  rgba: Uint8Array;
  center: Float32Array;
  spring: Float32Array;
  drag: Float32Array;
}

/** Hexagonal island and the dressed piers of the zigzag walk. */
function masonry(x: number, z: number) {
  const u = WALK_C*(x+95)-WALK_S*(z+185);
  const v = -WALK_S*(x+95)-WALK_C*(z+185);
  const a = Math.abs(u+9), b = Math.abs(v+1);
  return Math.min(Math.max(b,.8660254*a+.5*b)-5.91,walkClearance(u,v));
}

/** Kept in the area's sliced preparation. The green/blue falloff of a
 * submerged shelf and the local wave speed both follow its depth. */
export function* prepareBasin(): Generator<void, Basin, void> {
  const clear = new Float32Array(CELLS);
  const rgba = new Uint8Array(CELLS * 4);
  const spring = new Float32Array(CELLS), center = new Float32Array(CELLS), drag = new Float32Array(CELLS);
  for (let j = 0; j < H; ++j) {
    const z = Z0 + j / S, dz = z - BANK.z;
    for (let i = 0; i < W; ++i) {
      const x = X0 + i / S, dx = x - BANK.x;
      const a = Math.atan2(dz, dx);
      const r = bankRadius(a) - Math.sqrt(dx * dx + dz * dz);
      // Small inward advance of the planted berm where it covers the rim.
      const berm = 0.24 - 0.23 * Math.sin(7 * a) - 0.16 * Math.sin(19 * a);
      const k = j * W + i;
      clear[k] = Math.min(r - berm, masonry(x, z));
      rgba[k * 4] = rgba[k * 4 + 1] = 128;
      const contour = r + 0.32 * Math.sin(dx * 1.2) * Math.sin(dz * 0.91);
      rgba[k * 4 + 2] = 255 * Math.min(1, (0.12 + 0.34 * Math.max(0, contour)) / MAX_DEPTH);
    }
    if ((j & 7) === 7) yield;
  }
  for (const stone of pondStones()) {
    const { x, z, yaw, long, short } = stone;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const r = long + MAX_CLEARANCE;
    const j0 = Math.max(0, Math.floor((z - r - Z0) * S)), j1 = Math.min(H, Math.ceil((z + r - Z0) * S));
    const i0 = Math.max(0, Math.floor((x - r - X0) * S)), i1 = Math.min(W, Math.ceil((x + r - X0) * S));
    for (let j = j0; j < j1; ++j) {
      const dz = Z0 + j / S - z;
      for (let i = i0; i < i1; ++i) {
        const dx = X0 + i / S - x;
        const u = (dx * c + dz * s) / long, v = (dz * c - dx * s) / short;
        const d = (Math.sqrt(u * u + v * v) - 0.93) * short;
        const k = j * W + i;
        clear[k] = Math.min(clear[k], d);
      }
    }
    yield;
  }
  // Precompute the damped, isotropic nine-point stencil. A dry neighbour
  // contributes zero flux. The quarter-weight diagonals avoid diamond waves.
  for (let j = 1; j < H - 1; ++j) {
    for (let i = 1; i < W - 1; ++i) {
      const k = j * W + i, d = clear[k];
      if (d <= 0) continue;
      rgba[k * 4 + 3] = 255 * Math.min(1, d / MAX_CLEARANCE);
      const depth = Math.min(rgba[k * 4 + 2] * MAX_DEPTH / 255, 0.24 + 0.92 * d);
      rgba[k * 4 + 2] = depth * 255 / MAX_DEPTH;
      const axial = +(clear[k - 1] > 0) + +(clear[k + 1] > 0) + +(clear[k - W] > 0) + +(clear[k + W] > 0);
      const diagonal = +(clear[k - W - 1] > 0) + +(clear[k - W + 1] > 0)
        + +(clear[k + W - 1] > 0) + +(clear[k + W + 1] > 0);
      // Metres per second, slower in the silt. Courant number stays below 0.5.
      const c = Math.min(1.68, Math.sqrt(0.56 + 3.22 * depth)) * S / HZ;
      drag[k] = Math.exp(-(0.34 + 5.4 * Math.exp(-d * 4.4)) / HZ);
      spring[k] = 2 / 3 * c * c;
      center[k] = 1 + drag[k] - spring[k] * (axial + 0.25 * diagonal);
    }
    if ((j & 7) === 7) yield;
  }
  // The floating leaves cast a contact shadow without becoming solid
  // wave barriers. Attenuate the tiny capillary waves under each one.
  for (const { x, z, radius } of lotusPads()) {
    const u = (x - X0) * S, v = (z - Z0) * S, r = (radius + 0.27) * S;
    for (let j = Math.floor(v - r); j <= v + r; ++j) {
      for (let i = Math.floor(u - r); i <= u + r; ++i) {
        const k = j * W + i;
        const d = Math.sqrt((i - u) ** 2 + (j - v) ** 2) / S - radius;
        if (d > 0.27) continue;
        const contact = Math.max(0, Math.min(1, d / 0.27));
        const at = k * 4 + 3;
        rgba[at] = Math.min(rgba[at], 7 + 248 * contact * contact);
        if (d < 0) {
          center[k] -= drag[k] * 0.023;
          drag[k] *= 0.977;
        }
      }
    }
  }
  return { rgba, center, spring, drag };
}

export interface PondTap { x: number; z: number; time: number }

/** Two height buffers. One upload at most per visible frame. R and G
 * are successive heights for interpolation at the actual render time.
 * B holds depth and A the distance to an obstruction in the shallows. */
export class PondWaves {
  private curr = new Float32Array(CELLS);
  private prev = new Float32Array(CELLS);
  private tick = -1;
  private quiet = -1;
  private lastTap = -1;
  blend = 1;

  constructor(private readonly basin: Basin) {}

  get pixels() { return this.basin.rgba; }

  private disturb(x: number, z: number, radius: number, amplitude: number) {
    const u = (x - X0) * S, v = (z - Z0) * S, r = radius * S;
    const j0 = Math.max(1, Math.floor(v - 3 * r)), j1 = Math.min(H - 1, Math.ceil(v + 3 * r));
    const i0 = Math.max(1, Math.floor(u - 3 * r)), i1 = Math.min(W - 1, Math.ceil(u + 3 * r));
    for (let j = j0; j < j1; ++j) {
      for (let i = i0; i < i1; ++i) {
        const k = j * W + i;
        if (!this.basin.spring[k]) continue;
        // A small loss of height at the centre, its volume in the raised rim.
        const q = ((i - u) ** 2 + (j - v) ** 2) / (r * r);
        const drop = amplitude * (q - 1) * Math.exp(-q);
        this.curr[k] += drop;
        // Start the displaced column travelling down, not stationary.
        this.prev[k] += 0.65 * drop;
      }
    }
    this.quiet = this.tick + HZ * 10;
  }

  private step() {
    const a = this.curr, b = this.prev;
    const { spring, center, drag } = this.basin;
    for (let k = W + 1; k < CELLS - W - 1; ++k) {
      if (spring[k] === 0) continue;
      const cross = a[k - 1] + a[k + 1] + a[k - W] + a[k + W];
      const corners = a[k - W - 1] + a[k - W + 1] + a[k + W - 1] + a[k + W + 1];
      b[k] = center[k] * a[k] - drag[k] * b[k] + spring[k] * (cross + 0.25 * corners);
    }
    this.curr = b;
    this.prev = a;
  }

  private clear() {
    this.curr.fill(0);
    this.prev.fill(0);
    this.quiet = -1;
  }

  private pack() {
    const { curr, prev, pixels } = this;
    const scale = 127 / range;
    for (let k = 0; k < CELLS; ++k) {
      pixels[k * 4] = Math.max(0, Math.min(255, 128.5 + prev[k] * scale));
      pixels[k * 4 + 1] = Math.max(0, Math.min(255, 128.5 + curr[k] * scale));
    }
  }

  /** Returns whether a new texture is needed. A seek or return from a
   * background tab discards old energy instead of replaying missed minutes. */
  advance(clock: number, tap?: PondTap): boolean {
    const frame = Number.isFinite(clock) && clock > 0 ? clock * HZ : 0;
    const target = Math.ceil(frame);
    this.blend = frame - target + 1;
    let changed = false;
    if (target < this.tick || this.tick < 0 || target - this.tick > 12) {
      changed = this.quiet >= 0;
      if (changed) this.clear();
      if (target < this.tick) this.lastTap = -1;
      this.tick = Math.max(0, target - 1);
    }
    const { contact, period } = BLOSSOM_DROP;
    while (this.tick < target) {
      ++this.tick;
      const t = this.tick / HZ;
      const gust = Math.floor((t - contact + 1e-8) / period);
      if (gust >= 0 && Math.ceil((gust * period + contact) * HZ - 1e-7) === this.tick) {
        const p = pondLanding(gust);
        this.disturb(p.x, p.z, 0.245, 0.0092);
      }
      if (tap && tap.time > 0 && tap.time > this.lastTap && t >= tap.time && t - tap.time < 0.35) {
        this.lastTap = tap.time;
        this.disturb(tap.x, tap.z, 0.33, 0.012);
      }
      if (this.quiet < 0) continue;
      if (this.tick >= this.quiet) this.clear();
      else this.step();
      changed = true;
    }
    if (changed) this.pack();
    return changed;
  }
}
