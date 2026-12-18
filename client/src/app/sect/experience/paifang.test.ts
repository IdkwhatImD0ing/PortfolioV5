import { readFileSync, statSync } from "node:fs";
import { Mesh, type MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, it, expect } from "vitest";
import { addFootgate } from "./footgate";
import { FOOTGATES } from "./footgate-sites";
import { planIdle } from "./idle";
import { joineryFixture } from "./joinery.fixture";
import { preparePaifang } from "./paifang";
import { paifangFrame, paifangTiles } from "./paifang-geometry";
import { addPeakShrines } from "./peak-shrines";
import type { HotspotEntry } from "./prepare";

describe("scripture arrival paifang",()=>{
  it.each([false,true])("keeps a clear opening with finite, outward-facing fittings on low=%s",low=>{
    const p = new Vector3(), a = p.clone(), b = p.clone(), n = p.clone();
    let triangles = 0;
    for (const job of [paifangFrame(low),paifangTiles(low)]) {
      let result = job.next(), steps = 0;
      while (!result.done) {
        result = job.next();
        steps++;
      }
      expect(steps).toBeGreaterThanOrEqual(3);
      const g = result.value;
      const { position, normal, color, inlay } = g.attributes;
      const ix = g.index!.array;
      triangles += ix.length/3;
      expect(position.count).toBeLessThan(65536);
      expect([normal.count,color.count,inlay.count]).toEqual([position.count,position.count,position.count]);
      let faults = 0;
      for (let i=0; i<ix.length; i+=3) {
        const j = ix[i], k = ix[i+1], r = ix[i+2];
        p.fromBufferAttribute(position,j);
        if (p.y>.11 && p.y<5.35 && Math.abs(p.x)<1.47) faults++;
        a.fromBufferAttribute(position,k).sub(p);
        b.fromBufferAttribute(position,r).sub(p);
        n.fromBufferAttribute(normal,j).add(p.fromBufferAttribute(normal,k)).add(p.fromBufferAttribute(normal,r));
        if (!(a.cross(b).dot(n)>0) || inlay.getZ(k)!==inlay.getZ(j) || inlay.getZ(r)!==inlay.getZ(j)) faults++;
      }
      expect(faults).toBe(0);
    }
    expect(triangles).toBeLessThan(low ? 45000:92000);
  });

  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "shares the original lettered plaque, idle spiral and gates on %s",async tier=>{
      const {rev} = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
      const nodes = [38003,16320,15031,14836,16756,5871,14479,15269,15796,33320,
        21024,116,15028,25775,14992,...FOOTGATES.library.pieces.map(p=>p[1])];
      const { root,parts } = await joineryFixture(tier,"library",(_,n)=>nodes.includes(n));
      await addPeakShrines(root,"library",!!tier,rev);
      expect(root.userData.peakShrines).toBe(true);
      const target: HotspotEntry = {
        id:"library",label:"Scripture Pavilion",chunk:"library",uniform:{value:0},
        center:[132.13,186.84,-768.63],size:[26.112,44.57919,26.11206],
      };
      const idle = planIdle("library",root,new Map(),new Map([["library",target]]));
      expect(idle.rigid.map(r=>r.name)).toContain("library.spiral");
      const run = ()=>{
        const task = preparePaifang(root,!!tier);
        let part = task.next();
        while (!part.done) part = task.next();
        return part.value;
      };
      const count = ()=>parts.reduce((v,m)=>v+m.mesh.geometry.index!.count,0);
      const start = count();
      const body = parts.find(p=>p.mesh.geometry.attributes.position.count===38003)!;
      const ix = body.mesh.geometry.index!.array;
      const index = ix[0];
      ix[0]++;
      expect(run()).toBeUndefined();
      expect(count()).toBe(start);
      ix[0] = index;
      const install = run();
      expect(install).toBeDefined();
      install!();
      expect(start-count()).toEqual(82717*3);
      const gate = root.getObjectByName("library.paifang") as Mesh;
      expect(gate.material).toBe((root.getObjectByName("library.eaves") as Mesh).material);
      const mat = gate.material as MeshBasicMaterial;
      const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.uniforms.uFootSite.value.w).toBe(2);
      addFootgate(root,!!tier,"library");
      expect(root.getObjectByName("library.footgate")).toBeDefined();
      // The original gilt calligraphy, its painted backing and frame.
      for (const [n,a,b] of [[38003,45519,45723],[14479,2394,29538],[33320,30855,56904]]) {
        const { mesh,before } = parts.find(p=>p.mesh.geometry.attributes.position.count===n)!;
        const ix = mesh.geometry.index!.array;
        const first = ix.indexOf(before[a]);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(before.subarray(a,b).every((v,i)=>ix[first+i]===v)).toBe(true);
      }
    });
});