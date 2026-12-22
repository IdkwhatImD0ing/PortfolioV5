import { readFileSync, statSync } from "node:fs";
import { Mesh, type MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { addFootgate } from "./footgate";
import { FOOTGATES } from "./footgate-sites";
import { planIdle } from "./idle";
import { joineryFixture } from "./joinery.fixture";
import { preparePaifang } from "./paifang";
import { addPeakShrines } from "./peak-shrines";
import type { HotspotEntry } from "./prepare";
import { prepareCourtyard } from "./scripture-courtyard";
import { studyGeometry } from "./scripture-study";

function finish<T>(plan: Generator<void,T>) {
  let v = plan.next();
  while (!v.done) v=plan.next();
  return v.value;
}

describe("round reading pavilions",()=>{
  it.each([true,false])("keeps both doors clear, with outward-facing profiles and tiles (low %s)",low=>{
    const g = finish(studyGeometry(low));
    const {position,normal,inlay} = g.attributes;
    const ix = g.index!.array, p = new Vector3(), a = p.clone(), b = p.clone(), n = p.clone();
    expect(ix).toBeInstanceOf(Uint16Array);
    expect(position.count).toBeLessThan(low ? 11300:21200);
    expect(ix.length/3*2).toBeLessThan(low ? 23000:44400);
    let faults = 0;
    for (let i=0; i<ix.length; i+=3) {
      const j = ix[i], k = ix[i+1], r = ix[i+2];
      p.fromBufferAttribute(position,j);
      if (p.y<=1 && p.z>1.57 && Math.abs(p.x)<.73) faults++;
      a.fromBufferAttribute(position,k).sub(p);
      b.fromBufferAttribute(position,r).sub(p);
      n.fromBufferAttribute(normal,j).add(p.fromBufferAttribute(normal,k)).add(p.fromBufferAttribute(normal,r));
      if (!(a.cross(b).dot(n)>0) || inlay.getZ(j)!==inlay.getZ(k) || inlay.getZ(j)!==inlay.getZ(r)) faults++;
    }
    expect(faults).toBe(0);
  });

  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "keeps the original stone, idle spiral, facing plaque and both approaches at %s",async tier=>{
      const {rev} = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
      const nodes = [38003,16320,15031,14836,16756,5871,14479,15269,15796,33320,
        21024,116,15028,25775,14992,25161,26470,152,16969,16436,...FOOTGATES.library.pieces.map(p=>p[1])];
      const {root,parts} = await joineryFixture(tier,"library",(_,n)=>nodes.includes(n));
      await addPeakShrines(root,"library",!!tier,rev);
      expect(root.userData.peakShrines).toBe(true);
      const target: HotspotEntry = {
        id:"library",label:"Scripture Pavilion",chunk:"library",uniform:{value:0},
        center:[132.13,186.84,-768.63],size:[26.112,44.57919,26.11206],
      };
      const idle = planIdle("library",root,new Map(),new Map([["library",target]]));
      expect(idle.rigid.map(r=>r.name)).toContain("library.spiral");
      const part = (n: number)=>parts.find(p=>p.mesh.geometry.attributes.position.count===n)!;
      const count = ()=>parts.reduce((n,p)=>n+p.mesh.geometry.index!.count,0);
      const first = count();
      const spiral = root.children.filter(c=>c.name.endsWith(".idle") && c instanceof Mesh);
      const idleIndices = spiral.map(m=>(m as Mesh).geometry.index!.array.slice());
      const source = part(16969).mesh.geometry.index!.array, saved = source[0];
      source[0]++;
      expect(finish(prepareCourtyard(root,!!tier))).toBeUndefined();
      source[0] = saved;
      const gate = finish(preparePaifang(root,!!tier));
      const court = finish(prepareCourtyard(root,!!tier));
      expect(count()).toBe(first);
      expect(court).toBeDefined();
      court!();
      expect(first-count()).toEqual(76255*3);
      gate!();
      expect(first-count()).toEqual((76255+82717)*3);
      addFootgate(root,!!tier,"library");
      expect(root.getObjectByName("library.footgate")).toBeDefined();
      for (const [n,a,b] of [[152,0,246],[14479,2394,29538],[33320,56904,59976],
        [25161,49455,49839],[25161,62808,63468],[26470,54075,54372],[26470,66213,66873]]) {
        const {mesh,before} = part(n);
        const ix = mesh.geometry.index!.array;
        const first = ix.indexOf(before[a]);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(before.subarray(a,b).every((v,i)=>ix[first+i]===v)).toBe(true);
      }
      for (let i=0; i<spiral.length; ++i) {
        const ix = (spiral[i] as Mesh).geometry.index!.array;
        expect(ix.length).toBe(idleIndices[i].length);
        expect(idleIndices[i].every((v:number,j:number)=>ix[j]===v)).toBe(true);
      }
      const left = root.getObjectByName("library.study.west") as Mesh;
      const right = root.getObjectByName("library.study.east") as Mesh;
      expect(left.geometry).toBe(right.geometry);
      expect(left.material).toBe(right.material);
      const mat = left.material as MeshBasicMaterial;
      const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.fragmentShader).toContain("studyLight(vColor.rgb)");
      expect(shader.uniforms.uStudyDay).toBeDefined();
      expect(shader.uniforms.tFinishScan!==undefined).toBe(!tier);
    });
});
