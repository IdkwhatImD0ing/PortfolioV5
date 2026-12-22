/**
 * Bedrock under the first landing of the Formation approach. The original
 * carved cliff stops several metres short of each stringer. The seam
 * behind it is a much smoother ramp with nearly unattenuated sunlight.
 *
 * Work in the exported apron frame, in metres out from the plaza, across
 * the span and in absolute elevation. The final row returns under the
 * existing rock. No new material, draw, or overlay on the steps.
 */
import { BufferAttribute, Vector3, type Mesh, type Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { trainedPine } from "./lawn-pines";
import { crown, sprig } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";

const slope = Math.hypot(190,150);
const dx = -190/slope, dz=150/slope;
const mud: Tint=[.066,.086,.071];
const schist: Tint=[.102,.097,.116];
const flint: Tint=[.146,.134,.132];
const ivy: Tint=[.051,.103,.046];
const privet: Tint=[.049,.077,.042];

// Elevation, distance, tilt of the landward face and local exposure.
// Two horizontal bedding fractures, with a narrow shelf on top of each.
const course = [
  [181,78,-.55,.39],[186,81.4,.43,.56],[191,79.3,.28,.66],[196.5,76.8,.19,.73],
  [199.7,75.8,.6,.87],[200.2,74.79,.22,.48],[200.39,75.26,-.76,.37],
  [201.32,75.78,-.35,.65],[207.21,74.29,.35,.84],[211.1,72.3,.22,.86],
  [212.2,72.04,.7,.9],[212.74,70.71,.44,.68],[213.1,70.59,-.48,.45],
  [213.29,71.3,-.9,.54],[214.3,71.46,.13,.71],[217.53,70.17,.41,.84],
  [219.66,68.92,.83,.73],[220.14,67.1,1.65,.9],[220.01,65.71,2.36,.79],
  [219.41,63.9,2.8,.68],[218.72,62.3,.46,.33],
] as const;

function point(run:number,side:number,y:number) {
  return {x:65+dx*run+dz*side, y, z:-1195+dz*run-dx*side};
}

// One 1,525-face tree from the earlier pine batch is embedded in the
// landing with a few large leaves stretching across both steps. Check
// its exact vertices before replacing it with a shorter windswept pine.
function replaceBranch(root:Object3D) {
  const m=root.getObjectByName("bakedcraftformation") as Mesh|undefined;
  if(!m?.isMesh || Array.isArray(m.material) || m.material.name!=="baked.craft.formation") return false;
  const g=m.geometry, ix=g.index;
  if (ix?.count!==54564 || g.attributes.position?.count!==13135) return false;
  const a=ix.array, lo=12526*3, hi=14051*3;
  let hash=2166136261;
  for(let i=lo;i<hi;i++) hash=Math.imul(hash^a[i],16777619);
  if (hash!==-496953546) return false;
  const kept=a.slice(0,a.length-hi+lo);
  kept.set(a.subarray(hi),lo);
  g.setIndex(new BufferAttribute(kept,1));
  return true;
}

interface Corner {
  pos: Vector3;
  color: Tint;
  light: number;
  mask: number;
}

function facet(rock:GardenMesh,a:Corner,b:Corner,c:Corner,sign:number) {
  const normal=new Vector3().subVectors(b.pos,a.pos).cross(new Vector3().subVectors(c.pos,a.pos)).normalize();
  if(!normal.lengthSq()) return;
  normal.multiplyScalar(sign);
  const first=rock.count;
  const gain=.85+.12*normal.y+.115*(normal.z*dz+normal.x*dx);
  for (const {pos,color,light,mask} of [a,b,c]) {
    rock.vertex(pos.x,pos.y,pos.z,color,gain*light,normal.x+dx*.25,normal.y,normal.z+dz*.25,mask);
  }
  if(sign>0) rock.index.push(first,first+1,first+2);
  else rock.index.push(first,first+2,first+1);
}

export function* formationAbutment(rock: GardenMesh, leaves: GardenMesh, low: boolean, root:Object3D) {
  const foliage=seededRandom(66125);
  for (const sign of [-1,1]) {
    // Each change of bedding depth is shared down the cliff, following
    // the wider existing fissures. Leave a deep notch next to the stair.
    const offsets=sign<0 ? [-1,.16,.57,.39,.26,-.3,.19,.63,.59,-.28,.14,.44,-.32,-1.6]
      : [-1,.16,.38,.58,-.32,.22,.58,.39,-.31,.09,.36,.18,-.51,-1.3];
    const across=[2.26,2.89,3.26,3.86,4.65,4.82,5.08,5.61,6.42,6.86,7.31,8.12,9.23,11.15];
    const sprigs=[];
    let previous:Corner[]=[];
    for(let k=0;k<course.length;k++) {
      const [height,run,ny,gain]=course[k];
      if(low && [2,3,8,9].includes(k))continue;
      const next:Corner[]=[];
      for(let i=0;i<offsets.length;i++) {
        const raw=across[i], u=offsets[i];
        const w=Math.sin(height*.26+raw*.58+sign);
        const near=Math.min(1,(raw-2.26)*.6);
        const drift=near*(.34*w+.16*Math.sin(.9*raw+height*.45));
        const side=(raw+drift+Math.max(0,height-216)*.233)*sign;
        // Adjacent faces of the same jointed slab share a plane. At a
        // horizontal break the projecting slab steps back irregularly.
        const lower=(k<6?0:k<12?1:2);
        const step=sign*(lower===1 ? -.9 : lower===2 ? .33 : .78);
        const split=Math.cos(raw*1.87+step+sign);
        const flake=(k===7||k===8 ? .63 : k===9||k===10 ? -.47 : .1)*split;
        const t=height+.43*Math.sin(raw*1.03+sign)+.64*w+u*.36+
          (k>=16?(sign>0 ? .57:-.11)*Math.sin(.67*raw)+.04:0);
        const groove=Math.max(0,split-.54);
        const out=run+u*(.39+.18*w)+flake-.92*groove+
          .53*Math.cos(.51*height-1.43*sign)+.14*Math.cos(.9*height+2.1*raw);
        const p=point(out,side,t);
        const tone=k>=17||k===11 ? mud : raw>5.1 && raw<6.8 ? flint : schist;
        next.push({
          pos:new Vector3(p.x,p.y,p.z),color:tone,
          light:gain*(.98+.1*w+.18*u-.38*groove+.04*ny),
          mask:k>=15?.86:.72+.16*split,
        });
        if(i===6 && (k===16 || k===11 || k===4))sprigs.push(p);
      }
      if(previous.length) for(let i=1;i<next.length;i++) {
        // Change the diagonal on the two sides of an erosion channel.
        if(i===5||i===7||i===11) {
          facet(rock,previous[i-1],previous[i],next[i],sign);
          facet(rock,previous[i-1],next[i],next[i-1],sign);
        } else {
          facet(rock,previous[i-1],previous[i],next[i-1],sign);
          facet(rock,next[i-1],previous[i],next[i],sign);
        }
      }
      previous=next;
    }
    yield;
    for(const [i,p] of sprigs.entries()) {
      const w=i===0?.81:1.04, yaw=Math.atan2(dz,dx);
      crown(leaves,p,w,.69*w,i===1?privet:ivy,true,foliage);
      if(low) continue;
      for (let j=0;j<5;j++) {
        const length=.58+.71*foliage();
        sprig(leaves,p,yaw-.68+1.36*foliage(),length,-.93*length,j%3,privet,.78,.26,foliage);
      }
    }
    yield;
  }
  if (replaceBranch(root)) {
    const p=point(72.04,-6.25,211.33);
    yield* trainedPine(rock,leaves,low,p.x,p.y,p.z,7.62,3.6,2.94,1741);
  }
}
