import { readFileSync, statSync } from "node:fs";
import { type IUniform, type Material, MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPondReflection } from "./assets";
import { joineryFixture } from "./joinery.fixture";
import { createDetailUniforms } from "./materials";
import { prepareScene, type HotspotEntry } from "./prepare";

const base = "public/sect/full/";
const { rev } = JSON.parse(readFileSync(base + "manifest.json", "utf8"));

function compile(mat: Material) {
  const uniforms: Record<string, IUniform> = {};
  const shader = { ...ShaderLib.basic, uniforms };
  mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0], {} as WebGLRenderer);
  return { fs: shader.fragmentShader, uniforms, key: mat.customProgramCacheKey() };
}

async function fixture(tier: string) {
  const { root, parts } = await joineryFixture(tier, "mirror", (_, __, node) => node === "hotspot.mirror-pond");
  const atlas = new Texture();
  for (const { mesh } of parts) {
    mesh.material.map = atlas;
    if (mesh.material.name.endsWith(".detail.ground")) mesh.material.userData.detail = "ground";
  }
  const detail = tier ? null : createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(0, 1, 0), rockOctaves: 2 });
  const hotspots = new Map<string, HotspotEntry>();
  const { hotspotMeshes } = prepareScene(root, {
    exposure: 1, shadows: false, waterfallMaterial: new MeshBasicMaterial(), envTexture: null, hotspots, detail,
  });
  const pond = hotspotMeshes.get("mirror-pond")!;
  const bank = pond.find(m => m.geometry.attributes.position.count === 389)!;
  const water = pond.find(m => m !== bank)!;
  const patch = (revision: string = rev[tier + "mirror.glb.gz"]) => {
    const result = addPondReflection(hotspotMeshes, hotspots, 1, detail, new Set(), revision)!;
    return { result, ground: compile(bank.material as Material), open: compile(water.material as Material) };
  };
  return { bank, pond, hotspots, patch };
}

afterEach(() => { vi.unstubAllGlobals(); });

describe.skipIf(statSync(base + "mirror.glb.gz").size < 1024)("Still Pond shoreline", () => {
  it.each(["", "low/"])("keeps the water program and exact wet lip on the %s mesh", async tier => {
    const { patch, hotspots } = await fixture(tier);
    const { result, ground, open } = patch();
    expect(result.level).toBeCloseTo(69.81985, 4);
    expect(result.uniforms).toHaveLength(2);
    expect(ground.key).toContain("|bank|");
    expect(open.key).toContain("|water|");
    expect(ground.uniforms.uSectHighlight).toBe(hotspots.get("mirror-pond")!.uniform);
    expect(ground.uniforms.uWaterLevel.value).toBe(result.level);
    expect(ground.uniforms.uBankRadius.value).toEqual(open.uniforms.uBankRadius.value);
    expect(ground.fs.includes("sectGroundLayers")).toBe(!tier);
    for (const name of ["pondBed", "sectPondNormal", "tReflect", "tPondWaves", "uHasReflect"]) {
      expect(open.fs).toContain(name);
      expect(ground.fs).not.toContain(name);
    }
    const wet = /float pondMargin = pondShore[^]*?outgoingLight \*=.*?wetLip;/;
    const shore = /float pondShore\( vec2 wp \) \{[^]*?\n\}/;
    vi.stubGlobal("window", { location: { search: "?bank=0" } });
    const original = patch();
    expect(original.open.fs).toBe(open.fs);
    expect(original.open.key).toBe(open.key);
    expect(original.ground.key).not.toBe(ground.key);
    expect(original.ground.fs).toContain("pondBed");
    for (const part of [wet, shore]) {
      expect(ground.fs).toMatch(part);
      expect(ground.fs.match(part)![0]).toBe(original.ground.fs.match(part)![0]);
    }
  });

  it("retains full water for unknown revisions, shared materials and a changed slope with the same counts", async () => {
    const { bank, pond, patch } = await fixture("");
    expect(patch("new").ground.key).toContain("|water|");
    pond.push(bank.clone());
    expect(patch().ground.key).toContain("|water|");
    pond.pop();
    expect(patch().ground.key).toContain("|bank|");
    const g = bank.geometry;
    const level = (69.81985 - bank.position.y) / bank.scale.y;
    for (let i = 0; i < 3; i++) g.attributes.position.setY(g.index!.getX(i), level);
    expect(patch().ground.key).toContain("|water|");
  });
});
