import { seededRandom } from "@/lib/sect/travel";
import { jade, sprig, TAU, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";

// Transverse sections of the original upper lip, in the pour frame.
// Each column overlaps the surveyed stone along its back and lower
// edge. The middle shoulders retreat to leave the spring uncovered.
type Block = readonly [
  across: number, top: number, out: number, widthRadius: number, depthRadius: number,
  drop: number, lean: number, dip: number, growth: number,
];
const lip: readonly Block[] = [
  [-24.3,17.72,-4.82, 3.37,3.16,12.48,-1.06,-.28,.87],
  [-21.3,15.26,-5.02, 2.63,2.43,10.41,-.38,-.39,.28],
  [-18.4,14.15,-3.77, 2.19,2.42,8.63,.41,-.18,.71],
  [-16.2,13.19,-3.43, 1.49,1.92,7.14,-1.12,-.26,0],
  [-14.1,12.61,-5.33, 2.23,2.13,6.47,-.85,-.39,.68],
  [-12.6,11.38,-4.74, 1.29,1.57,6.61,-1.11,-.11,.34],
  [-10.7,11.93,-6.01, 1.68,2.32,7.47,.84,-.12,.63],
  [-9.41,10.64,-4.78, 1.24,1.82,6.73,.57,-.46,0],
  [-7.89,9.98,-5.21, 1.33,1.61,6.44,.85,.18,.67],
  [-6.47,12.07,-6.25, 2.43,2.14,5.76,-.95,.07,.38],
  [-4.73,11.18,-5.01, 1.36,2.21,6.49,-.44,-.43,0],
  [-3.21,10.48,-4.86, 1.16,1.94,7.24,.73,-.67,.52],
  [-1.51,9.43,-4.3, 1.19,1.74,5.73,-.33,-.22,.62],
  [-.16,10.36,-4.81, 1.46,1.82,6.27,-.83,.34,.28],
  [1.85,11.21,-5.07, 2.17,2.61,9.11,-.98,.16,.38],
  [3.57,9.52,-2.21, 1.64,2.49,7.38,.71,-.56,0],
  [4.52,8.53,-1.66, 1.57,2.57,7.13,.46,.17,.49],
  [6.18,10.82,-1.37, 1.71,2.16,7.03,.83,.58,.71],
  [8.15,18.64,-2.38, 2.21,2.98,13.64,.67,.27,.37],
  [10.17,18.39,-.15, 2.63,3.18,13.4,-.63,-.61,0],
  [11.89,15.38,1.41, 1.98,2.98,8.67,1.27,-.27,.46],
  [14.47,14.21,1.61, 2.61,2.96,8.68,-1.67,.28,.38],
];

// A broken bench at the half-height strike. The low right edge stays
// just beneath the water leaving the rock. Larger, drier fins on the
// left shelter small pockets of ferns. Coordinates in metres.
const bench: readonly Block[] = [
  [-7.27,-22.59,2.75, 1.52,1.27,4.32,.71,-.58,.73],
  [-6.23,-23.26,3.06, 1.36,1.27,3.71,-.33,-.23,.63],
  [-5.14,-23.76,3.11, 1.15,1.16,2.81,.39,-.34,.48],
  [-4.09,-24.14,3.41, .69,.68,2.26,.16,-.31,0],
  [-3.58,-24.43,3.16, .63,.67,1.79,.54,-.27,0],
  [-2.97,-24.59,2.68, .51,.66,1.24,.13,-.12,0],
  [-2.67,-24.41,2.09, .39,.79,1.19,.18,.07,0],
  [-5.84,-25.84,3.49, 1.34,.93,2.69,.33,-.17,.36],
  [-4.83,-26.71,3.36, .84,.71,1.95,.35,.19,.51],
  [-4.05,-27.13,3.12, .48,.67,1.27,.06,-.39,0],
];

// Soundings along the two pillars. Wind strips the exposed edges and
// leaves only a few tufts on shelves high above the damp section.
const teeth: readonly Block[] = [
  [-45.54,45.29,-4.88, 1.63,1.43,5.62,-.38,-.41,.48],
  [-40.65,45.02,-1.18, 2.17,1.37,3.97,.72,-.13,.53],
  [-32.95,46.02,-.02, 1.96,1.64,5.27,-.59,.26,0],
  [-25.23,45.43,-7.96, 1.61,2.29,4.34,.81,.34,.36],
  [-26.24,44.46,-14.75, 1.97,1.52,3.13,.58,-.33,0],
  [-43.05,37.3,-3.56, .96,1.13,3.26,-.31,.43,.71],
  [-38.17,31.04,.04, 1.43,1.31,1.96,.43,-.34,.22],
  [-30.96,32.45,-1.81, 1.13,.81,2.14,.83,.29,.43],
  [-25.84,37.22,-6.55, 1.16,1.17,2.98,.33,-.16,.49],
  [-25.94,26.33,-12.37, 1.34,1.78,2.43,.63,-.39,.73],
  [-27.8,21.53,-3.84, .86,.96,1.37,.18,.4,.36],
  [-34.92,24.36,-.73, 1.34,1.83,2.16,.74,-.41,.68],
  [6.36,34.63,-5.75, 1.39,2.01,5.46,-.64,.32,.42],
  [9.28,34.91,-.51, 2.15,1.46,3.9,-.36,.58,.72],
  [14.34,35.29,1.76, 1.61,1.26,4.73,.53,-.16,.34],
  [18.83,34.57,-.41, 1.38,1.36,4.38,.74,-.42,.51],
  [21.94,34.13,-5.34, 1.43,1.78,3.11,-.26,.29,.41],
  [6.93,25.97,-4.76, 1.21,.82,2.34,-.53,-.28,.78],
  [7.58,20.48,-1.22, .94,1.07,2.63,-.52,.51,.34],
  [10.41,28.38,-.27, 1.24,.92,1.73,.14,-.51,.46],
  [16.38,24.68,1.6, 1.49,1.23,1.97,.29,.11,.47],
  [19.74,19.58,-2.97, .91,1.12,1.52,.38,-.27,.44],
  [21.17,26.74,-4.7, 1.32,1.06,2.12,-.18,-.34,.68],
];

const mineral: readonly Tint[] = [
  [.196,.193,.186], [.243,.216,.202], [.17,.167,.164],
  [.167,.181,.184], [.154,.149,.157], [.211,.208,.188],
];

// Each ring records height, fractional radius, recession into the
// wall and exposure. The fracture at 54% opens under a small overhang.
const facets = [
  [0,.59,-.96,.24], [.21,.89,-.53,.45], [.49,.98,-.18,.76], [.54,.91,-.25,.32],
  [.58,.98,-.09,.54], [.81,1,.01,.86], [.95,.94,-.03,.94], [1,.67,-.23,.98],
];
const whole = [0,1,2,3,4,5,6,7], worn = [0,1,4,6,7], chip = [0,2,5,7];
const C = .75939988, S = .65062418;

/** Successive rings share the same vertical splits. A second system of
 * small, slanted wedges breaks off where the joints cross. The main
 * silhouette, strata and planting sites are the same on the low tier.
 * Use the same stone and foliage batches as the rest of the cliff. */
export function* cascadeBasalt(stone: GardenMesh, leaves: GardenMesh, low: boolean, pillars: boolean) {
  function block(b: Block, seed: number, small = false) {
    const [a,h,o,rx,rz,height,lean,dip,growth] = b;
    const random = seededRandom(seed);
    const tint = mineral[Math.floor(random()*mineral.length)];
    const n = small ? 6 : 9, levels = small ? chip : low ? worn : whole;
    const first = stone.count;
    const phase = random()*.61;
    let toe = 0, crest = -Infinity;
    const root = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < n; i++) {
      const angle = phase+TAU*(i+.31*(random()-.5))/n;
      const u = Math.cos(angle), v = Math.sin(angle);
      const size = (.85+.24*random()) / Math.pow(u**4+v**4,.25);
      const split = .043*(random()-.5);
      const gain = .72+.39*random();
      const shade = .21+.77*random();
      // Evaluate by column so all elevations share the same jagged
      // cross section. Small abrasion varies from ring to ring.
      for (let j=0; j<levels.length; ++j) {
        const row = levels[j];
        const [t,r,back,open] = facets[row];
        const wear = .039*Math.sin(3*angle+row*1.37);
        const dist = size*(r+wear);
        const x = a + rx*u*dist + (t-1)*lean;
        const z = o + rz*(v*dist+back);
        const y = h + height*(t-1+split+wear*.29) + dip*(x-a) - .16*(z-o);
        const nx = row===7 ? -dip : u/rx, ny = row===7 ? 1 : (row===4 ? -.46 : row===6 ? .39 : -.07)/rz;
        const nz = row===7 ? .16 : v/rz;
        const aperture = Math.max(.12,open*(.74+.22*v+.15*shade));
        stone.vertex(214.082+C*x-S*z,296.005+y,-1346.046+S*x+C*z,
          tint,gain*(.55+.63*aperture),C*nx-S*nz,ny,S*nx+C*nz,aperture,shade);
        // Seat the fern just inside a real vertex on the outer bevel.
        const reach = z-.33*Math.abs(x-a);
        if (growth && row===(small ? 5 : 6) && reach>crest) {
          crest = reach;
          root.x = 214.082+C*x-S*(z-.06);
          root.y = 296.005+y-.04;
          root.z = -1346.046+S*x+C*(z-.06);
        }
        const k = stone.count-1, stride = levels.length;
        if (j && i) stone.index.push(k-stride-1,k-stride,k-1,k-1,k-stride,k);
        if (j && i===n-1) stone.index.push(k-1,k,first+j-1,first+j-1,k,first+j);
      }
      if (i>=2) {
        const k = stone.count-1, stride = levels.length;
        stone.index.push(first,toe,k+1-stride, first+stride-1,k,k-stride);
      }
      toe = stone.count-levels.length;
    }
    if (!growth) return;
    const radius = Math.min(2.2*growth,.95*rx);
    tuft(leaves,root,radius,low?7:14,jade,random,true);
    for (let i=0; i<(low?4:11); i++) {
      const theta = 2.28+2.56*(random()-.5);
      sprig(leaves,root,theta,radius*(.39+.88*random()),-radius*(.21+1.4*random()),
        i%2 ? 7 : 5,i%3 ? willow : jade,.69+.62*random(),.44,random);
    }
  }
  if (pillars) for (const [id, b] of teeth.entries()) {
    block(b,8291+47*id,true);
    yield;
  }
  for (const [id,blocks] of [lip,bench].entries()) {
    for (let k=0; k<blocks.length; ++k) {
      const b = blocks[k];
      const seed = 3314+id*1721+k*47;
      block(b,seed);
      const random = seededRandom(seed+3);
      const [a,h,o,rx,rz,height,lean,dip] = b;
      const count = low ? 1 : (id ? 3 : 2);
      for (let i=0; i<count; ++i) {
        const t = i ? .39+.24*random() : .79+.18*random();
        const x = a+rx*(random()-.5)*1.53+(t-1)*lean;
        const y = h+height*(t-1)+dip*(x-a);
        const z = o+rz*(.52+.28*random());
        const r = rx*(.14+.27*random());
        block([x,y,z, r,.37*rz,height*(.17+.31*random()),r*.41,dip+.1,0],seed+8+i,true);
      }
      yield;
    }
  }
}
