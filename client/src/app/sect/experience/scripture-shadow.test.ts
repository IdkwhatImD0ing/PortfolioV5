import { readFileSync, statSync } from "node:fs";
import { Matrix4, PropertyBinding, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { planIdle, updateIdle } from "./idle";
import { joineryFixture } from "./joinery.fixture";
import type { HotspotEntry } from "./prepare";
import { centre } from "./scripture-plan";
import { scrollPlanes, scrollProjection } from "./scripture-shadow";

const target: HotspotEntry = {
  id:"library",label:"Scripture Pavilion",chunk:"library",uniform:{value:0},
  center:[132.13,186.84,-768.63],size:[26.112,44.57919,26.11206],
};

describe("scripture spiral in the west light",()=>{
  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "fits the rollers after the idle cut and follows both light projections on %s",async tier=>{
      const {root,parts} = await joineryFixture(tier,"library",(_,n)=>n===3696);
      for (const {mesh} of parts) mesh.name = PropertyBinding.sanitizeNodeName(mesh.name);
      const idle = planIdle("library",root,new Map(),new Map([["library",target]]));
      const fit = ()=>{
        const build = scrollPlanes(root);
        let v = build.next();
        while (!v.done) v = build.next();
        return v.value;
      };
      const rig = fit();
      expect(rig?.planes).toHaveLength(13);
      if (!rig) throw Error("No archive sheets");
      const before = rig.source.geometry.index!.array;
      const historic = before[0];
      before[0]++;
      expect(fit()).toBeUndefined();
      before[0] = historic;
      const slot = scrollProjection(rig), atRest = slot.value.slice();
      const {light} = JSON.parse(readFileSync("public/sect/full/live/library/index.json","utf8"));
      const sun = new Vector3(...light.sun.dir), key = new Vector3(...light.key.dir);
      const dir = new Vector3(sun.x,0,sun.z).normalize();
      const right = new Vector3(dir.z,0,-dir.x);
      let miss = 0, peak = 0, count = 0;
      const turn = new Matrix4();
      // Cover a full orbit. Compare the continuous turn used by the
      // original mesh with the two projected silhouettes at that pose.
      for (let frame=0; frame<626; frame++) {
        updateIdle(idle,frame*.1,.1,false,()=>false);
        const chart = slot.value;
        turn.multiplyMatrices(rig.source.matrixWorld,rig.inverse);
        let offset = 0;
        for (const page of rig.planes) {
          const world = page.centre.clone().applyMatrix4(turn);
          if (world.clone().sub(centre).dot(dir)<=0) continue;
          for (const [i,ray] of [sun,key].entries()) {
            // Halfway from the spool to the centre on the real mesh.
            const p = page.centre.clone().addScaledVector(page.across,.5)
              .addScaledVector(page.up,-.5).applyMatrix4(turn).addScaledVector(ray,-7).sub(centre);
            const x = p.dot(right)-chart[offset];
            const z = p.dot(dir)-chart[offset+2];
            const y = p.y-chart[offset+1]-z*ray.y/Math.hypot(ray.x,ray.z);
            const axis = offset+8+4*i;
            const a = Math.abs(x*chart[axis]+y*chart[axis+1]);
            const b = Math.abs(x*chart[axis+2]+y*chart[axis+3]);
            const width = (chart[offset+4+2*i]-.103)*.5;
            const height = chart[offset+5+2*i]/1.84;
            miss = Math.max(miss,Math.abs(a-width),Math.abs(b-height));
            count++;
          }
          offset += 16;
        }
        peak = Math.max(peak,offset);
      }
      expect(peak).toBe(atRest.length);
      expect(miss).toBeLessThan(.0002);
      expect(count).toBeGreaterThan(8000);
      expect(slot.value).not.toEqual(atRest);
      updateIdle(idle,64,.05,true,()=>false);
      expect(slot.value).toEqual(atRest);
      expect(scrollProjection().value.every(x=>x===0)).toBe(true);
    });
});
