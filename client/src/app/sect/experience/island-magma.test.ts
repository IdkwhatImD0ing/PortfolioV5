import { readFileSync, statSync } from "node:fs";
import { MeshBasicMaterial, ShaderLib, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { island } from "./island-data";
import { magmaEnabled, temperLava } from "./island-magma";
import { joineryFixture } from "./joinery.fixture";
import { SECT_WET } from "./materials";
import { disposeObjects, prepareScene } from "./prepare";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));
const source = statSync("public/sect/full/library.glb.gz").size > 1024;

describe("The molten channels on Ice-Fire Island", () => {
  it("requires the measured near and far revisions", () => {
    expect(magmaEnabled(rev)).toBe(true);
    for (const file of ["library.glb.gz", "low/library.glb.gz", "backdrop.glb.gz"]) {
      expect(magmaEnabled({ ...rev, [file]: "other" })).toBe(false);
    }
    expect(magmaEnabled()).toBe(false);
  });

  it.skipIf(!source).each(["", "low/"])("keeps the hot spine across atlas seams on %slibrary", async tier => {
    const { root, parts } = await joineryFixture(tier, "library", n => n === "baked.library_A0.glow.molten");
    expect(parts).toHaveLength(1);
    const { mesh } = parts[0];
    mesh.material.userData = { glow: 2, glowTint: "#ff9a50", baked: true };
    prepareScene(root, {
      exposure: 1, shadows: false, waterfallMaterial: new MeshBasicMaterial(), envTexture: null, hotspots: new Map(),
    });
    const g = mesh.geometry, original = mesh.material;
    const index = g.index!.array;
    index[2] ^= 1;
    expect(temperLava(mesh)).toBe(false);
    expect(g.hasAttribute("aMagmaBank")).toBe(false);
    index[2] ^= 1;
    expect(temperLava(mesh)).toBe(true);
    expect(temperLava(mesh)).toBe(false);
    expect(mesh.material).toBe(original);
    const { position, aMagmaBank: bank } = g.attributes;
    const raw = atob(island.banks);
    expect(bank.count).toBe(position.count);
    const welded = new Map<string, number>();
    let tears = 0;
    for (let i = 0; i < bank.count; i++) {
      const xyz = [position.getX(i), position.getY(i), position.getZ(i)].join(",");
      const u = bank.getX(i);
      if (welded.has(xyz) && welded.get(xyz) !== u) tears++;
      if (Math.round(255*u) !== raw.charCodeAt(i)) tears++;
      welded.set(xyz, u);
    }
    expect(tears).toBe(0);
    expect(welded.size).toBeLessThan(position.count);
    expect(Math.min(...welded.values())).toBeLessThan(.08);
    expect(Math.max(...welded.values())).toBeGreaterThan(.92);
    const shader = { ...ShaderLib.basic, uniforms: {} };
    original.onBeforeCompile(shader as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0], {} as WebGLRenderer);
    expect(shader.uniforms).toHaveProperty("uWetTime", SECT_WET.uWetTime);
    expect(shader.vertexShader).toContain("vMagmaBank = aMagmaBank;");
    expect(shader.fragmentShader).toContain("uniform sampler2D tWetNoise;");
    const grade = shader.fragmentShader.indexOf("sectGrade( sectTexel )");
    const light = shader.fragmentShader.indexOf("outgoingLight = islandMagma(vSectWorld,vMagmaBank,sectTexel.r)");
    expect(grade).toBeGreaterThan(-1);
    expect(light).toBeGreaterThan(grade);
    expect(light).toBeLessThan(shader.fragmentShader.indexOf("#include <fog_fragment>"));
    expect(original.customProgramCacheKey()).toContain("|magma");
    disposeObjects([root]);
  });
});
