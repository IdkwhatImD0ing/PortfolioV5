import { seededRandom } from "@/lib/sect/travel";
import { bay, cut, grey, parapet, polar, RAD, slab, slate } from "./arena-stonework";
import { railRadius } from "./arena-bank";
import { crown, ginkgo, jade, tuft, willow } from "./garden-leaves";
import type { GardenMesh } from "./garden-mesh";
import { limestone } from "./garden-stone";

/** The departure runs 208° in the world frame. Its original 5 by 6 m
 * landing finishes in a narrower 3 by 2 m tongue, open to the flying
 * steps. Keep the seam low where it meets the foot of the stair. */
export function* departure(m: GardenMesh, low: boolean) {
  const {piece,point} = bay(m,208);
  const rand = seededRandom(316);
  for (const [a,b,half,rows,cols] of [[35.57,36,1.5,1,2],[36,42,2.5,7,3],[42,44,1.5,3,2]]) {
    for (let i=0; i<rows; ++i) {
      const d = a+(b-a)*i/rows, e = a+(b-a)*(i+1)/rows;
      const split = (i%2)*.5;
      for (let j=0; j<cols+split; ++j) {
        const left = half*(2*Math.max(0,j-split)/cols-1);
        const right = half*(2*Math.min(cols,j+1-split)/cols-1);
        const edge = j===0 || j+1>=cols+split;
        slab(m,[point(d,left),point(e,left),point(e,right),point(d,right)],118.739,
          rand()<.29 ? cut : grey,(.67+.31*rand())*(edge ? .84 : 1),.026);
      }
    }
    yield;
  }
  for (const sign of [-1,1]) {
    const t = sign*2.328;
    for (let k=0; k<3; ++k) {
      const d = 36.19+1.87*k;
      parapet(m,point(d,t),point(d+1.87,t),118.735,0,k===2,low,.87);
    }
    for (const [r,len,w] of [[39,6,2.5],[43,2,1.5]]) {
      const count = len/2;
      for (let i=0; i<count; ++i) {
        const d = r-len/2+1+2*i;
        piece(d,sign*(w-.086),118.309,1.98,.232,.551,grey,.68,0,.5);
        piece(d,sign*(w-.089),118.637,2,.253,.171,cut,.84,0,.2);
      }
    }
    yield;
  }
}

// Reach along the chains, transverse offset, bedding height, half-span
// and crown. The two abutments have quite different cross sections. The
// small shelf ends at 47 m. Its opposite spur rises to 122 m at 54 m.
export const BRIDGE_LEDGES = [
  [45.74,3.31,117.21,.68,1.19],[46.64,4.12,116.74,1.07,1.59],
  [46.31,5.12,117.41,.86,1.07],[45.89,5.93,117.61,.62,1.21],
  [46.61,-3.41,118.75,.84,1.09],[48.09,-4.58,119.33,1.03,1.37],
  [49.66,-3.37,119.17,.87,1.29],[50.66,-5.68,119.49,1.39,1.86],
  [51.76,-3.23,119.37,.83,1.11],[53.61,-5.17,120.93,1.08,1.48],
  [54.07,-7.2,121.03,1.31,1.96],[52.24,-6.84,120.73,.89,1.25],
];

/** Three seams of the cliff turn nearly vertical at the narrow
 * abutment. Bed each rib inside the surveyed face at both ends.
 * At the wider shoulder a second, undercut lip catches the skylight. */
export function* abutment(m: GardenMesh, low: boolean) {
  const {vertex} = bay(m,45);
  const rand = seededRandom(137);
  const n = low ? 8 : 14;
  for (const [t,width,depth,foot,brow,lip] of [
    [3.57,1.23,1.49,36.92,46.18,4.7],
    [5.61,1.71,2.05,36.36,45.01,5.84],
    [7.51,1.69,2.23,38.27,44.78,5.36],
  ]) {
    const shape = Array.from({length:n},(_,i)=>{
      const a = (i+.36*rand())*Math.PI*2/n, c = Math.cos(a), s = Math.sin(a);
      const w = (.83+.21*rand())/Math.pow(c**6+s**6,1/6);
      return {c,s,u:c*w,v:s*w,shade:.79+.36*rand()};
    });
    // Height, batter following the cliff, projection, open sky and
    // normal inclination. Narrow points at the ends lie under stone.
    const section = [
      [0,0,.04,.23,-.75],[.74,.27,.61,.37,-.53],
      [lip-2.18,.91,.94,.66,-.37],[lip-.62,.65,.87,.57,-.16],
      [lip,.12,.62,.41,.46],[lip+.24,.33,.72,.42,-.76],
      [lip+.51,.92,.99,.67,-.53],[8.43,.72,1,.81,-.12],
      [9.68,.24,.78,.88,.42],[10.47,0,.05,.74,.89],
    ];
    for (const [j,[h,batter,r,gain,ny]] of section.entries()) {
      const d = foot+(brow-foot)*h/10.47+batter, k = m.count;
      for (const {u,v,c,s,shade} of shape) {
        const radius = r*(.93+.14*rand());
        const y = 107.03+h+radius*(.46*v-.13*u+.119*rand());
        vertex(d+u*depth*radius,t+v*width*radius,y,slate,gain*shade,c,s,ny,.91);
      }
      if (j) m.join(k-n,k,n);
    }
    yield;
  }
}

