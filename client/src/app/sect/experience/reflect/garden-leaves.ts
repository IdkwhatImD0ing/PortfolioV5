import type { GardenMesh, Tint } from "./garden-mesh";

export type Root = { x: number; y: number; z: number };
export type Random = () => number;
export const TAU = 2 * Math.PI;

export const ginkgo: Tint = [0.175, 0.231, 0.049];
export const jade: Tint = [0.065, 0.138, 0.049];
export const willow: Tint = [0.107, 0.178, 0.057];
export const bamboo: Tint = [0.132, 0.216, 0.043];
export const plum: Tint = [0.83, 0.414, 0.38];
export const azalea: Tint = [0.76, 0.195, 0.193];

/** An individual spray. Its base remains attached, its free end has more
 * light and bends with the travelling gust. Twisting the stem reveals
 * both faces of the leaves over the course of the flight. */
export function sprig(
  mesh: GardenMesh, root: Root, angle: number, run: number, rise: number,
  tile: number, base: Tint, gain: number, flex: number, random: Random, transmission = 0.24,
) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const twist = (random() - 0.5) * 2.62;
  const along = Math.sqrt(run * run + rise * rise);
  const flower = transmission > 0.8;
  const side = along * ((flower ? 0.39 : 0.31) + random() * 0.23);
  const ct = Math.cos(twist) * side, st = Math.sin(twist) * side / Math.max(0.01, along);
  const dx = rise * c * st - s * ct, dy = -run * st, dz = rise * s * st + c * ct;
  const u = (tile % 4) / 4, v = Math.floor(tile / 4) / 4;
  const invert = random() < 0.5;
  const start = mesh.count;
  for (let i = 0; i < 4; ++i) {
    const end = i >> 1, sign = (i & 1) ? 1 : -1;
    const k = end ? 1 : -0.05;
    const width = sign * (end ? 1.07 : 0.88);
    const t = sign * 0.37;
    mesh.vertex(
      root.x + k * run * c + width * dx, root.y + k * rise + width * dy, root.z + k * run * s + width * dz,
      base, gain * (end ? 1.14 : flower ? 0.62 : 0.33),
      c * 0.66 - t * s, end ? 0.83 : 0.42, s * 0.66 + t * c,
      transmission, end * flex, u + ((i & 1) !== +invert ? 0.247 : 0.003), v + (end ? 0.247 : 0.003),
    );
  }
  mesh.index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
}

/** A lobe of an uneven crown, open at the bottom, congested where
 * this year's shoots catch the light. Used at several heights. */
export function crown(
  mesh: GardenMesh, root: Root, radius: number, height: number, tint: Tint,
  low: boolean, random: Random, blossom?: Tint, fine = false,
) {
  const phase = TAU * random();
  const count = Math.ceil((low ? 27 : 53) * Math.min(1.6, 0.64 + radius * 0.38));
  const lean = random() * 0.56 - 0.28;
  for (let i = 0; i < count; i++) {
    const theta = phase + i * 2.39996 + random() * 0.49;
    const t = 0.17 + 0.83 * (i + random()) / count;
    const span = Math.sqrt(1 - t * t) * (0.56 + 0.43 * random());
    const h = height * (t + 0.11 * Math.sin(theta * 3 + phase));
    const r = radius * span * (0.83 + 0.22 * Math.sin(theta * 2.2));
    const flank = 0.25 + 0.34 * random();
    const p = {
      x: root.x + (lean * t + flank * r * Math.cos(theta) / radius) * radius,
      y: root.y + h * 0.42,
      z: root.z + flank * r * Math.sin(theta),
    };
    const flower = blossom && i % 8 === 0;
    const tile = flower ? 12 + ((i >> 3) & 1) : (fine ? 4 : 0) + Math.floor(random() * (fine ? 3 : 4));
    const sun = Math.max(0, 0.25 * t - 0.64 * Math.cos(theta) + 0.23 * Math.sin(theta));
    const gain = (0.48 + 0.76 * random()) * (0.65 + 0.66 * t + sun * 0.69);
    const run = r * (1 - flank) + radius * (0.14 + 0.23 * random());
    sprig(mesh, p, theta, run, h * 0.62, tile, flower ? blossom : tint, gain, 0.62, random);
  }
}

/** A tuft of arching fronds or upright sedges. Each starts in soil. */
export function tuft(
  mesh: GardenMesh, root: Root, scale: number, count: number,
  tint: Tint, random: Random, fern = false,
) {
  const phase = TAU * random();
  for (let i = 0; i < count; i++) {
    const a = phase + i * 2.39996 + random() * 0.47;
    const s = scale * (0.52 + random() * 0.59);
    const range = (i + 0.26) / count;
    const r = fern ? 0.48 + 0.46 * range : 0.12 + 0.47 * range;
    const y = fern ? 0.63 - 0.46 * range : 1.05 - 0.35 * range;
    const tile = fern ? 7 + (i & 1) : 9 + (i % 3);
    sprig(mesh, root, a, s * r, s * y, tile, tint, 0.71 + 0.68 * random(), Math.min(0.78, s), random);
  }
}
