import { readFileSync, statSync } from "node:fs";
import { Group, Mesh, MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { joineryFixture } from "./joinery.fixture";
import { SECT_PULL } from "./materials";
import { buildPeak } from "./peak-shrine-geometry";
import { PEAK_SHRINES } from "./peak-shrine-sites";
import { addPeakShrines } from "./peak-shrines";

const sets: [string,number[],number][] = [
  ["backdrop",[21694,11525,14256,12843],258],
  ["library",[21024,116,14479,15028,33320,25775,5871,14992],592],
  ["scroll",[37826,264,6288,23746,18600,24655],2982],
  ["mission",[17892,118,27413,13559,20964],288],
];

describe("peak shrines",()=>{
  it.each([false,true])("supports each peak with correctly wound courses on low=%s",low=>{
    const v = new Vector3(), a = v.clone(), b = v.clone(), n = v.clone();
    let total = 0, bytes = 0;
    for (const s of PEAK_SHRINES) {
      const job = buildPeak(s,low);
      let result = job.next(), yields = 0;
      while (!result.done) {
        yields++;
        result = job.next();
      }
      const g = result.value;
      expect(yields).toBeGreaterThan(s.tiers);
      expect(g.boundingBox!.min.y).toBeLessThanOrEqual(-s.depth);
      expect(g.boundingBox!.max.y).toBeGreaterThan(s.tiers*4);
      const {position:p,normal,inlay} = g.attributes;
      const ix = g.index!.array;
      expect(ix).toBeInstanceOf(Uint16Array);
      total += ix.length/3;
      bytes += ix.byteLength+Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0);
      let bad = 0;
      for (let i=0; i<ix.length; i+=3) {
        const j = ix[i], k = ix[i+1], h = ix[i+2];
        v.fromBufferAttribute(p,j);
        a.fromBufferAttribute(p,k).sub(v);
        b.fromBufferAttribute(p,h).sub(v);
        n.fromBufferAttribute(normal,j).add(v.fromBufferAttribute(normal,k)).add(v.fromBufferAttribute(normal,h));
        if (!(a.cross(b).dot(n)>0) || inlay.getZ(j)!==inlay.getZ(k) || inlay.getZ(k)!==inlay.getZ(h)) bad++;
      }
      expect(bad).toBe(0);
    }
    expect(total).toBeLessThan(low ? 12500:42500);
    expect(bytes).toBeLessThan(low ? 506000:1650000);
  });

  it.skipIf(statSync("public/sect/full/backdrop.glb.gz").size<1024).each(sets)(
    "cuts only the measured shrine ranges of %s", async (file,vertices,removed)=>{
      const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
      const id = file==="backdrop" ? "global":file;
      for (const tier of id==="global" ? [""]:["","low/"]) {
        const {root,parts} = await joineryFixture(tier,file,(_,n)=>vertices.includes(n));
        expect(parts).toHaveLength(vertices.length);
        const run = (editions: Record<string,string>,holder: Group = root)=>
          addPeakShrines(holder,id,!!tier,editions,{budgetMs:12000});
        await run({...rev,"backdrop.glb.gz":"drift"});
        expect(root.userData.peakShrines).toBeUndefined();
        // A missing chart also leaves every housing in its original state.
        root.remove(parts[0].mesh);
        await run(rev);
        expect(root.userData.peakShrines).toBeUndefined();
        root.add(parts[0].mesh);
        if (id==="global") {
          const ctrl = new AbortController();
          await addPeakShrines(root,id,false,rev,{
            signal:ctrl.signal,budgetMs:0,pause:async()=>{ctrl.abort();},
          });
          expect(ctrl.signal.aborted).toBe(true);
          expect(root.userData.peakShrines).toBeUndefined();
        }
        await run(rev);
        await run(rev);
        expect(root.userData.peakShrines).toBe(true);
        const built = root.children.filter(o=>o.name.startsWith("sect.peak.")) as Mesh[];
        expect(built).toHaveLength(id==="global" ? 4:0);
        if (built.length) {
          expect(new Set(built.map(m=>m.material)).size).toBe(1);
          for (const m of built) {
            expect(m.frustumCulled).toBe(true);
            expect(m.userData.proxyOf).toBeUndefined();
          }
          const mat = built[0].material as MeshBasicMaterial;
          const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
          mat.onBeforeCompile(shader,{} as WebGLRenderer);
          expect(shader.uniforms.uPeakDay).toBe(SECT_PULL.uSectPullAmount);
          expect(shader.fragmentShader).toContain("peakFinish(vColor.rgb)");
        }
        let cut = 0;
        for (const {mesh,before} of parts) {
          const ix = mesh.geometry.index!.array;
          const delta = before.length-ix.length;
          expect(delta).toBeGreaterThan(0);
          cut += delta;
          let first = 0;
          while (first<ix.length && before[first]===ix[first]) first++;
          expect(ix.subarray(first).every((x,i)=>x===before[first+i+delta])).toBe(true);
        }
        expect(cut/3).toBe(removed);
      }
    });
});