/** The entrance platform ended in a flat white cut directly over the
 * cliff. Carry it down to rock on both sides of the chain anchor.
 * No new work projects into the 3.80 m opening between the hangers. */
export function* bridgeFoot(m: GardenMesh, leaves: GardenMesh, low: boolean) {
  const {piece,point} = bay(m,45);
  const rand = seededRandom(1417), tips = seededRandom(815);
  yield* abutment(m,low);
  for (const s of [-1,1]) {
    for (let row=0; row<4; ++row) {
      const count = row%2 ? 4 : 3;
      const span = 3.93/count;
      for (let j=0; j<count; ++j) {
        piece(44.79-.1*row,s*(2.077+(j+.5)*span),117.271+.369*row,
          1.37+.04*rand(),span-.016,.359,row ? grey : slate,.61+.18*rand(),0,.43);
      }
    }
    piece(44.91,s*4.029,118.594,.359,3.92,.154,cut,.75,0,.18);
    yield;
  }
  for (const [d,t,y,w,h] of BRIDGE_LEDGES) {
    const p = point(d,t);
    limestone(m,{...p,long:w,short:w*.78,top:h,yaw:1.62+.66*rand()},y,low || w<.81,rand,.78);
    const bush = point(d-.19,t+.24*Math.sign(t));
    // A small tuft per crevice keeps the whole light-tier understorey
    // below the 65,535-vertex boundary for 16-bit indices.
    if (!low) crown(leaves,{...bush,y:y+h*.57},w*1.15,w*.93,Math.abs(t)>5 ? willow : jade,false,tips,undefined,d<52);
    tuft(leaves,{...bush,y:y+h*.64},w*(low ? 1.18 : .74),low ? 7 : 9,low ? jade : ginkgo,tips);
    yield;
  }
}

/** Break up the revealed crease behind the former buried guardrail.
 * Let patches of the newly exposed ochre show through and keep the
 * greenery behind the uprights. */
export function* rearBank(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(442), tips = seededRandom(219);
  for (const [from,to] of [[174,203],[224,241]]) {
    for (let a=from; a<to; a+=2.7+2.42*form()) {
      const r = railRadius(a);
      const size = .77+.68*form();
      const p = polar(a,r+2.1+.56*form());
      const y = a<191 ? 118.32 : 117.81;
      limestone(stone,{...p,long:size,short:.74*size,top:size*1.27,yaw:a*RAD+1.41},
        y,low || size<1.15,form,.79);
      const root = polar(a+1.18,r+2.01);
      const tint = form()<.53 ? jade : willow;
      if (!low) crown(leaves,{...root,y:y+.64*size},size*1.31,size*.91,tint,false,tips,undefined,true);
      tuft(leaves,{...root,y:y+.44*size},size*(low ? 1.19 : .9),low ? 7 : 11,jade,tips,true);
      yield;
    }
  }
  // The visible lips beyond the wall and the last rear railing.
  for (const [a,r,y,w,h] of [
    [356.4,50.63,118.67,1.28,1.97],[357.74,52.81,119.11,1.38,2.04],
    [359.23,53.16,118.98,.84,1.43],[1.21,50.18,118.38,1.39,2.31],
    [3.92,47.72,118.13,1.27,1.96],[4.71,50.07,119.24,1.56,2.42],
    [196.17,49.75,118.61,1.42,2.16],[198.43,48.21,118.7,1.19,1.76],
    [200.28,47.11,118.51,.76,1.21],[201.54,47.88,118.5,1.12,1.93],
    [203.43,46.62,118.16,.72,1.28],[224.16,50.18,118.37,.93,1.17],
    [226.68,49.33,118.61,1.51,1.81],
  ]) {
    const p = polar(a,r);
    limestone(stone,{...p,long:w,short:w*.72,yaw:1.08+.61*form(),top:h},y,low || w<.93,form,.81);
    const bush = polar(a+.28*w,r-.36*w);
    if (low) tuft(leaves,{...bush,y:y+h*.63},w*1.16,9,jade,tips);
    else crown(leaves,{...bush,y:y+h*.57},w*1.1,w*.98,a<180 ? willow : jade,false,tips,undefined,a>200);
    yield;
  }
}
