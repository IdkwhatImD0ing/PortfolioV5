import { readFileSync } from "node:fs";
import { Group, type Mesh, ShaderLib, Texture, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import { addBridgeTrim, bridgeTrim } from "./bridges";
import { createDetailUniforms } from "./materials";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json", "utf8"));
const { frames } = JSON.parse(readFileSync("public/sect/full/camera.json", "utf8")) as { frames: { p: number[] }[] };

describe("the carved stairways", () => {
  it("leaves unrelated packs and stops alone", () => {
    expect(bridgeTrim("gate")).toBeNull();
    expect(bridgeTrim("mirror", "old")).toBeNull();
    expect(bridgeTrim("arena", rev["arena.glb.gz"])).toBeNull();
  });

  it("registers a light stand-in only where a matching proxy is in the backdrop", () => {
    const root = new Group();
    const proxies = new Map<string, Mesh[]>([["gate", []], ["arena", []]]);
    addBridgeTrim(root, "global", rev, proxies);
    const [gate] = proxies.get("gate")!;
    expect(root.children).toEqual([gate]);
    expect(gate.userData.proxyOf).toBe("gate");
    expect(proxies.get("arena")).toEqual([]);
    const full = bridgeTrim("gate", rev["gate.glb.gz"])!;
    expect(gate.geometry.index!.count).toBeLessThan(full.geometry.index!.count / 8);
  });

  it("uses the shared scan and sunlight only for close geometry with detail enabled", () => {
    const detail = createDetailUniforms(new Texture(), { time: { value: 0 }, sunDir: new Vector3(), rockOctaves: 1 });
    const { material } = bridgeTrim("mirror", paths.mirror.rev, false, detail)!;
    const proxy = bridgeTrim("mirror", paths.mirror.rev, true, detail)!;
    const low = bridgeTrim("mirror", paths.mirror.rev)!;
    expect(material.customProgramCacheKey()).not.toBe(low.material.customProgramCacheKey());
    expect(proxy.material.customProgramCacheKey()).toBe(low.material.customProgramCacheKey());
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.tSectDetail).toBe(detail.tSectDetail);
    expect(shader.uniforms.uSectSun).toBe(detail.uSectSun);
    expect(shader.fragmentShader).toContain("varying vec3 vSectWorld");
    expect(shader.fragmentShader).toContain("cross( dFdx( vSectWorld ), dFdy( vSectWorld ) )");
  });

  it("tracks the current pack, stays clear of the camera and fits the whole route in a small number of indexed meshes", () => {
    let triangles = 0, bytes = 0, minDistance = Infinity;
    for (const [id, section] of Object.entries(paths)) {
      expect(section.rev, "Re-extract the stairways with node scripts/bridge-paths.mjs").toBe(rev[id + ".glb.gz"]);
      const mesh = bridgeTrim(id, section.rev)!;
      const g = mesh.geometry;
      const vertices = g.getAttribute("position");
      const colour = g.getAttribute("color");
      expect(vertices.count).toBeGreaterThan(0);
      expect(vertices.count).toBe(colour.count);
      expect(colour.normalized).toBe(true);
      expect(g.index?.array).toBeInstanceOf(Uint16Array);
      expect(g.index!.array.every((i) => i < vertices.count)).toBe(true);
      expect(vertices.array.every(Number.isFinite)).toBe(true);
      expect(mesh.material.vertexColors && mesh.material.fog).toBe(true);
      expect(mesh.material.customProgramCacheKey()).toContain("grade");
      expect(mesh.material.map).toBeNull();
      triangles += g.index!.count / 3;
      bytes += vertices.array.byteLength + colour.array.byteLength + g.index!.array.byteLength;
      const positions = vertices.array;
      for (const { p: [x, y, z] } of frames) {
        if (z < g.boundingBox!.min.z - 10 || z > g.boundingBox!.max.z + 10) continue;
        for (let i = 0; i < positions.length; i += 3) {
          if (Math.abs(positions[i + 2] - z) > 10) continue;
          minDistance = Math.min(minDistance, Math.hypot(positions[i] - x, positions[i + 1] - y, positions[i + 2] - z));
        }
      }
    }
    expect(minDistance).toBeGreaterThan(6);
    expect(triangles).toBeLessThan(100_000);
    expect(bytes).toBeLessThan(2_000_000);
  });
});
