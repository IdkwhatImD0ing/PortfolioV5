import { Texture, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { GardenMesh } from "./garden-mesh";
import { border } from "./library-border";

describe("the library walk", () => {
  it.each([false,true])("seats the raised path but leaves the gateway clear (low %s)",low=>{
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    const work = border(stone,leaves,low);
    while (!work.next().done) { /* drain */ }
    const angle = Math.atan2(275,140), c = Math.cos(angle), s = Math.sin(angle);
    const p = new Vector3();
    let clearance = Infinity, triangles = 0;
    for (const batch of [stone,leaves]) {
      const build = batch.build("library",{value:0},low);
      let step = build.next();
      while (!step.done) step=build.next();
      const { index,attributes:{ position } } = step.value!.geometry;
      triangles += index!.count/3;
      for (let i=0; i<position.count; ++i) {
        p.fromBufferAttribute(position,i);
        const x = c*(p.x-87.12557)+s*(p.z+745.71847);
        const z = c*(p.z+745.71847)-s*(p.x-87.12557);
        clearance = Math.min(clearance,Math.max(Math.abs(x)-6,-z-1.51,z-6.5));
      }
    }
    expect(clearance).toBeGreaterThan(.03);
    expect(clearance).toBeLessThan(.05);
    expect(triangles).toBeLessThan(low ? 8100 : 16000);
  });
});
