import { Vector3 } from "three";
import geology from "@/lib/sect/causeway-rock-light.json";
import ascent from "@/lib/sect/causeway-headwall-light.json";
import { seededRandom } from "@/lib/sect/travel";
import { SCROLL_GROVE } from "./causeway-scroll";

const { shelf } = geology;

// Surveyed roots by the two moorings and the cleft west of the walk.
// The last two trees take the place of dense opaque broadleaf cores.
const mooring = {
  trees: [
    [57,96.1,96.1,-366,6.05,.46,-.91,1.08],
    [59,96.1,96.1,-374,5.59,.72,-.97,-.62],
    [61,94.5,94.5,-376,3.98,.38,-1.1,-.86],
    [65,84,84,-382,10.6,.65,-.61,1.37],
    [67,90.4,90.4,-380,7.53,.91,-1.44,.23],
    [75,93.4,93.4,-388,4.1,.36,-.32,-1.08],
    [81.6,92.38,92.38,-388.6,6.04,.42,1.09,-.76],
    [78.8,94.04,94.04,-385.9,7.68,.79,-.91,-.68],
  ],
  scrub: [
    [61,95.1,95.1,-368,1.67,.2], [57,98.6,98.6,-364,2.5,.65],
    [58.7,96.1,96.1,-367.5,1.96,.34], [60.6,95.3,95.3,-369.3,1.44,.22],
    [62.3,95.3,95.3,-369.7,1.07,.32], [63,94.6,94.6,-372,2.46,.35],
    [63,94.4,94.4,-373.9,1.56,.63], [65,94.3,94.3,-376,1.72,.81],
    [67,94.9,94.9,-376,1.59,.45], [69,95.1,95.1,-374,1.1,.38],
    [71,94.9,94.9,-375,.95,.48], [71,94.7,94.7,-374,1.02,.64],
    [69,94.9,94.9,-376,.97,.27], [67,94.9,94.9,-372,1.19,.61],
    [77,93.7,93.7,-388.9,1.2,.25], [79,93.8,93.8,-386,1.65,.43],
    [65,94.6,94.6,-370,1.46,.11], [65,94.6,94.6,-368,.98,.28],
    [67,94.6,94.6,-370,1.1,.47], [69,94.6,94.6,-370,.84,.76],
  ],
};

const landing = {
  trees: [
    [73.39,161.71,161.67,-749.5,5.12,.71,-1.9,.07],
    [67.48,145.46,145.44,-745.59,4.83,.72,-1.7,.34],
    [77.85,152.74,152.74,-732.02,6.32,.36,-1.56,1.39],
    [73.63,130.48,130.55,-726.73,5.17,.42,-.94,.57],
  ],
  scrub: [
    [77.98,163.67,163.72,-748.25,.95,.66], [84.85,163.51,163.59,-733.79,1.41,.45],
    [75.04,162.9,162.9,-753.04,1.51,.84], [75.35,163.41,163.47,-750.5,1.78,.71],
    [72.93,160.75,160.79,-753.31,1.56,.84], [65.91,138.29,138.23,-744.79,1.96,.74],
    [71.7,160.06,159.99,-750.88,2.49,.77], [82.14,162.3,162.25,-733.3,1.97,.53],
    [81.26,152.95,152.93,-730.17,2.11,.59], [76.2,163.56,163.52,-746.89,1.18,.66],
    [77.94,156.67,156.59,-734.76,1.53,.36], [67.26,145.17,145.16,-750.87,2.57,.58],
    [70.89,147.82,147.83,-743.74,1.56,.29], [80.68,161.82,161.91,-736.16,1.63,.49],
    [75.26,141.3,141.25,-729.35,1.96,.44], [74.74,146.2,146.26,-731.33,1.81,.42],
    [70.56,150.08,150.06,-745.36,1.97,.54], [79.99,155.53,155.49,-732.66,1.62,.35],
  ],
};

