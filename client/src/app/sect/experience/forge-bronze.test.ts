import { MeshBasicMaterial, ShaderLib, Texture, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { FLAMES } from "@/lib/sect/flames";
import { FORGE_FIRE, PLUME_MOTION } from "@/lib/sect/forge-fire";
import { relicFragment } from "@/lib/sect/forge-relics";
import { glslFloat } from "@/lib/sect/glsl";
import { volumeFlame } from "./flame-volume";
import { liveClassOfMaterial, patchMaterial, SECT_WET, setMaterialLive } from "./materials";

// The vessel and the small metal goods use the same baked atlas. Only
// the original vessel topology has a matching per-vertex light chart.
function material(vessel: boolean, live: boolean) {
  const mat = new MeshBasicMaterial({ map: new Texture() });
  mat.name = "baked.forge_A0.surface.metal";
  mat.userData = { baked: true, sectSurface: "metal" };
  patchMaterial(mat, { lit: true, exposure: 2.2974, subject: "forge", vessel, highlight: { value: 0 } });
  if (live) setMaterialLive(mat, { atlas: "forge_A0", cls: liveClassOfMaterial(mat) });
  const shader = { ...ShaderLib.basic, uniforms: {} as Record<string, unknown> };
  mat.onBeforeCompile(shader as unknown as Parameters<typeof mat.onBeforeCompile>[0], {} as WebGLRenderer);
  return { ...shader, key: mat.customProgramCacheKey() };
}

describe.each([true, false])("bronze vessel with live lighting %s", (live) => {
  it("uses the world clock and the flame's still pose only for the matched vessel", () => {
    const bronze = material(true, live);
    const other = material(false, live);
    expect(bronze.key).not.toBe(other.key);
    expect(bronze.uniforms.uVesselTime).toBe(SECT_WET.uWetTime);
    expect(bronze.fragmentShader).toContain(glslFloat(FLAMES.stillTime));
    expect(other.uniforms.uVesselTime).toBeUndefined();
    expect(other.vertexShader).not.toContain("tVessel");
    expect(other.fragmentShader).not.toContain("castBronze(");
  });

  it("keeps the light chart in the vertex stage and reuses one relief sample", () => {
    const { fragmentShader, vertexShader, uniforms } = material(true, live);
    expect(vertexShader).toContain("texelFetch(tVessel");
    expect(fragmentShader).not.toContain("sampler2D tVessel");
    expect(fragmentShader.match(/textureGrad\(\s*tFireMask\s*,/g)).toHaveLength(1);
    // Three's map sampler is declared in an include.
    const samplers = [...fragmentShader.matchAll(/^\s*uniform (?:highp )?sampler\w+ (\w+);/gm)];
    expect(samplers.length + 1).toBeLessThanOrEqual(16);
    for (const [, name] of samplers) expect(uniforms[name], name).toBeDefined();
  });
});

it("uses the plume's motion in both metal reflections without binding its 3D lattice", () => {
  const plume = volumeFlame({
    kind: "bed", id: "forge", style: "cauldron", base: [107.6764, 102.2, -329.76886],
    radius: 2.84, height: 3.55, phase: 0, pull: 0,
  }, 0, 1, {}, "");
  try {
    expect(plume.material.fragmentShader).toContain(PLUME_MOTION);
    for (const shader of [relicFragment(), material(true, true).fragmentShader]) {
      expect(shader).toContain(FORGE_FIRE);
      expect(shader).not.toContain("tHeat");
    }
  } finally {
    plume.geometry.dispose();
    plume.material.dispose();
  }
});
