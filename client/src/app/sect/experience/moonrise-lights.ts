import paths from "@/lib/sect/bridge-paths.json";
import { railCurve } from "@/lib/sect/causeway-route";

/** Both banks climb together. At the half-way pavilion an entire bay
 * of the outer rail is open. Use exactly the anchors and paper centres
 * of Stonework.wall / post / lantern, in the unscaled world frame. */
export interface RailLamp {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  slot: number;
}

export const railReach = 5.35;
export const banks = [
  { start:1227.18, length:21.646 },
  { start:1234.29, length:21.406 },
] as const;

/** At the steepest bend the diagonal coordinate still changes by
 * 17.6 m per interval. The cell cuts are all more than 5.9 m away from
 * the light centre, outside its influence. The GPU can then test two
 * lights per visible fragment without any grid maps or instance IDs. */
export function stairLamps() {
  const lamps: RailLamp[] = [];
  const walls = paths.abode.paths;
  for (let i=0; i<3; i++) {
    const {at,bays,span} = railCurve(walls[i]);
    const bank = i<2 ? 0:1;
    const {start,length} = banks[bank];
    for (let j=2; j<bays; j+=4) {
      const p = at(.12+j*span);
      const x = p.x+.26*p.nx, z = p.z+.26*p.nz;
      const along = (-x-z-start)/length;
      const cell = Math.floor(along);
      const margin = (0.5-Math.abs(along-cell-.5))*length/Math.SQRT2;
      if (cell<0 || cell>=10 || margin<railReach) return [];
      const slot = cell+bank*10;
      if (lamps.some(light=>light.slot===slot)) return [];
      lamps.push({x,y:p.y+.978,z,nx:p.nx,nz:p.nz,slot});
    }
  }
  return lamps;
}