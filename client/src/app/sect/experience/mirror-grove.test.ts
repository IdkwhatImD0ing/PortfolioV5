import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { type InstancedMesh, type Mesh, type Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import paths from "@/lib/sect/bridge-paths.json";
import { mirrorBudget, mirrorTrees, pruneMirrorGrove } from "./mirror-grove";
import { addPineBoughsSliced } from "./pine-boughs";

const asset = (low: boolean) => "public/sect/full/" + (low ? "low/" : "") + "mirror_trees.glb.gz";

// Let the real loader expand the instancing extensions. Drop only the
// image references in this in-memory copy for the headless test.
async function grove(low: boolean) {
  const data = gunzipSync(readFileSync(asset(low)));
  const length = data.readUInt32LE(12);
  const json = JSON.parse(data.toString("utf8", 20, length + 20));
  json.materials = json.materials.map(({ name }: { name: string }) => ({ name }));
  delete json.images;
  delete json.textures;
  data.write(JSON.stringify(json).padEnd(length), 20, length);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.parseAsync(new Uint8Array(data).buffer, "")).scene;
}

function inventory(root: Object3D) {
  let instances = 0, triangles = 0;
  root.traverse(o => {
    const m = o as InstancedMesh;
    if (!m.isMesh) return;
    if (m.isInstancedMesh) instances += m.count;
    triangles += (m.isInstancedMesh ? m.count : 1) * (m.geometry.index?.count ?? 0) / 3;
  });
  return { instances, triangles };
}

describe.each([false, true])("mirror banks, low=%s", low => {
  const test = it.skipIf(statSync(asset(low)).size < 1024);
  test("replaces matching shells and feet in the existing batches below the crossing", async () => {
    const root = await grove(low);
    const before = inventory(root);
    pruneMirrorGrove(root);
    pruneMirrorGrove(root);
    const trees = mirrorTrees([root]);
    expect(trees).toHaveLength(39);
    expect(trees.some(t => t.foot.distanceTo(new Vector3(-70.25, 31.67, -98.18)) < .03)).toBe(true);
    expect(trees.some(t => t.foot.distanceTo(new Vector3(-43.3, 32.67, -119.91)) < .03)).toBe(true);
    expect(trees.some(t => t.foot.distanceTo(new Vector3(-70.9, 32.11, -101.66)) < .03)).toBe(true);
    const after = inventory(root);
    expect(before.instances - after.instances).toBe(2 * 23);
    // Isolate the generated bank from other shoots on the mirror massif.
    root.clear();
    const shoots = (await addPineBoughsSliced([root], "mirror", { value: 0 }, low))!;
    const wood = root.getObjectByName("mirror.boughs") as Mesh;
    expect(root.children).toHaveLength(2);
    expect(shoots.geometry.index!.count).toBe(6 * mirrorBudget(trees, low));
    expect(shoots.geometry.index!.count / 6).toBe(low ? 3042 : 10140);
    // The surveyed bridge paths use centimetres. Leave room below the
    // lowest point of the deck for its trim and the moving needle tips.
    const decks = [...paths.gate.paths, ...paths.mirror.paths].flat()
      .filter(([x, , z]) => x < -2200 && z > -14600 && z < -6600);
    const clearance = Math.min(...decks.map(([, y]) => y / 100)) - 2;
    let triangles = 0;
    for (const { geometry } of [wood, shoots]) {
      const count = geometry.getAttribute("position").count;
      expect(geometry.index!.array.every(i => i < count)).toBe(true);
      triangles += geometry.index!.count / 3;
      geometry.computeBoundingBox();
      expect(geometry.boundingBox!.max.y).toBeLessThan(clearance);
      expect(geometry.boundingBox!.min.y).toBeGreaterThan(10);
    }
    expect(triangles).toBeLessThan(before.triangles - after.triangles);
    expect(triangles).toBeLessThan(low ? 24000 : 47000);
  });

  test("retains both layers when the topology or matching transforms change", async () => {
    const root = await grove(low);
    const pairs = root.children.filter(g => g.name.includes("pinebroadleaf"));
    expect(pairs.length).toBeGreaterThan(0);
    for (let i = 0; i < pairs.length; i++) {
      const leaf = pairs[i].children[1] as InstancedMesh;
      if (i % 2) leaf.geometry.setIndex(null);
      else leaf.position.x += 3;
    }
    const joined = root.children.find(g => g.name === "treesnearmirror")!;
    const solid = joined.children[0] as Mesh;
    if (low) solid.geometry.setIndex(null);
    else solid.position.z += 2;
    const before = inventory(root);
    pruneMirrorGrove(root);
    expect(mirrorTrees([root])).toHaveLength(0);
    expect(inventory(root)).toEqual(before);
  });
});
