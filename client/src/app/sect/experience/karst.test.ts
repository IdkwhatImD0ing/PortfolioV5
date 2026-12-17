import { InstancedMesh, Mesh, MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";
import { jointRelief, karstRelief } from "@/lib/sect/karst";
import { gatePlums } from "./blossom";
import { makeKarst } from "./karst";
import { ridgeGeometry } from "./ridges";

describe("the surrounding mountains", () => {
  it("draws the surveyed islet fractures inward and keeps the shrine sightline", () => {
    const fins = jointRelief();
    expect(fins).toEqual(jointRelief());
    const islets = fins.filter(p => p.pendant);
    expect(islets.length).toBeGreaterThan(120);
    expect(islets.every(p => p.spread < 0 && p.height > p.depth)).toBe(true);
    const shrine = fins.filter(p => Math.hypot(p.x-520,p.z+1050) < 74);
    expect(shrine.length).toBeGreaterThan(0);
    expect(shrine.every(p => p.y <= 272)).toBe(true);
  });

  it("leaves all the near terraces to the Blender packs", () => {
    const profiles = karstRelief();
    expect(profiles).toEqual(karstRelief());
    expect(profiles.length).toBeLessThan(450);
    expect(profiles.every(p => p.z < -150)).toBe(true);
    // At the library the flat-topped shrine is in the permanent backdrop.
    const far = profiles.filter(p => Math.hypot(p.x-520,p.z+1050) < 74);
    expect(far.length).toBeGreaterThan(28);
    expect(far.some(p => p.y > 290)).toBe(true);
    expect(far.some(p => p.y < 250)).toBe(true);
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

  it("closes the three ranges with one 16-bit buffer and keeps the gullies below their crests", () => {
    const g = ridgeGeometry();
    const vertices = g.getAttribute("position");
    const shape = g.getAttribute("uv");
    const cuts = g.getAttribute("weathering");
    expect(cuts.count).toBe(vertices.count);
    expect(cuts.array.every(value => value >= 0 && value <= 1)).toBe(true);
    expect(g.getAttribute("normal").array.every(Number.isFinite)).toBe(true);
    expect(vertices.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
    expect(g.index!.count / 3).toBeLessThan(90000);
    const length = vertices.count / 3;
    let rows = 1;
    while (rows < length && shape.getY(rows - 1) < 1) rows++;
    expect(rows).toBeGreaterThan(4);
    let stride = rows;
    while (stride < length && shape.getY(stride) === 1) stride++;
    expect(stride).toBe(rows + 2);
    const indices = g.index!.array;
    for (let k = 0; k < 3; k++) {
      const end = indices.length / 3 * (k + 1);
      const seam = end - 6 * rows;
      for (let j = 0; j < rows - 2; j++) {
        expect(indices[seam + j * 6 + 1]).toBe(k * length + j);
        expect(indices[seam + j * 6 + 4]).toBe(k * length + j + 1);
      }
      // Four triangles split the last strip across two intermediate crowns.
      expect(indices[end - 2]).toBe(k * length + rows - 2);
      expect(indices[end - 1]).toBe(k * length + rows - 1);
    }
    let folded = 0;
    for (let i = 1; i < vertices.count; i++) {
      if (i % stride && i % stride < rows && vertices.getY(i) <= vertices.getY(i - 1)) folded++;
    }
    expect(folded).toBe(0);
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
