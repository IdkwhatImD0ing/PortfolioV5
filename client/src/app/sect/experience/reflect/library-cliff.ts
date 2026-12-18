import { seededRandom } from "@/lib/sect/travel";
import { azalea, crown, ginkgo, jade, sprig, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { arrival, gallery, postLine, type Walk } from "./library-frame";

const dark: Tint = [.137,.118,.096], clay: Tint = [.248,.216,.186], light: Tint = [.406,.37,.324];

/** A canted retaining wall under the outer two bays of each balustrade.
 * The inner bays sit directly on the six metre landing. */
function sill(m: GardenMesh, site: Walk, sign: number, u: number, v: number, gain: number) {
  const { c,s,point } = site;
  const start = m.count;
  function face(x: number, chip: number) {
    const offset = postLine(site,sign,x)-6.30;
    function vertex(z: number, y: number, tint: Tint, brightness: number, up: number, stain: number) {
      const p = point(sign*x,z-chip+offset,y);
      m.vertex(p.x,y,p.z,tint,brightness*gain,-s,up,c,stain);
    }
    vertex(5.94,162.36,dark,.39,-.9,.92);
    vertex(6.69,162.36,dark,.42,-.7,.89);
    vertex(6.61,163.79,clay,.72,.1,.85);
    vertex(6.55,163.89,dark,.69,.5,.84);
    vertex(6.55,164.35,clay,.76,.08,.72);
    vertex(6.49,164.41,dark,.38,.04,.65);
    vertex(6.57,164.46,clay,.71,-.67,.63);
    vertex(6.57,164.61,light,.96,.15,.64);
    vertex(6.52,164.667-chip,light,1.07,3.6,.33);
    vertex(6.083,164.667-chip,light,.81,5.,.31);
    vertex(6.035,164.61,clay,.77,.2,.67);
  }
  face(u+.004,.017);
  const n = m.count-start;
  face(u+.026,0);
  face(v-.026,0);
  face(v-.004,.017);
  for (let j=0; j<3; ++j) m.join(start+j*n,start+(j+1)*n,n);
  for (const i of [start,start+3*n]) for (let j=1; j<n-1; ++j) m.index.push(i,i+j,i+j+1);
}

/** The lawn ends on two exposed, tilted strata. Nest the larger shoulders
 * in the old rock, little blocks in the joints and train little ferns over
 * the outer face. Everything shares the existing two garden batches. */
function* ledges(stone: GardenMesh, leaves: GardenMesh, low: boolean, site: Walk) {
  const { point:rim,angle } = site;
  const lower = site===arrival;
  const form = seededRandom(6291), leaf = seededRandom(1505);
  for (const hand of [-1,1]) {
    const cuts = lower ? [6.034,6.862,7.977,9.11,10.07,11.01,11.83]
      : [5.638,6.74,7.66,8.54,9.4,10.26,11.61];
    for (let i=1; i<cuts.length; ++i) sill(stone,site,hand,cuts[i-1],cuts[i],.83+.21*form());
    yield;
    const shelves = lower ? hand<0
      ? [[4.87,8.12,163.14,1.44,.91,1.18], [6.74,8.47,162.56,1.51,1.38,1.91],
         [8.79,7.73,162.03,1.93,1.4,2.43], [10.45,7.84,161.16,1.57,1.51,2.79],
         [13.03,6.41,162.29,1.15,1.89,2.71], [14.37,7.52,162.79,1.73,2.32,2.52],
         [16.11,8.79,163.57,1.81,2.77,2.46], [18.13,9.23,164.54,2.74,3.27,2.62],
         [20.97,7.71,164.68,2.47,2.51,2.01]]
      : [[4.92,8.15,163.38,1.53,1.04,1.04], [6.98,8.39,162.91,1.44,1.17,1.71],
         [8.17,9.64,161.84,1.27,1.86,2.27], [9.14,7.69,163.12,1.47,1.29,1.31],
         [10.81,10.44,163.31,2.32,2.51,1.73], [13.26,7.88,163.81,1.29,1.78,1.58],
         [13.13,10.75,163.78,2.43,2.32,2.17], [15.3,8.36,163.74,1.91,2.49,2.81],
         [18.08,7.11,164.29,2.03,3.11,2.41], [20.88,7.61,164.31,2.22,2.17,2.39]]
      : hand<0
      ? [[6.87,1.64,162.85,.83,.87,1.51], [8.29,1.99,162.69,1.27,1.06,1.78],
         [9.76,2.36,163.48,1.37,1.54,1.66], [11.45,3.62,163.87,1.95,2.44,2.55],
         [13.81,1.41,163.98,1.76,2.18,2.19], [14.63,5.14,164.58,2.36,2.47,2.78],
         [16.19,-.64,164.61,2.09,2.19,1.73], [18.28,1.89,164.93,2.36,3.37,2.32],
         [19.77,4.54,165.57,2.83,2.48,2.45], [21.77,-.82,165.41,2.36,2.84,2.61]]
      : [[6.81,3.14,162.75,.84,1.73,1.72], [8.29,3.23,163.31,1.43,1.52,1.47],
         [9.46,4.69,163.69,1.12,1.88,1.65], [10.43,2.44,163.88,1.38,1.12,1.11],
         [11.83,4.87,163.78,2.03,2.66,2.19], [13.59,1.29,163.91,1.47,2.01,1.93],
         [14.69,5.29,164.71,2.38,2.57,2.32], [16.53,1.52,163.72,2.87,2.67,1.93],
         [17.74,5.47,164.6,2.42,2.86,2.3], [20.36,1.49,163.85,2.63,2.33,2.36],
         [22.16,4.37,164.92,2.19,2.26,2.82]];
    for (const [x,z,y,long,short,top] of shelves) {
      const root = rim(hand*x,z,y);
      const yaw = angle+hand*(.18*form()-.13);
      limestone(stone,{ ...root,top,long,short,yaw },y,low,form,.86);
      const crest = y+.83*top;
      const size = x<8 ? .47 : .89+.53*form();
      crown(leaves,{ ...root,y:crest },size,size*(.82+.74*form()),jade,low,leaf,undefined,x>12);
      for (let k=0; k<4; ++k) {
        const shift = .52*long*Math.cos(k*1.74);
        const drop = short*(.54+.33*Math.sin(k*1.74));
        const p = rim(hand*(x+shift),z+drop,crest-.42*top);
        const l = size*(.56+.34*form());
        limestone(stone,{...p,long:l,short:l*.55,yaw,top:l*.79},p.y,true,form,.91);
        p.y += l*.54;
        tuft(leaves,p,l*1.13,low ? 6 : 11,k%2 ? willow : ginkgo,leaf,k!==2);
        if (k===1 || k===3) {
          for (let i=0; i<(low ? 5 : 13); ++i) {
            const rise = (.21+leaf())*l;
            sprig(leaves,p,angle+1.58+(leaf()-.5)*1.92,(.36+leaf())*l,-rise,
              4+(i%3),jade,.69+.42*leaf(),.51,leaf);
          }
        }
      }
      yield;
    }
    // The brighter strip where stone meets the cropped soil continues
    // behind each stanchion. Lower the planting towards the two stairs.
    for (let i=0; i<(low ? 26 : 51); ++i) {
      const x = lower ? 4.27+form()*14.59 : 6.48+form()*12.39;
      const back = postLine(site,hand,Math.min(x,11.47));
      const z = back+(x<6.35 ? .64 : .42)+form()*.54;
      const base = x<7.93 ? 164.36 : 164.46;
      const size = x<6.39 ? .47+.22*form() : .66+.29*form();
      const p = rim(hand*x,z,base);
      tuft(leaves,p,size,low ? 6 : 9,i%5===0 ? ginkgo : willow,leaf,i%3===0);
      if (i%11===10) yield;
    }
    for (let i=0; i<34; ++i) {
      const x = 7.12+form()*11.86;
      const z = postLine(site,hand,Math.min(x,11.44)) + (x<11.77 ? -.86-.48*form() : -.96+.93*form());
      const h = 164.53+Math.max(0,x-14.)*(!lower && hand>0 ? 0 : .106);
      const p = rim(hand*x,z,h);
      const size = x<11.77 ? .34+.21*form() : .74+form();
      if (i%4===0) crown(leaves,p,size,size*1.19,willow,low,leaf,x>13 ? azalea : undefined,true);
      else tuft(leaves,p,size,low ? 6 : 12,i%3===0 ? ginkgo : jade,leaf,i%3!==0);
      if (i%8===7) yield;
    }
  }
}

export function* libraryRim(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  yield* ledges(stone,leaves,low,arrival);
  yield* ledges(stone,leaves,low,gallery);
}
