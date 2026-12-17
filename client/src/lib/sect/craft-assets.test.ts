import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const base = "public/sect/full/";
const { chunks } = JSON.parse(readFileSync(base + "manifest.json", "utf8")) as {
  chunks: { id: string; files: string[]; filesLow: string[]; bytes: number; bytesLow: number }[];
};
const hasLfs = statSync(base + "gate.glb.gz").size > 1024;

// The regular manifest tests also work on CI checkouts which only have LFS pointers.
describe.skipIf(!hasLfs)("Blender inlays, trees and rock", () => {
  it.each(chunks)("ships matching coloured geometry in both tiers of $id", (area) => {
    const tiers = [area.files, area.filesLow].map((files, tier) => {
      const name = files.find(f => f.endsWith(area.id + ".glb.gz"))!;
      const glb = gunzipSync(readFileSync(base + name));
      expect(glb.readUInt32LE(8)).toBe(glb.length);
      const end = 20 + glb.readUInt32LE(12);
      const g = JSON.parse(glb.toString("utf8", 20, end));
      const digest = createHash("sha256");
      const names = [];
      let triangles = 0;
      let packedBytes = 0;
      for (const node of g.nodes) {
        if (!node.name?.startsWith("baked.craft.")) continue;
        names.push(node.name);
        if (node.name === "baked.craft.gate") {
          const sprays = Buffer.from(node.extras.pineSprays, "base64");
          expect(sprays.length % 16).toBe(0);
          expect(sprays.length / 16).toBeGreaterThan(0);
          expect(sprays.length / 16).toBeLessThanOrEqual(16384);
          packedBytes += sprays.length;
          digest.update(sprays);
        }
        expect(node.scale.every((s: number) => s > 0 && Number.isFinite(s))).toBe(true);
        digest.update(JSON.stringify([node.translation, node.scale]));
        const [p] = g.meshes[node.mesh].primitives;
        const material = g.materials[p.material];
        expect(material.extensions.KHR_materials_unlit).toBeDefined();
        expect(material.extras.baked).toBe(true);
        if (node.name.endsWith(".rock")) expect(material.extras.detail).toBe("rock");
        const { POSITION, COLOR_0 } = p.attributes;
        expect(g.accessors[POSITION]).toMatchObject({ normalized: true, componentType: 5122, type: "VEC3" });
        expect(g.accessors[COLOR_0]).toMatchObject({
          normalized: true, componentType: 5121, count: g.accessors[POSITION].count, type: "VEC4",
        });
        triangles += g.accessors[p.indices].count / 3;
        for (const i of [POSITION, COLOR_0, p.indices]) {
          const stream = g.bufferViews[g.accessors[i].bufferView].extensions.KHR_meshopt_compression;
          const start = end + 8 + stream.byteOffset;
          packedBytes += stream.byteLength;
          expect(start + stream.byteLength).toBeLessThanOrEqual(glb.length);
          digest.update(glb.subarray(start, start + stream.byteLength));
        }
      }
      const prefix = "baked.craft." + area.id;
      expect(names).toEqual([prefix, prefix + ".rock"]);
      expect(triangles).toBeGreaterThan(0);
      // Gate, mirror and mission use the finer escarpment. The gate also
      // streams eight foreground pines with closed clusters and shoot sockets.
      // Mirror adds raked outcrops and a second layer of cliff pines.
      const budget: Record<string, [number, number]> = {
        gate: [332_000, 1_800_000],
        mirror: [125_000, 735_000],
        mission: [79_000, 440_000],
      };
      const [maxTriangles, maxBytes] = budget[area.id] ?? [57_000, 315_000];
      expect(triangles).toBeLessThan(maxTriangles);
      expect(packedBytes).toBeLessThan(maxBytes);
      const bytes = files.reduce((sum, file) => sum + statSync(base + file).size, 0);
      expect(bytes).toBe(tier ? area.bytesLow : area.bytes);
      return digest.digest("hex");
    });
    expect(tiers[0]).toBe(tiers[1]);
  });
});
