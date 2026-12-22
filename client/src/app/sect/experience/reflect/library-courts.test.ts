import { Texture, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { centre, yaw } from "../scripture-plan";
import { GardenMesh } from "./garden-mesh";
import { readingCourts } from "./library-courts";

describe("the library garden pavilions",()=>{
  it.each([false,true])("seats the two forecourts without closing a path (low %s)",low=>{
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    const work = readingCourts(stone,leaves,low);
    let slices = 0;
    while (!work.next().done) ++slices;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const p = new Vector3();
    let triangles = 0, vertices = 0, clear = Infinity;
    for (const batch of [stone,leaves]) {
      const build = batch.build("library",{value:0},low);
      let step = build.next();
      while (!step.done) step=build.next();
      const { index,attributes:{ position } } = step.value!.geometry;
      triangles += index!.count/3;
      vertices += position.count;
      for (let i=0; i<position.count; ++i) {
        p.fromBufferAttribute(position,i).sub(centre);
        const x = c*p.x-s*p.z;
        const z = s*p.x+c*p.z;
        if (p.y < -1.59) continue;
        clear = Math.min(clear,
          Math.max(Math.abs(x)-4,12.934-z),
          Math.max(Math.abs(z+2.5)-1.1,x+12.96,-21-x),
          Math.max(Math.abs(z-18)-1.1,4-x,x-18.8),
          Math.max(Math.abs(x)-12.94,Math.abs(z)-12.94,Math.abs(x)+Math.abs(z)-18.31),
        );
      }
    }
    expect(clear).toBeGreaterThan(0);
    expect(slices).toBeGreaterThan(60);
    expect(vertices).toBeLessThan(low ? 16600:43000);
    expect(triangles).toBeLessThan(low ? 13800:33000);
  });
});