const garden = {
  trees: [
    ...SCROLL_GROVE.map(([,,,,x,y,z,h,sun,u,v])=>[x,y,y,z,h,sun,u,v]),
    [-109.3,204.6,204.6,-1084.1,6.95,.64,-1.91,.78],
    [-106,204.6,204.6,-1082.5,5.31,.47,-1.64,1.32],
    [-98.6,205,205,-1085.4,5.83,.61,1.27,.82],
    [-94.8,204.51,204.51,-1083.9,4.7,.59,1.61,-.93],
    [-84.5,204.6,204.6,-1062.8,4.2,.87,-1.16,.84],
    [-79.2,205.08,205.08,-1061.7,5.96,.95,1.63,1.41],
    [-92.2,201.12,201.12,-1087.8,6.02,.48,-1.27,-1.72],
  ],
  // Root measurements on the upper stone surfaces in causeway-garden.
  scrub: [
    [-106.7,205.08,-1079.1,1.38,.47],[-104.4,205.52,-1078.6,1.36,.51],
    [-102.6,204.91,-1076.7,.72,.39],[-100.5,205.09,-1077.9,.98,.61],
    [-98.6,205.35,-1079.7,1.43,.58],[-96.5,205.47,-1082.2,1.1,.67],
    [-101.2,204.6,-1082.2,1.91,.53],[-109.7,205.06,-1079.3,.92,.42],
    [-108.8,205.62,-1079.1,.81,.48],[-107.3,204.6,-1083.1,1.32,.53],
    [-99.5,204.13,-1086.3,1.8,.49],[-95.1,205.52,-1086.6,1.27,.51],
    [-100.2,205.29,-1089.3,1.61,.54],[-106.7,204.6,-1087.7,2.16,.45],
    [-112,204.6,-1083.3,1.65,.31],[-84.1,205.5,-1059.6,1.21,.79],
    [-83.7,205.2,-1058.9,1.06,.85],[-85.7,204.6,-1058.2,1.13,.84],
    [-87.9,204.6,-1057.8,.79,.78],[-89.2,205.19,-1058.7,.68,.83],
    [-88.1,204.6,-1061.1,.92,.86],[-86.7,205.06,-1061,.99,.72],
    [-84,205.31,-1064.7,.74,.77],[-83.2,204.6,-1063.8,.91,.88],
    [-82.2,205.82,-1063.7,1.37,.87],[-80.9,205.24,-1061.1,1.55,.68],
    [-80.5,205.35,-1063.4,1.74,.83],[-81.2,205.54,-1059.3,1.25,.84],
    [-82.9,205.41,-1058.4,1.14,.76],[-85.5,204.6,-1056.3,.96,.87],
    [-91.4,199.43,-1088.3,1.63,.59],[-94,205.21,-1087.1,.85,.65],
  ].map(([x,y,z,w,sun])=>[x,y,y,z,w,sun]),
};

function population(id: string) {
  if (id === "scroll") return garden;
  if (id === "mirror") return ascent.ridge;
  return id === "forge" ? mooring : id === "library" ? landing : id === "gate" ? shelf : undefined;
}

/** Add sprays to the existing wind and bark batches. The measured roots are
 * separate for each tier so a smaller shelf still carries all its vegetation. */
export function causewayBudget(id: string, low: boolean) {
  const group = population(id);
  return group ? group.trees.length * (low ? 4 * 2 * 6 : 7 * 2 * 12)
    + group.scrub.length * (low ? 3 * 4 : 5 * 8) : 0;
}

