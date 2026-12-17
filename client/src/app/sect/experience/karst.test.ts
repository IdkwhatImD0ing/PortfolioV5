import { InstancedMesh, Mesh, MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";
import { karstRelief } from "@/lib/sect/karst";
import { gatePlums } from "./blossom";
import { makeKarst } from "./karst";
import { ridgeGeometry } from "./ridges";

describe("the surrounding mountains", () => {
  it("leaves all the near terraces to the Blender packs", () => {
    const profiles = karstRelief();
    expect(profiles).toEqual(karstRelief());
    expect(profiles.length).toBeLessThan(450);
    expect(profiles.every(p => p.z < -150)).toBe(true);
  });

  it("groups indexed faces into bounded sectors and leaves the borrowed atlas intact", () => {
    const atlas = new Texture();
    const release = vi.spyOn(atlas, "dispose");
    const model = makeKarst(new Vector3(0, 1, 0), null, atlas);
    const parts = model.group.children as Mesh[];
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.length).toBeLessThanOrEqual(16);
    let tris = 0;
    for (const m of parts) {
      const g = m.geometry;
      const vertices = g.getAttribute("position");
      expect(vertices.array.every(Number.isFinite)).toBe(true);
      expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
      if (m instanceof InstancedMesh) {
        expect(m.boundingSphere!.radius).toBeLessThan(1000);
        expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
        const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0];
        (m.material as MeshBasicMaterial).onBeforeCompile(shader, {} as WebGLRenderer);
        expect(shader.fragmentShader).not.toContain("#define KARST_SCAN");
        expect(shader.uniforms.uCliffScan).toBeUndefined();
        tris += m.count * g.index!.count / 3;
      } else {
        expect(g.getAttribute("uv").array.every((n) => n > 0 && n < 1)).toBe(true);
        tris += g.index!.count / 3;
      }
    }
    expect(tris).toBeLessThan(500000);
    model.dispose();
    expect(release).not.toHaveBeenCalled();
  });

  it("closes the three ridgelines with one 16-bit index buffer", () => {
    const g = ridgeGeometry();
    const vertices = g.getAttribute("position");
    expect(g.getAttribute("normal").array.every(Number.isFinite)).toBe(true);
    expect(vertices.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(25000);
    for (let i = 1; i <= 3; i++) {
      expect(g.index!.array[g.index!.count / 3 * i - 11]).toBe(vertices.count / 3 * (i - 1));
    }
    g.dispose();
  });

  it.each([true, false])("keeps both the blossoms and the wood outside the rails (low = %s)", (low) => {
    const mesh = gatePlums(low);
    const g = mesh.geometry, p = g.getAttribute("position");
    expect(g.getAttribute("uv").count).toBe(p.count);
    expect(g.getAttribute("color").count).toBe(p.count);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(p.array.every((v, i) => i % 3 !== 0 || Math.abs(v) > 9.78)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(low ? 10000 : 20000);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(mesh.material.map!.generateMipmaps).toBe(true);
    mesh.material.map!.dispose();
    mesh.material.dispose();
    mesh.geometry.dispose();
  });
});
