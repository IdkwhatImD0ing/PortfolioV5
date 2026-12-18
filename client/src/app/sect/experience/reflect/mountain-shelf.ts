import { seededRandom } from "@/lib/sect/travel";
import { FOOTGATE_POSE } from "../footgate-poses";
import { azalea, crown, jade, sprig, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";

const [ox, oy, oz, yaw] = FOOTGATE_POSE.abode;
const c = Math.cos(yaw), s = Math.sin(yaw);
const point = (x: number, h: number, z: number) => ({
  x: ox+x*c+z*s, y: oy+h, z: oz-x*s+z*c,
});
const heather: Tint = [.136,.171,.064];
const laurel: Tint = [.087,.151,.106];

// Across the departure gate, approach, half length, half depth and
// exposed height. The narrow tips on the exported outcrop protrude by
// about a metre. Seat the new beds around those, clear of the landing.
const shelves = [
  [-20.6,-1.6,3.91,2.86,1.43], [-17.9,-1.67,3.1,2.78,1.29],
  [-14.3,-2.67,3.04,2.89,1.18], [-12.3,-4.38,2.08,2.32,1.49],
  [-10.3,-3.99,2.84,3.15,1.94], [-8.2,-5.81,1.88,1.96,1.39],
  [-7.59,-2.18,1.62,2.86,.98], [-8.48,.04,1.81,1.74,1.14],
  [-12.02,.68,3.18,1.53,.69], [-15.86,1.08,2.86,2.07,1.16],
  [7.63,-.86,1.41,2.72,.931], [9.39,-2.55,1.88,2.85,1.13],
  [11.86,-1.15,2.31,2.34,1.69], [12.42,-4.51,2.26,2.94,1.43],
  [14.84,-4.46,2.34,3.16,1.28], [16.69,-1.48,2.66,2.58,1.67],
  [13.92,.727,2.29,1.78,.882], [9.18,.78,1.77,1.38,1.12],
];

/** Broken limestone along the drop-off. The two pines cant out over
 * the valley. Fine fronds and creepers turn over the lip with them. */
export function* departureShelf(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const random = seededRandom(883), growth = seededRandom(176);
  for (const [k,[x,z,long,short,top]] of shelves.entries()) {
    const p = point(x,-1.26,z);
    const turn = -yaw+random()*.59-.295;
    limestone(stone,{ x:p.x, z:p.z, long, short, top:top+1.26, yaw:turn },p.y,low,random,.92);
    const count = low ? 3 : 5;
    for (let j=0; j<count; ++j) {
      const a = j*2.39+k;
      const size = (.64+growth()*.86)*Math.min(1.24,long*.54);
      const u = x+Math.cos(a)*long*.53, v = z+Math.sin(a)*short*.51;
      if (Math.abs(u)<7.06) continue;
      const seat = point(u,top*(.49+.29*growth())-.31,v);
      const color = [heather,laurel,jade,willow][(k+j)%4];
      crown(leaves,seat,size,size*(.69+.51*growth()),color,low,growth,
        !j && (k===8 || k===14) ? azalea : undefined,j%2===1);
      if (!j || j===3) tuft(leaves,seat,size*1.65,low ? 6 : 11,willow,growth,true);
      for (let i=0; i<5; ++i) {
        const angle = a-yaw+.12*i;
        sprig(leaves,seat,angle,size*(.62+.38*growth()),-size*(.62+.91*growth()),14,color,.91,.43,growth);
      }
    }
    yield;
  }

  // A loose scree apron softens the join to the lawn.
  for (let k=0; k<69; ++k) {
    const x = (k%2 ? 1 : -1)*(6.78+10.79*random());
    const z = 1.71+2.51*random();
    const p = point(x,-.13,z);
    const r = .26+.63*random();
    limestone(stone,{x:p.x,z:p.z,long:r,short:r*.72,top:r*.82,yaw:-yaw+random()-.5},p.y,low,random,.88);
    if (k%2) tuft(leaves,point(x,.11,z+.29),r*1.11,low ? 6 : 13,jade,growth,true);
    if (!(k%6)) crown(leaves,point(x,.04,z+.29),r,r,heather,low,growth);
    if (!(k%7)) yield;
  }
  for (const [x,z,h,lean,tip,seed] of [[-14.79,-1.15,8.12,2.79,-2.39,968],[14.84,-2.87,6.39,2.23,.26,32]]) {
    const p = point(x,.84,z);
    yield* trainedPine(stone,leaves,low,p.x,p.y,p.z,h,lean,tip-yaw,seed);
  }
}
