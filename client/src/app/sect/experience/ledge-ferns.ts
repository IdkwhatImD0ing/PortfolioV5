import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";

// Vertical hits on the upper blocks and oblique hits on exposed
// crevices of the cliff. Normals on the front faces let trailing stems
// clear the masonry before bending down under their own weight.
const GATE = [
  [-36,42.08,45.67], [-28.9,39.87,51.59], [-25.1,40.5,51.53],
  [-20.3,40.22,52.2], [-16.2,39.95,47.91], [-13.7,39.51,45.56],
  [-13.35,36.49,49.24], [13.98,39.74,46.84], [13.07,36.02,49.92],
  [16.3,40.22,48.45], [17.5,39.63,49.97], [22.1,40.75,48.57],
  [23.7,40.09,49.53], [29.1,41.33,47.74], [40.2,41.24,42.8],
  [-19,36.2,53.59,-.12,.57,.81], [-14,34,52.07,-.38,.47,.79],
  [13,34,52.71,-.31,.7,.64], [17,34.8,52.28,-.6,.61,.51],
  [19,35.3,52.83,.7,.68,.2], [21,34.8,50.31,-.56,.57,.6],
  [24,34.9,53.34,.14,.61,.78], [30,35.5,51.39,-.11,.68,.73],
  [32,36.4,50.84,-.65,.41,.64], [34,36.4,49.48,.6,.7,.39],
];
const MIRROR = [
  [-114.9,71.38,-117.38], [-102,72.7,-120.55], [-97.1,73.25,-120.45],
  [-92.7,73.03,-120.18], [-86.7,72.61,-124.28], [-81.8,72.12,-126.56],
  [-79.8,71.05,-133.67], [-66.8,70.65,-138.24], [-62.7,70.79,-139.25],
  [-57.1,72.91,-136.15], [-51.3,73.94,-136.48], [-45,71.27,-135.92],
  [-96,70.9,-116.93,.03,.45,.89], [-88,69.5,-122.24,-.45,.49,.75],
  [-84,67.9,-122.4,-.1,.86,.5], [-82,64.9,-122.1,.34,.59,.73],
  [-64,69.2,-137.27,-.24,.74,.63], [-59,70.8,-133.87,-.49,.63,.6],
  [-56,69.8,-132.94,-.16,.77,.62], [-52,65.5,-130.58,-.04,.72,.69],
  [-46,70.5,-135,-.14,.74,.66],
];

export function fernBudget(id: string, low: boolean) {
  const count = id === "gate" ? GATE.length : id === "mirror" ? MIRROR.length : 0;
  return count * (low ? 18 : 61);
}

export function* ledgeFerns(
  id: string, low: boolean,
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, a: number, rise: number, size: number, sun: number) => void,
) {
  const random = seededRandom(38296);
  const rand = (a: number, b: number) => a + (b - a) * random();
  for (const [x, y, z, nx = 0, ny = 1, nz = 0] of id === "gate" ? GATE : MIRROR) {
    yield;
    const wall = nz !== 0, scale = rand(.56, 1.23) * (wall ? .83 : 1.11);
    const origin = new Vector3(x, y, z), normal = new Vector3(nx, ny, nz);
    const foot = origin.clone().addScaledVector(normal, -.27);
    const sun = rand(.57, 1.12) * (wall ? .85 : 1);
    const p = new Vector3();
    for (let j = 0; j < (low ? 3 : 7); j++) {
      const heading = j * 2.4 + rand(-.44, .44);
      const span = scale * rand(.18, .78);
      p.copy(origin).addScaledVector(normal, .06);
      p.x += Math.cos(heading) * span;
      p.z += Math.sin(heading) * span * (wall ? .32 : 1);
      if (j < 3) limb([foot, p], .047, .012, 3);
      for (let s = 0; s < (low ? 5 : 7); s++) {
        const a = heading + rand(-1.39, 1.39);
        shoot(p, a, rand(-.42, 2.49), scale * rand(.33, .82), sun);
      }
    }
    if (!wall) continue;
    const hook = origin.clone().addScaledVector(normal, scale * .37);
    const end = hook.clone().add(new Vector3(rand(-.69, .69), -scale * rand(.76, 2.13), .31));
    limb([foot, hook, end], .04, .009, 3);
    const n = low ? 3 : 12;
    for (let j = 0; j < n; j++) {
      p.copy(hook).lerp(end, j / n);
      shoot(p, Math.PI * (j % 2) + rand(-.45, .37), rand(-2.69, -.38), scale * rand(.34, .69), sun * .73);
    }
  }
}