export function* causewayPlants(
  low: boolean,
  limb: (path: Vector3[], radius: number, end: number, sides: number) => void,
  shoot: (p: Vector3, angle: number, rise: number, size: number, sun: number) => void,
  id = "gate",
) {
  const group = population(id);
  if (!group) return;
  const steep = id === "mirror" || id === "library";
  for (const [x, h, coarse, z, sourceHeight, sun, dx, dz] of group.trees) {
    yield;
    const height = steep ? sourceHeight * 1.13 : sourceHeight;
    const random = seededRandom(Math.round(x * 19451 + z * 51761));
    const rand = (a: number, b: number) => a + (b - a) * random();
    const y = low ? coarse : h;
    const stem: Vector3[] = [];
    const phase = rand(-3,3);
    const point = (t: number, u: number, v: number) =>
      new Vector3(x + t * dx + u, y + height * t, z + t * dz + v);
    stem.push(point(-.084,0,0), point(.08,0,0), point(.26,-.17,.13), point(.39,-.16,.33),
      point(.52,-.37,.17), point(.66,-.26,-.03), point(.77,.09,-.14), point(.86,.12,.08), point(.97,0,0));
    limb(stem, height * .044, .039, low ? 6 : 9);
    for (let j = 0; j < 7; j++) {
      // The longer, lower branches drop before rising towards the light.
      const angle = phase + j * 2.4 + rand(-.56,.39), c = Math.cos(angle), s = Math.sin(angle);
      const base = stem[2 + j];
      const reach = height * rand(.32,.56) * (1 - j * .097);
      const bend = rand(-.43,.47);
      const along = (t: number, lift: number, side: number) =>
        new Vector3(base.x + c * reach * t - s * side, base.y + lift, base.z + s * reach * t + c * side);
      const elbow = along(.39, rand(-.37,.11), bend);
      const fork = along(.71, rand(-.11,.19), -.03);
      const end = along(1, rand(.12,.48), -.31 - bend);
      const spur = along(.86, rand(.15,.46), .45 + bend);
      if (low && j % 2) continue;
      limb([base, elbow, fork, end], .077, .018, low ? 3 : 5);
      limb([fork, spur], .041, .014, 3);
      const tips = seededRandom(Math.round(x * 7196 + z * 376 + j * 79));
      for (const origin of [end, spur]) {
        for (let k = 0; k < (low ? 6 : 12); k++) {
          const a = angle + tips() * 4.8 - 2.4;
          const size = height * (.095 + .156 * tips()) * (steep ? 1.21 : 1);
          const light = (steep ? .473 + .55 * sun : .31 + .46 * sun);
          shoot(origin, a, -.21 + tips() * 1.53, size, light * (.76 + .42 * tips()));
        }
      }
    }
  }

  for (const [x, h, coarse, z, sourceWidth, sun] of group.scrub) {
    yield;
    const scale = sourceWidth * (steep ? 1.32 : 1);
    const random = seededRandom(Math.round(x * 747 + z * 71359));
    const rand = (a: number, b: number) => a + (b - a) * random();
    const y = low ? coarse : h;
    const origin = new Vector3(x, y - .24, z);
    const phase = rand(-3,3);
    const shelter = (steep ? .53 + .55 * sun : .31 + .39 * sun) * rand(.63,1.07);
    for (let j = 0; j < (low ? 3 : 5); j++) {
      // One or two leaders spill over deep joints, with the same number
      // of shoots along the runner as on each upright cluster.
      if (steep && j < 2 && sourceWidth > 1.16) {
        const heading = (id === "library" ? 2.67 : 1.57) + (j ? .32 : -.24) + rand(-.29,.31);
        const c = Math.cos(heading), s = Math.sin(heading), length = scale*rand(1.13,2.17);
        const lip = new Vector3(x+c*scale*.62, y+.24, z+s*scale*.62);
        const elbow = new Vector3(x+c*scale*.85, y-.33*length, z+s*scale*.85);
        const tip = new Vector3(x+c*scale*.97, y-length, z+s*scale*.97);
        limb([origin,lip,elbow,tip],.042,.008,3);
        const count = low ? 4 : 8;
        for (let k = 0; k < count; k++) {
          const t = k/(count-1);
          const p = t < .33 ? lip.clone().lerp(elbow,t/.33) : elbow.clone().lerp(tip,(t-.33)/.67);
          const az = heading+(k%2 ? -1 : 1)*rand(.42,1.17);
          shoot(p,az,rand(-1.41,-.19),scale*(1-t*.53)*rand(.44,.83),shelter*rand(.68,1.22));
        }
        continue;
      }
      const a = phase + j * 2.4 + rand(-.24,.19);
      const span = scale * rand(.34,.7);
      const tip = new Vector3(x + Math.cos(a) * span, y + scale * rand(.16,.54), z + Math.sin(a) * span);
      const knot = origin.clone().lerp(tip, rand(.31,.64));
      knot.y += rand(.07,.26);
      limb([origin, knot, tip], scale * .033, .011, 3);
      for (let k = 0; k < (low ? 4 : 8); k++) {
        // Some tips escape over the lip, especially on the outer edge.
        const rise = k === 0 && z > -83 ? rand(-1.41,-.31) : rand(-.22,1.84);
        shoot(tip, a + rand(-1.69,1.73), rise, scale * rand(.39,.89), shelter * rand(.74,1.19));
      }
    }
  }
}
