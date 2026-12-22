import { MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { createDetailUniforms, prepareBakedMaterial } from "../materials";
import { finishBank } from "./bank";
import { cliffMaterial } from "./abode-face";
import { GardenMesh } from "./garden-mesh";
import { libraryRim } from "./library-cliff";
import { arrival, gallery, postLine } from "./library-frame";
import { summitCornice } from "./summit-crag";

function compile(mat: MeshBasicMaterial) {
  const shader = { ...ShaderLib.basic,uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader,{} as WebGLRenderer);
  return shader;
}

describe("stone at the two terraces",()=>{
  it.each([false,true])("keeps every raised lip outside the steps and away from the circular wall (low=%s)",low=>{
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    finishBank(summitCornice(stone,leaves,low));
    let inner = Infinity, highest = -Infinity, total = 0;
    for (const batch of [stone,leaves]) {
      const m = finishBank(batch.build("summit",{value:0},low))!;
      total += m.geometry.index!.count/3;
      const p = m.geometry.attributes.position;
      for (let i=0; i<p.count; ++i) {
        inner = Math.min(inner,Math.hypot(p.getX(i),p.getZ(i)+1500));
        highest = Math.max(highest,p.getY(i));
      }
    }
    expect(inner).toBeGreaterThan(39.5);
    expect(highest).toBeGreaterThan(320.);
    expect(highest).toBeLessThan(323.);
    expect(total).toBeLessThan(low ? 10300 : 19000);
  });

  it.each([false,true])("protects both landing slabs and the bases of their railings (low=%s)",low=>{
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    finishBank(libraryRim(stone,leaves,low));
    let clearance = Infinity, rail = Infinity;
    for (const b of [stone,leaves]) {
      const batch = finishBank(b.build("library",{value:0},low))!;
      const p = batch.geometry.attributes.position;
      for (const site of [arrival,gallery]) {
        const center = site.point(0,0,0);
        for (let i=0; i<p.count; ++i) {
          const dx = p.getX(i)-center.x, dz = p.getZ(i)-center.z;
          const u = site.c*dx+site.s*dz, x = Math.abs(u);
          const z = site.c*dz-site.s*dx;
          const d = site===arrival ? Math.max(x-6,z-6.5,-1.51-z) : Math.max(x-5.6,Math.abs(z)-2.5);
          clearance = Math.min(clearance,d);
          if (b===stone && p.getY(i)>164.9) {
            const back = postLine(site,Math.sign(u),x);
            rail = Math.min(rail,Math.max(x-11.64,5.6-x,Math.abs(z-back)-.13));
          }
        }
      }
    }
    expect(clearance).toBeGreaterThan(.03);
    expect(rail).toBeGreaterThan(.05);
  });

  it.each([false,true])("shares the shelf projection and puts lamp spill on upper stone only (low=%s)",low=>{
    const detail = low ? null : createDetailUniforms(new Texture(),{
      time:{value:0},sunDir:new Vector3(-.94,.12,.32).normalize(),rockOctaves:2,
    });
    const keys = new Set();
    for (const area of ["library","summit"]) {
      const mat = new MeshBasicMaterial({name:"baked.craft."+area+".rock",vertexColors:true});
      mat.userData.detail = "rock";
      prepareBakedMaterial(mat,detail);
      const shader = compile(mat);
      expect(shader.uniforms.uUpperLamps.value).toBe(area==="summit");
      expect(shader.fragmentShader.includes("crownLight(p,dx,dy,facet,l,warp,")).toBe(!low);
      expect(shader.fragmentShader).toContain("summitLamps(p,f)");
      keys.add(mat.customProgramCacheKey());
    }
    expect(keys.size).toBe(1);
    expect(compile(cliffMaterial(low,true)).fragmentShader).toContain("summitLamps(vSectWorld,worldN)");
  });
});
