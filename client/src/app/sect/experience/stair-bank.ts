import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";

// Vertical intersections with the packed gate.baked.A1.detail.rock.c3
// triangles. X stations follow the breaks in slope by the west parapet.
// South of Z=74 the grade is almost constant. Sample more densely above it.
const slope = [
  // z     -19     -17     -15     -14     -13    -12.5
  [50, 24.968, 28.474, 32.080, 33.475, 34.870, 35.596],
  [56, 20.752, 24.441, 28.106, 29.509, 30.910, 31.610],
  [62, 16.593, 20.420, 24.136, 25.544, 26.953, 27.656],
  [68, 12.762, 16.531, 20.206, 21.600, 23.001, 23.701],
  [71, 11.057, 14.718, 18.276, 19.645, 21.032, 21.726],
  [74,  9.415, 12.905, 16.340, 17.698, 19.061, 19.746],
  [80,  5.598,  9.001, 12.401, 13.759, 15.117, 15.796],
  [86,  1.640,  5.043,  8.443,  9.801, 11.159, 11.838],
  [95, -4.292,  -.889,  2.511,  3.870,  5.228,  5.907],
];

export function bankHeight(x: number, z: number) {
  const u = x < -15 ? (x + 19) * .5 : x < -13 ? x + 17 : Math.min(5, 4 + 2 * (x + 13));
  const j = Math.min(4, Math.floor(u)) + 1, f = u - j + 1;
  let i = 1;
  while (i < slope.length - 1 && slope[i][0] < z) i++;
  const a = slope[i - 1], b = slope[i], t = (z - a[0]) / (b[0] - a[0]);
  return (a[j] * (1 - f) + a[j + 1] * f) * (1 - t) + (b[j] * (1 - f) + b[j + 1] * f) * t;
}

// Write to the same two batches as the trees. Keep the sampling independent
// of their random stream so changing the scree won't perturb the canopy.
export function* stairBank(
  low: boolean, wood: number[], bark: number[], faces: number[],
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, angle: number, rise: number, size: number, sun: number) => void,
) {
  const rng = seededRandom(57963);
  const rand = (a: number, b: number) => a + (b - a) * rng();
  const ground = (x: number, z: number, h: number) => new Vector3(x, bankHeight(x, z) + h, z);
  // Buttress roots radiate uphill into fissures, then fork and dive.
  for (const [x, z] of [[-17, 78], [-18, 55]]) {
    yield;
    for (const [dx, dz] of [[2.8, -1.6], [1.42, -3.55], [3.06, 1.32], [.38, 4.33], [-.86, 1.08]]) {
      const route = [ground(x, z, .28)];
      for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        route.push(ground(x + t * dx + rand(-.14, .14), z + t * dz + rand(-.18, .18),
          i === 7 ? -.23 : .23 * (1 - t) + rand(-.09, .09)));
      }
      limb(route, rand(.2, .36), .033, low ? 5 : 8);
      const p = route[3], sign = dz < 0 ? 1 : -1;
      limb([p, ground(p.x + .32, p.z + sign * .5, .09), ground(p.x + .72, p.z + sign * .61, .04),
        ground(p.x + .84, p.z + sign * 1.12, -.21)], .116, .02, 5);
    }
  }

  // Partly buried blocks of fractured slate. Follow the steep grade right
  // around the foot of each stone. Shade the contact edge and the broken
  // faces independently, leaving sun and lichen on the upper facets.
  function slab(x: number, z: number, r: number) {
    const start = wood.length / 3, phase = rand(-.58, .58);
    const tone = rand(.58, 1.24), moss = rng() < .33;
    for (let j = 0; j < 5; j++) {
      const a = phase + j * 1.257 + rand(-.23, .23);
      const dx = r * .77 * Math.cos(a), dz = r * 1.19 * Math.sin(a);
      const foot = ground(x + dx, z + dz, -.22);
      const top = ground(x + dx * .69, z + dz * .68, r * rand(.34, 1.04));
      wood.push(foot.x, foot.y, foot.z, top.x, top.y, top.z);
      const v = tone * rand(.61, 1.32) * (1 + .39 * Math.sin(a));
      bark.push(3, 3, 2, 29 * v, 26 * v, (moss ? 10 : 22) * v);
      const l = start + j * 2, n = start + (j + 1) % 5 * 2;
      faces.push(l, n, l + 1, l + 1, n, n + 1, l + 1, n + 1, start + 10);
    }
    wood.push(x, bankHeight(x, z) + r * 1.18, z);
    bark.push(45 * tone, 42 * tone, (moss ? 17 : 34) * tone);
  }

  for (const [cx, cz, radius] of [
    [-14.31, 52, .68], [-16.44, 56.5, .95], [-13.7, 59.8, .48], [-15.8, 63, .7],
    [-13.98, 67.2, .95], [-16.8, 70, .48], [-15.34, 73.8, 1.08], [-13.58, 76, .61],
    [-16.22, 78.7, .9], [-14.61, 81.6, .82], [-16.38, 84.5, .6], [-13.74, 87.8, 1.02],
    [-15.82, 91.7, .72],
  ]) {
    yield;
    slab(cx, cz, radius);
    for (let j = 0; j < (low ? 4 : 8); j++) {
      const x = Math.min(-12.96, cx + rand(-1.51, 1.23)), z = cz + rand(-1.76, 1.96);
      slab(x, z, radius * rand(.14, .57));
      const p = ground(x - .27, z + .11, -.05), sun = rand(.38, 1.42);
      for (let k = 0; k < (low ? 2 : 5); k++) {
        shoot(p, rand(1.65, 4.66), rand(-.23, 1.58), rand(.45, 1.24), sun);
      }
    }
  }
}
