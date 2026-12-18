import {
  LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, RepeatWrapping,
  RGFormat, ShaderLib, UnsignedByteType, type WebGLRenderer,
} from "three";
import { describe, expect, it, vi } from "vitest";
import { getNoiseTexture, prepareBakedMaterial } from "./materials";
import { sandstone } from "./sandstone";
import { stoneGrain } from "./sandstone-grain";
import { jointedStone } from "./sandstone-grain-light";

function compile(name:string) {
  const mat = new MeshBasicMaterial({name,vertexColors:true});
  mat.userData.detail = "rock";
  if (name.startsWith("baked.craft.")) prepareBakedMaterial(mat,null);
  else sandstone(mat,null,getNoiseTexture(),{value:1});
  const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
  mat.onBeforeCompile(shader,{} as WebGLRenderer);
  return {...shader, key:mat.customProgramCacheKey()};
}

describe("the shared Low cliff finish", () => {
  it("unpacks the compact mip with neutral brightness and slope on a flat distant surface", () => {
    const texture = stoneGrain();
    expect(texture.format).toBe(RGFormat);
    expect(texture.type).toBe(UnsignedByteType);
    expect(texture.wrapS).toBe(RepeatWrapping);
    expect(texture.wrapT).toBe(RepeatWrapping);
    expect(texture.magFilter).toBe(LinearFilter);
    expect(texture.minFilter).toBe(LinearMipmapLinearFilter);
    expect(texture.generateMipmaps).toBe(true);
    const {data,width,height} = texture.image;
    if (!data) throw Error("Missing Low stone pixels");
    expect([width,height,data.byteLength]).toEqual([64,64,8192]);
    const packed = atob(jointedStone);
    expect(packed).toHaveLength(4096);
    for (let k=0;k<2;k++) {
      let total=0,energy=0;
      for (let i=0;i<packed.length;i++) {
        const v = data[2*i+k]/255;
        total+=v;
        energy+=(v-.5)**2;
      }
      expect(total/packed.length).toBeCloseTo(.5,2);
      expect(Math.sqrt(energy/packed.length)).toBeGreaterThan(.1);
    }
  });

  it("keeps the two existing stone reads for all baked cliffs and leaves the instanced noise alone", () => {
    for (const stop of ["gate","mirror","shrine","abode","library","summit"]) {
      const s = compile("baked.craft."+stop+".rock");
      const crown = stop==="library" || stop==="summit";
      expect(s.uniforms.uRockField.value).toBe(stoneGrain());
      expect(s.fragmentShader.match(/texture2D\(uRockField/g)).toHaveLength(crown ? 3 : 2);
      expect(s.fragmentShader).not.toContain("#define KARST_SCAN");
      expect(s.uniforms.tFinishScan).toBeUndefined();
      expect(s.uniforms.tCragShadow).toBeUndefined();
    }
    const spire = compile("sect.sandstone");
    expect(spire.uniforms.uRockField.value).toBe(getNoiseTexture());
    expect(spire.fragmentShader).toContain("float stain = texture2D(uRockField");
  });

  it("restores the original field without a program collision", () => {
    const key = compile("baked.craft.gate.rock").key;
    vi.stubGlobal("window",{location:{search:"?tier=low&lowRock=0"}});
    try {
      const old = compile("baked.craft.gate.rock");
      expect(old.key).not.toBe(key);
      expect(old.uniforms.uRockField.value).toBe(getNoiseTexture());
      expect(old.fragmentShader).toContain("float crack = texture2D(uRockField");
    } finally { vi.unstubAllGlobals(); }
  });
});
