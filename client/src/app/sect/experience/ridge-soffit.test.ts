import {
  type IUniform, type Material, MeshBasicMaterial, ShaderLib, Texture, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { wood } from "./footgate-shop";
import { gateJoineryMaterial, getGateBayGeometry } from "./gate-bay";
import { gatePostUniforms } from "./gate-radiance";
import { liveClassOfMaterial, patchMaterial, setMaterialLive } from "./materials";
import { gateBracketGeometry } from "./ridge-brackets";
import { gateCornerGeometry } from "./ridge-corners";
import { lightRafters } from "./ridge-soffit";

function compile(mat: Material) {
  const shader = { ...ShaderLib.basic, uniforms:{} as Record<string,IUniform> };
  mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0],{} as WebGLRenderer);
  return shader;
}

describe("the gate from under the eaves",()=>{
  it.each([true,false])("keeps the painted margins on the 21 inner arms alone, low=%s",low=>{
    const g = gateBracketGeometry(low);
    const {position,normal,color,bay} = g.attributes;
    const ix = g.index!.array;
    const rows = low ? 11 : 25;
    let vertices = 0, triangles = 0, invalid = 0;
    for (let i=0;i<bay.count;i++) {
      if (bay.getZ(i)!==6) continue;
      // The edge runs round both ends. The emitter pairs its rows,
      // with a 24 mm bevel cut off the 290 mm depth of each arm.
      if (normal.getY(i)>=0 || normal.getZ(i)!==0 ||
          [0,1,2].some(k=>Math.round(255*color.getComponent(i,k))!==wood[k])) invalid++;
      if (vertices%2===0) {
        if (bay.getY(i)!==0 || bay.getY(i+1)!==1 || bay.getX(i)!==bay.getX(i+1) ||
            Math.abs(position.getZ(i+1)-position.getZ(i)-.266)>.00001) invalid++;
      }
      const row = Math.floor(vertices/2)%rows;
      if ((row===0 || row===rows-1) && Math.abs(Math.abs(bay.getX(i))-1.5048)>.00001) invalid++;
      vertices++;
    }
    for (let i=0;i<ix.length;i+=3) {
      if (bay.getZ(ix[i])!==6) continue;
      if (bay.getZ(ix[i+1])!==6 || bay.getZ(ix[i+2])!==6) invalid++;
      triangles++;
    }
    expect([vertices,triangles,invalid]).toEqual([42*rows,42*(rows-1),0]);
    for (const other of [getGateBayGeometry(low),gateCornerGeometry(low).g]) {
      const attr=other.attributes.bay;
      expect(attr.array.some((v,i)=>i%4===2 && v===6)).toBe(false);
      other.dispose();
    }
    g.dispose();
  });

  it("replaces only the plate's live ambient term and restores the fallback on a tier change",()=>{
    const mat = new MeshBasicMaterial({name:"baked.gate_A0",map:new Texture()});
    mat.userData.baked=true;
    patchMaterial(mat,{lit:false,exposure:1,highlight:{value:0},subject:"gate"});
    lightRafters(mat);
    const baked=compile(mat), key=mat.customProgramCacheKey();
    expect(baked.fragmentShader).toContain("eaveBand(p)*(1.-gateReceiving)");
    expect(baked.fragmentShader).not.toContain("coatedRafter");
    expect(baked.uniforms.uGateReflection).toBeUndefined();
    setMaterialLive(mat,{atlas:"gate_A0",cls:liveClassOfMaterial(mat)});
    expect(mat.customProgramCacheKey()).not.toBe(key);
    const live=compile(mat), fs=live.fragmentShader;
    const stages=[
      "vec3 glow = gateIncident(",
      "coatedRafter(lAlb,glow,lGateFace,lV,vSectWorld,lGateWidth,lFw,sectLiveGloss)",
      "sectLivePost( sectLiveRadiance(",
      "sectLiveBaked( lAlb, lAmb * uSectLiveAmbient",
      "sectGrade( sectTexel )",
    ].map(x=>fs.indexOf(x));
    expect(stages.every(i=>i>=0)).toBe(true);
    expect(stages).toEqual([...stages].sort((a,b)=>a-b));
    expect(live.uniforms.uGateReflection).toBe(gatePostUniforms().uGateReflection);
    expect(live.uniforms.tGateReflection).toBeUndefined();
    expect(fs).toContain("eaveField(p,1.,court,outside)");
    expect(fs).toContain("gloss.z *= 1.-band");
    setMaterialLive(mat,null);
    expect(compile(mat).fragmentShader).toBe(baked.fragmentShader);
    expect(mat.customProgramCacheKey()).toBe(key);
    mat.map!.dispose();
    mat.dispose();
  });

  it("keeps the diffuse test on the bracket lobes, with no field on Low",()=>{
    for (const low of [true,false]) {
      const mat = gateJoineryMaterial(low);
      const fs = compile(mat).fragmentShader;
      expect(fs).toContain("abs(bay.z-6.)<.25");
      expect(fs.includes("eaveField(p,uGateBounce,court,outside)")).toBe(!low);
      expect(fs.includes("gateLobe(st,texel,uGateBounce)")).toBe(!low);
      expect(fs).not.toContain("coatedRafter");
      mat.dispose();
    }
  });
});
