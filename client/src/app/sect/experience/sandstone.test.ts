import { MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { STONE_RELIEF_GLSL } from "@/lib/sect/detail";
import { createDetailUniforms, getNoiseTexture, patchMaterial, prepareBakedMaterial, SECT_PULL } from "./materials";
import { sandstone } from "./sandstone";

function compile(mat: MeshBasicMaterial) {
  const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
  mat.onBeforeCompile(shader, {} as WebGLRenderer);
  return shader;
}

const sun = new Vector3(-0.92, 0.1, 0.22).normalize();
const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: sun, rockOctaves: 2 });

function cliff(area: string, scan: boolean) {
  const mat = new MeshBasicMaterial({ vertexColors: true });
  mat.name = `baked.craft.${area}.rock`;
  mat.userData = { detail: "rock" };
  prepareBakedMaterial(mat, scan ? detail : null);
  return mat;
}

describe("the new cliff shells and the instanced pinnacles", () => {
  it("gives the vertex bakes and instances the same directional scan, retaining the abode's own night bake", () => {
    const gate = cliff("gate", true);
    const abode = cliff("abode", true);
    const instance = new MeshBasicMaterial({ vertexColors: true });
    instance.userData.detail = "rock";
    patchMaterial(instance, { lit: false, exposure: 1 });
    sandstone(instance, detail, getNoiseTexture(), SECT_PULL.uSectPullAmount, sun);
    for (const mat of [gate, abode, instance]) {
      const { vertexShader, fragmentShader: fs, uniforms } = compile(mat);
      expect(uniforms.uCliffScan).toBe(detail.tSectDetail);
      expect(uniforms.uScanMix).toBe(detail.uSectDetailOn);
      expect(uniforms.uStoneSun).toBe(detail.uSectSun);
      expect(uniforms.uRockField.value).toBe(getNoiseTexture());
      expect(vertexShader.includes("mat3(instanceMatrix)")).toBe(mat === instance);
      expect(fs.split(STONE_RELIEF_GLSL)).toHaveLength(2);
      expect(fs.match(/sectStonePair\(uCliffScan/g)).toHaveLength(2);
      expect(fs.match(/textureGrad\(uCliffScan/g)).toHaveLength(2);
      expect(fs).not.toContain("texture2D(uCliffScan");
      expect(fs.indexOf("if (nearWeight > 0.)")).toBeGreaterThan(fs.indexOf("dFdy(p)"));
      expect(fs.indexOf("sectStoneCut(stone)")).toBeLessThan(fs.indexOf("#include <opaque_fragment>"));
      expect(fs).not.toMatch(/NaN|undefined/);
    }
    expect(gate.customProgramCacheKey()).toBe(abode.customProgramCacheKey());
    expect(instance.customProgramCacheKey()).not.toBe(gate.customProgramCacheKey());
    expect(compile(gate).uniforms.uKarstDay).toBe(SECT_PULL.uSectPullAmount);
    expect(compile(abode).uniforms.uKarstDay).toEqual({ value: 1 });
    expect(compile(abode).uniforms.uKarstDay).not.toBe(SECT_PULL.uSectPullAmount);
  });

  it("preserves two filtered noise taps and no scan resources on Low", () => {
    const low = cliff("gate", false);
    const { fragmentShader, uniforms } = compile(low);
    expect(low.customProgramCacheKey()).not.toBe(cliff("gate", true).customProgramCacheKey());
    expect(fragmentShader).not.toContain("#define KARST_SCAN");
    expect(fragmentShader.match(/texture2D\(uRockField/g)).toHaveLength(2);
    expect(uniforms.uCliffScan).toBeUndefined();
    expect(uniforms.uScanMix).toBeUndefined();
    expect(uniforms.uStoneSun).toBeUndefined();
  });
});
