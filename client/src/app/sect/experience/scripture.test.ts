import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import {
  InstancedMesh, Mesh, MeshBasicMaterial, ShaderLib, Vector3,
  type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { addArchitecturalDetail } from "./architecture";
import { joineryFixture } from "./joinery.fixture";
import { liveCasters } from "./live-shadow";
import { patchMaterial } from "./materials";
import { disposeObjects } from "./prepare";
import { addScripturePavilion } from "./scripture";
import { pavilionGeometry } from "./scripture-geometry";

describe("scripture pavilion", ()=>{
  it.each([false,true])("keeps the octants closed, correctly wound and within the streaming budget, low=%s",low=>{
    const plan = pavilionGeometry(low);
    let part = plan.next();
    while (!part.done) part = plan.next();
    const { pieces,texels } = part.value;
    const v = new Vector3(), a = v.clone(), b = v.clone(), n = v.clone();
    const hash = createHash("sha256");
    let bad = 0, triangles = 0, samples = 0;
    expect(pieces).toHaveLength(3);
    for (const {geometry:g,matrices,offset} of pieces) {
      const {position,normal,color,inlay,stamp} = g.attributes;
      const ix = g.index!.array;
      expect(ix).toBeInstanceOf(Uint16Array);
      expect(offset).toBe(samples);
      expect([normal.count,color.count,inlay.count]).toEqual(
        [position.count,position.count,position.count]);
      expect(position.count).toBeLessThan(65536);
      for (let i=0; i<matrices.length; i++) {
        expect(stamp.getX(i)).toBe(offset);
        expect(stamp.getY(i)).toBe(i);
      }
      samples += position.count;
      triangles += matrices.length*ix.length/3;
      hash.update(Int32Array.from(position.array,x=>Math.round(x*1000)));
      hash.update(normal.array);
      hash.update(color.array);
      hash.update(Int16Array.from(inlay.array,x=>Math.round(x*256)));
      hash.update(ix);
      for (const matrix of matrices) {
        expect(matrix.determinant()).toBeCloseTo(1,6);
        hash.update(Int32Array.from(matrix.elements,x=>Math.round(x*10000)));
      }
      hash.update(Uint32Array.from([offset]));
      for (let i=0; i<ix.length; i+=3) {
        const p = ix[i], q = ix[i+1], r = ix[i+2];
        v.fromBufferAttribute(position,p);
        a.fromBufferAttribute(position,q).sub(v);
        b.fromBufferAttribute(position,r).sub(v);
        n.fromBufferAttribute(normal,p).add(v.fromBufferAttribute(normal,q)).add(v.fromBufferAttribute(normal,r));
        if (!(a.cross(b).dot(n)>0) || inlay.getZ(p)!==inlay.getZ(q) || inlay.getZ(p)!==inlay.getZ(r)) bad++;
      }
    }
    expect(bad).toBe(0);
    expect(samples).toBe(texels);
    expect(triangles).toBeLessThan(low ? 282000:685000);
    // Re-bake with scripts/scripture-light.mjs [--low] when this changes.
    expect(hash.digest("hex")).toBe(low
      ? "09648b27dde72912cca6d769982f6184764e1d5ea1d3b1956bcec8e97da9f14e"
      : "b3b179c000e69761c8790e18be1c43544802aca300114e4f7b60de887025ba2a");
    const webp = readFileSync("public/sect/fx/"+(low ? "scripture-low.webp" : "scripture.webp"));
    expect(createHash("sha256").update(webp).digest("hex")).toBe(low
      ? "f6ad0a168db7bf70bf34cada6b293ea6f24dcd773224c3fce9b16a7825a0d6f3"
      : "e4a4a218911dac2a2eafdf47c67447fc92f0a218fa2366fa2d9e86b86bb21d5e");
    expect(webp.length).toBeLessThan((low ? 64 : 230)*1024);
    expect(webp.toString("ascii",12,16)).toBe("VP8L");
    expect(1+(webp.readUInt32LE(21)&16383)).toBe(512);
    expect(1+((webp.readUInt32LE(21)>>14)&16383)).toBe(2*Math.ceil(texels/512));
  });

  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "retains every pick face, the marble and plaque, and the three independent school lights at %s", async tier=>{
      const {root,parts} = await joineryFixture(tier,"library",(_n,_p,node)=>
        node==="hotspot.library" || node.startsWith("hotspot.school:"));
      expect(parts).toHaveLength(11);
      const meshes = new Map<string,Mesh[]>();
      for (const {mesh} of parts) {
        const key = mesh.userData.hotspot;
        if (!meshes.has(key)) meshes.set(key,[]);
        meshes.get(key)!.push(mesh);
      }
      const uniform = {value:.59};
      const dais = meshes.get("library")!.find(m=>m.geometry.attributes.position.count===383578)!;
      const stone = dais.material as MeshBasicMaterial;
      const pointer = {value:.36};
      patchMaterial(stone,{lit:false,exposure:1,subject:"library",highlight:pointer});
      const compileStone = ()=>{
        const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof stone.onBeforeCompile>[0];
        stone.onBeforeCompile(shader,{} as WebGLRenderer);
        return shader;
      };
      const beforeStone = compileStone();
      const targets = new Map([["school:2",{uniform}]]);
      const run = (signal?: AbortSignal)=>addScripturePavilion(root,!!tier,meshes,targets,{
        budgetMs:signal ? 0:15000,signal,pause:async()=>{controller.abort();},
      });
      const controller = new AbortController();
      await run(controller.signal);
      expect(controller.signal.aborted).toBe(true);
      expect(root.userData.scripture).toBeUndefined();
      const ix = parts[0].mesh.geometry.index!.array;
      const n = ix[0];
      ix[0]++;
      await run();
      expect(root.userData.scripture).toBeUndefined();
      ix[0] = n;
      expect(compileStone().fragmentShader).toBe(beforeStone.fragmentShader);
      const lamp = meshes.get("school:2")!.find(m=>m.geometry.index!.count===42)!.material as MeshBasicMaterial;
      lamp.color.setScalar(4);
      await run();
      expect(root.userData.scripture).toBe(true);
      const afterStone = compileStone();
      expect(dais.material).toBe(stone);
      expect(afterStone.uniforms.uSectHighlight).toBe(pointer);
      expect(afterStone.fragmentShader).toContain("daisStone(outgoingLight,vSectWorld)");
      expect(Object.keys(afterStone.uniforms)).toEqual(Object.keys(beforeStone.uniforms));
      expect(dais.geometry.index!.count).toBe(13941);
      addArchitecturalDetail(root,"library",null);
      expect(root.getObjectByName("sect.joinery.library")).toBeUndefined();
      const hall = root.getObjectByName("library.timber") as InstancedMesh;
      const mat = hall.material as MeshBasicMaterial;
      const shader = { ...ShaderLib.basic,uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.vertexShader).toContain("libraryTransfer();");
      expect(shader.uniforms.uLibrary).toBeDefined();
      expect(shader.uniforms.uScrollPlane!==undefined).toBe(!tier);
      expect(shader.fragmentShader.includes("tCragShadow")).toBe(!tier);
      expect(shader.uniforms.uEaves.value).toHaveLength(7);
      expect(shader.uniforms.uSchool2).toBe(uniform);
      expect(shader.uniforms.uPulse2.value).toBe(1);
      lamp.color.multiplyScalar(1.51);
      expect(shader.uniforms.uPulse2.value).toBeCloseTo(1.51);
      const visible = liveCasters([root]);
      expect(visible.filter(m=>m instanceof InstancedMesh)).toHaveLength(3);
      let disposed = 0;
      for (const m of visible) if (m instanceof InstancedMesh) m.addEventListener("dispose",()=>disposed++);
      const saved = meshes.get("library")!;
      expect(saved).toHaveLength(7);
      for (const {mesh,before} of parts) {
        const hull = saved.find(m=>m.parent===mesh);
        const ix = mesh.geometry.index!.array;
        if (!hull) {
          expect(ix.every((value,i)=>value===before[i])).toBe(true);
          if (ix.length!==18) expect(visible).not.toContain(mesh);
          continue;
        }
        expect(visible).toContain(mesh);
        expect(visible).not.toContain(hull);
        const retired = hull.geometry.index!.array;
        let i = 0, j = 0;
        for (const v of before) {
          if (v===ix[i]) i++;
          else if (v===retired[j]) j++;
          else throw new Error("Lost an original hit triangle");
        }
        expect([i,j]).toEqual([ix.length,retired.length]);
      }
      disposeObjects([root]);
      expect(disposed).toBe(3);
    });
});
