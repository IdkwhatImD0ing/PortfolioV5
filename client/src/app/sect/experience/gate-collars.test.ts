import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { gateCollars } from "./gate-collars";
import { disposeObjects } from "./prepare";

describe("Mountain Gate bronze fittings", () => {
  it("fits both rolls to the six measured shafts, with one shared material", () => {
    const [foot, neck] = gateCollars();
    const centres = [-14.898, -11.20624, -6.7041, 6.7041, 11.20624, 14.898];
    const matrix = new Matrix4();
    expect(foot.material).toBe(neck.material);
    expect(foot.material.customProgramCacheKey()).toContain("surface-metal");
    for (const mesh of [foot, neck]) {
      expect(mesh.count).toBe(centres.length);
      centres.forEach((centre, i) => {
        mesh.getMatrixAt(i, matrix);
        const p = new Vector3().setFromMatrixPosition(matrix);
        expect(p.x).toBeCloseTo(centre, 4);
        expect(p.y).toBeCloseTo(mesh === foot ? 40 : Math.abs(centre) < 7 ? 51.52 : 48.88, 4);
        expect(p.z).toBe(12);
      });
      const vertices = mesh.geometry.getAttribute("position");
      const radii = [];
      for (let i = 0; i < vertices.count; i++) radii.push(Math.hypot(vertices.getX(i), vertices.getZ(i)));
      // The shafts taper from 660 to 639 mm. End caps overlap them, ridges clear them.
      expect(Math.min(...radii)).toBeLessThan(0.63);
      expect(Math.max(...radii)).toBeGreaterThan(0.72);
      expect(Math.max(...radii)).toBeLessThan(0.84);
    }
  });

  it("stays under 21k triangles and frees both instance buffers on chunk eviction", () => {
    const meshes = gateCollars();
    let triangles = 0, disposed = 0;
    for (const mesh of meshes) {
      const g = mesh.geometry;
      expect(g.getAttribute("color").count).toBe(g.getAttribute("position").count);
      expect(g.index!.array.every((i) => i < g.getAttribute("position").count)).toBe(true);
      triangles += g.index!.count / 3 * mesh.count;
      mesh.addEventListener("dispose", () => { disposed++; });
    }
    expect(triangles).toBeLessThan(21_000);
    disposeObjects(meshes);
    expect(disposed).toBe(2);
  });
});
