import { type Mesh, Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";

// The foreground pine in the bridge turn lives in the same primitive
// as the gate's outer escarpment. The two tiers share its six-sided
// trunk rings. Verify both ends before adding any wood to that mesh.
export function rimForkBudget(shelves: readonly Mesh[], low:boolean) {
  if (typeof window !== "undefined" && /[?&]islets=0\b/.test(window.location.search)) return 0;
  for (const m of shelves) {
    const p=m.geometry.attributes.position;
    if (p?.count!==39254 || m.geometry.index?.count!==173058) continue;
    const socket=(i:number)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
    if (socket(21210).distanceToSquared(new Vector3(-60.763,46.912,1.259))<.0001 &&
        socket(21236).distanceToSquared(new Vector3(-61.127,51.972,.57))<.0001) {
      return limbs.length*(low ? 9 : 28);
    }
  }
  return 0;
}

const limbs = [
  // heel, elbow, tip and needle spread. Local +z reaches over the valley.
  [[-60.51,46.92,1.19],[-60.28,47.27,1.93],[-60.01,47.11,2.98],.63],
  [[-60.44,48.18,.46],[-60.05,48.87,-.26],[-59.87,49.04,-1.37],.94],
  [[-60.34,48.46,.16],[-60.05,48.27,-.35],[-60.16,48.08,-.94],.58],
  [[-60.84,49.09,.72],[-60.51,49.52,1.37],[-60.93,49.85,2.47],.82],
  [[-60.68,49.93,.89],[-60.3,50.22,.34],[-60.36,50.32,-.61],.71],
  [[-60.58,50.59,1.05],[-60.09,50.81,1.83],[-60.06,51.05,2.32],.61],
  [[-61.09,51.98,.57],[-60.63,52.47,.21],[-60.31,52.66,-.62],.84],
] as const;

export function* rimFork(
  low:boolean,
  limb:(path:Vector3[], radius:number, end:number, sides:number)=>void,
  shoot:(p:Vector3,a:number,rise:number,size:number,sun:number)=>void,
) {
  const rand=seededRandom(20293);
  const V=Vector3;
  // Flutes climb the lee side of the old trunk. One leader forks off
  // just below the hard elbow and curves back under the crown.
  const wood=[
    new V(-58.68,44.31,1.49),new V(-59.66,45.47,1.76),new V(-60.5,46.95,1.19),
    new V(-60.44,48.19,.46),new V(-60.84,49.09,.72),new V(-60.58,50.59,1.05),
  ];
  for (let i=0;i<(low ? 2 : 4);i++) {
    const path=wood.map((a,j)=>{
      const t=i*1.71+j*.44, r=.315-.044*j;
      return a.clone().add(new V(r*Math.cos(t),.032*Math.sin(t),r*Math.sin(t)));
    });
    limb(path,.079,.022,4);
  }
  limb([wood[1],new V(-60.05,46.24,1.85),new V(-60.19,46.91,1.78),
    new V(-60.17,47.6,1.21),new V(-60.33,48.26,.27),new V(-60.05,48.87,-.26)],.153,.046,7);
  for (const [base,knee,tip,size] of limbs) {
    const a=new V(...base), b=new V(...knee), c=new V(...tip);
    const fork=b.clone().lerp(c,.62).add(new V(-.117,-.112,.064));
    limb([a,a.clone().lerp(b,.42).add(new V(.071,.091,.032)),b,fork,c],.117*size,.019,6);
    const bearing=Math.atan2(c.z-b.z,c.x-b.x);
    for (let j=0;j<(low ? 3 : 4);j++) {
      const dir=bearing+2.4*j;
      const at=(j%2 ? fork : c);
      const end=at.clone().addScaledVector(new V(.37*Math.cos(dir),.18+.12*rand(),.37*Math.sin(dir)),size);
      limb([at,end],.028*size,.007,3);
      for (let i=0;i<(low ? 3 : 7);i++) {
        shoot(end,dir+2.41*i,-.09+.82*rand(),size*(.29+.42*rand()),.42+.49*rand());
      }
    }
    yield;
  }
}
