import { Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { WALK_PIERS, walkClearance, walkPoint } from "@/lib/sect/pond-walk";
import { GardenMesh } from "./garden-mesh";
import { stoneWalk } from "./stone-walk";

function finish<T>(steps: Generator<void, T>) {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

describe("the granite pond walk", () => {
  it.each([false,true])("matches the submerged octagons to the no-flux wall (low %s)", low => {
    const stones = new GardenMesh();
    finish(stoneWalk(stones,low));
    const bridge = finish(stones.build("mirror",{ value:0 },low))!;
    const { index, attributes:{position} } = bridge.geometry;
    expect(index!.array.every(i=>i<position.count)).toBe(true);
    expect(index!.count/3).toBeLessThan(4400);
    for (const pier of WALK_PIERS) {
      const { u,v,c,s,length,depth,clip,span } = pier;
      const [x,z] = walkPoint(u,v);
      const origin = new Vector3(x,69.82,z);
      expect(walkClearance(u,v)).toBeLessThan(-.7);
      for (const [a,b] of [[length,0],[0,depth],[-length,0],[0,-depth],[length-clip/2,depth-clip/2]]) {
        const r = u+c*a-s*b, t = v+s*a+c*b;
        expect(walkClearance(r,t)).toBeCloseTo(0,5);
        const [wx,wz] = walkPoint(r,t);
        const target = new Vector3(wx,69.82,wz);
        const ray = new Raycaster(origin,target.clone().sub(origin).normalize());
        const hit = ray.intersectObject(bridge)[0];
        expect(hit.point.distanceTo(target)).toBeLessThan(.001);
      }
      // Down the far side of both mitres, the cap protrudes from
      // under the fascia. Each corner bears directly on the pier.
      for (const sign of [1,-1]) {
        const d = (span+.187)*sign;
        const [wx,wz] = walkPoint(u+c*d,v+s*d);
        const top = new Raycaster(new Vector3(wx,71,wz),new Vector3(0,-1,0));
        const hit = top.intersectObject(bridge)[0];
        expect(hit.point.y).toBeCloseTo(70.263,3);
      }
    }
  });
});
