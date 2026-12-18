import { readFileSync } from "node:fs";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from "three";
import { describe, expect, it } from "vitest";
import { foothills } from "@/lib/sect/foothills";
import { seededRandom } from "@/lib/sect/travel";
import { surfaceGeometry } from "./ridges";

describe("western spurs", () => {
  it("uses finite, upward faces and stays within a single 16-bit draw", () => {
    const { positions: v, indices: ix, weathering, shape } = foothills(seededRandom);
    const n = v.length / 3;
    expect(v.every(Number.isFinite)).toBe(true);
    expect(ix).toBeInstanceOf(Uint16Array);
    expect(n).toBeLessThan(65536);
    expect([shape.length, weathering.length]).toEqual([n*2, n*2]);
    expect(shape.every((t, i) => i%2 === 0 ? t === -1 : t >= 0 && t <= 1)).toBe(true);
    expect(weathering.every(t => t >= 0 && t <= 1)).toBe(true);
    let invalid = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const a = 3*ix[i], b = 3*ix[i+1], c = 3*ix[i+2];
      const upward = (v[b+2]-v[a+2])*(v[c]-v[a]) - (v[b]-v[a])*(v[c+2]-v[a+2]);
      if (!(upward > 0)) invalid++;
    }
    expect(invalid).toBe(0);
  });

  it("leaves the solar path over the gate, bridge and terrace open", () => {
    const { sun } = JSON.parse(readFileSync("public/sect/full/meta.json", "utf8"));
    const { frames } = JSON.parse(readFileSync("public/sect/full/camera.json", "utf8"));
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const mesh = new Mesh(surfaceGeometry(foothills(seededRandom)), material);
    const ray = new Raycaster();
    ray.ray.direction.fromArray(sun.direction).normalize();
    for (const f of [27, 93, 117, 144, 174, 217, 352, 516, 619]) {
      ray.ray.origin.fromArray(frames[f-1].p);
      expect(ray.intersectObject(mesh), "lower skyline at " + f).toHaveLength(0);
    }
    mesh.geometry.dispose();
    material.dispose();
  });
});
