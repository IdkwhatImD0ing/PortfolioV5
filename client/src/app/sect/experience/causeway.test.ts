import { readFileSync } from "node:fs";
import { Group, type Mesh, type MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import shelter from "@/lib/sect/causeway-light.json";
import { causeway } from "@/lib/sect/causeway";
import { addCauseway } from "./causeway";
import { createDetailUniforms, SECT_PULL } from "./materials";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));

describe("the Cloud Bridge bearings", () => {
  it("leaves unrelated packs, missing proxy groups and unmatched cores alone", () => {
    const root = new Group();
    for (const id of ["global", "arena", "missing"]) addCauseway(root, id, rev);
    addCauseway(root, "mirror", {});
    addCauseway(root, "gate", { "gate.glb.gz": "retired" });
    expect(root.children).toHaveLength(0);
  });

  it("stages just the two spans visible through the gate and retires them with their stand-ins", () => {
    const root = new Group();
    const proxies = new Map<string, Mesh[]>([["mirror", []], ["forge", []], ["gate", []]]);
    addCauseway(root, "global", rev, null, proxies);
    expect(root.children).toHaveLength(3);
    expect(proxies.get("gate")).toHaveLength(0);
    const crest = proxies.get("mirror")![1];
    expect(crest.userData.proxyOf).toBe("mirror");
    expect(crest.geometry.index!.count / 3).toBeLessThan(5_000);
    expect(crest.geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(crest.geometry.index!.array.every(i => i < crest.geometry.getAttribute("position").count)).toBe(true);
    let faces = 0;
    for (const area of ["mirror", "forge"]) {
      const [mesh] = proxies.get(area)!;
      expect(mesh.userData.proxyOf).toBe(area);
      expect(mesh.parent).toBe(root);
      faces += mesh.geometry.index!.count / 3;
    }
    expect(faces).toBeLessThan(18_000);
  });

  it("keeps each baked solar and sky sample registered to its original shaft", () => {
    expect(Object.keys(shelter.sections)).toEqual(Object.keys(paths));
    for (const id of Object.keys(paths) as (keyof typeof paths)[]) {
      const plan = paths[id], { revision, samples } = shelter.sections[id];
      expect(revision, "Run node scripts/causeway-light.mjs after refreshing bridge-paths").toBe(plan.rev);
      expect(plan.rev).toBe(rev[id + ".glb.gz"]);
      expect(samples).toHaveLength(plan.piers.length);
      for (const { rows, soil, light } of samples) {
        expect(soil).toHaveLength(shelter.columns * 4);
        expect(atob(light)).toHaveLength(rows * soil.length * 2);
        expect(soil.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("follows the curved intrados and seats both abutments on the floor of the steles gorge", () => {
    const { profile, abutments } = shelter.vault;
    expect(profile).toHaveLength(23);
    expect(abutments).toHaveLength(2);
    expect(profile[11][4]).toBe(Math.max(...profile.map(p => p[4])));
    // Ties under the vault must not break through the walking surface.
    for (const detail of [false, true]) {
      const { position } = causeway("steles", paths.steles.rev, detail)!;
      let top = 0;
      for (let i = 0; i < position.length; i += 3) {
        if (position[i] < 54 || position[i] > 70 || position[i + 2] < -842 || position[i + 2] > -822) continue;
        top = Math.max(top, position[i + 1]);
      }
      expect(top).toBeGreaterThan(174);
      expect(top).toBeLessThan(175);
    }
    for (const { size, sample } of abutments) {
      const edge = profile.find(p => p[0] === size[0] && p[2] === size[2])!;
      expect(size[1] - size[7]).toBeLessThan(edge[4]);
      expect(sample.soil.length).toBe(4 * shelter.columns);
      expect(atob(sample.light)).toHaveLength(2 * sample.rows * sample.soil.length);
    }
  });

  it.each([true, false])("builds indexed, nondegenerate stonework over the whole route (detail=%s)", (detailed) => {
    let triangles = 0, bytes = 0, smallest = Infinity;
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (const [id, plan] of Object.entries(paths)) {
      const data = causeway(id, plan.rev, detailed)!;
      const { position: p, index, light, color, metric } = data;
      const count = p.length / 3;
      expect(count).toBeGreaterThan(0);
      expect(p.every(Number.isFinite)).toBe(true);
      expect(color.length).toBe(3 * count);
      expect(metric.length).toBe(4 * count);
      expect(light.length).toBe(2 * count);
      expect(index).toBeInstanceOf(Uint16Array);
      expect(index.every(i => i < count)).toBe(true);
      for (let i = 0; i < index.length; i += 3) {
        a.fromArray(p, index[i] * 3);
        b.fromArray(p, index[i + 1] * 3).sub(a);
        c.fromArray(p, index[i + 2] * 3).sub(a);
        smallest = Math.min(smallest, b.cross(c).lengthSq());
      }
      triangles += index.length / 3;
      bytes += Object.values(data).reduce((sum, attr) => sum + attr.byteLength, 0);
    }
    expect(smallest).toBeGreaterThan(1e-10);
    expect(triangles).toBeLessThan(detailed ? 385_000 : 90_000);
    expect(bytes).toBeLessThan(detailed ? 7_300_000 : 1_700_000);
  });

  it("keeps the texture-free and shared-scan programs separate and grade-aware", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const keys = new Set<string>();
    for (const maps of [detail, null]) {
      const root = new Group();
      addCauseway(root, "gate", rev, maps);
      expect(root.children).toHaveLength(1);
      const mesh = root.children[0] as Mesh;
      expect(mesh.geometry.getAttribute("pierLight").normalized).toBe(true);
      expect(mesh.geometry.getAttribute("pierMetric").normalized).toBe(false);
      expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(10);
      const material = mesh.material as MeshBasicMaterial;
      keys.add(material.customProgramCacheKey());
      expect(material.customProgramCacheKey()).toContain("grade");
      const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
      material.onBeforeCompile(shader, {} as WebGLRenderer);
      expect(shader.fragmentShader).toContain("pierFinish(diffuseColor.rgb)");
      expect(shader.fragmentShader.includes("#define PIER_DETAIL")).toBe(!!maps);
      expect(shader.uniforms.tPierNoise).toBe(maps?.tSectGroundNoise);
      expect(shader.uniforms.uBridgeDay).toBe(SECT_PULL.uSectPullAmount);
    }
    expect(keys.size).toBe(2);
  });
});
