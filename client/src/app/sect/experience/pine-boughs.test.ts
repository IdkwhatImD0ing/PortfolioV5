import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshBasicMaterial, ShaderLib, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { parseVeg, VEG_FLAG } from "@/lib/sect/veg";
import { addPineBoughsSliced, markModeledPines } from "./pine-boughs";
import { disposeObjects } from "./prepare";

const base = "public/sect/full/";
const clock = { value: 0 };

function batch(id: string) {
  const root = new Group();
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(3 * 4000), 3));
  const m = new Mesh(g, new MeshBasicMaterial({ name: "trees.needle." + id }));
  m.position.set(27, 71, -170);
  root.add(m);
  root.updateMatrixWorld(true);
  return root;
}

describe("streamed pine boughs", () => {
  it("skips missing tree files, leafy shrubs and the backdrop", async () => {
    expect(await addPineBoughsSliced([new Group()], "library", clock, false)).toBeUndefined();
    expect(await addPineBoughsSliced([batch("leaf.abode")], "abode", clock, false)).toBeUndefined();
    expect(await addPineBoughsSliced([batch("global")], "global", clock, false)).toBeUndefined();
  });

  it("lets the streamer discard an interrupted grove with no partially attached meshes", async () => {
    const group = batch("library");
    const controller = new AbortController();
    let pauses = 0;
    const result = await addPineBoughsSliced([group], "library", clock, false, {
      budgetMs: 0, signal: controller.signal, pause: async () => { if (++pauses === 5) controller.abort(); },
    });
    expect(result).toBeUndefined();
    expect(pauses).toBe(5);
    expect(group.children).toHaveLength(1);
    expect(group.userData.replacedPines).toBeUndefined();
    let freed = 0;
    (group.children[0] as Mesh).geometry.addEventListener("dispose", () => { freed++; });
    disposeObjects([group]);
    expect(freed).toBe(1);
  });

  it("adds one set of sprays in world space, with a stable wind clock", async () => {
    const group = batch("mirror");
    const m = (await addPineBoughsSliced([group], "mirror", clock, false))!;
    expect(group.children).toHaveLength(2);
    const g = m.geometry;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.x).toBeGreaterThan(25);
    expect(g.boundingBox!.max.y).toBeGreaterThan(71.5);
    expect(g.boundingBox!.max.z).toBeLessThan(-168);
    const shader = { ...ShaderLib.basic, uniforms: {} } as Parameters<typeof m.material.onBeforeCompile>[0];
    m.material.onBeforeCompile(shader, {} as WebGLRenderer);
    expect(shader.uniforms.uNeedleTime).toBe(clock);
    expect(shader.vertexShader).toContain("sectGust(");
    const other = (await addPineBoughsSliced([batch("mirror")], "mirror", clock, false, { budgetMs: 0, pause: async () => {} }))!;
    expect(g.attributes.position.array).toEqual(other.geometry.attributes.position.array);
    expect(other.material.map).not.toBe(m.material.map);
  });

  it.each([true, false])("thins just the green six-face shoots in the cliff material, low=%s", async (low) => {
    const group = batch("gate");
    const pos = [0,0,0, .5,0,-.3, .5,.4,0, .5,0,.3, 1,0,0];
    const points = new Float32Array([...pos, ...pos]);
    const leaf = [0,1,2, 2,1,3, 2,3,0, 1,0,4, 4,0,3, 4,3,1];
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(points, 3));
    g.setAttribute("color", new BufferAttribute(new Uint8Array([
      ...Array(5).fill([24, 56, 12]).flat(), ...Array(5).fill([44, 23, 9]).flat(),
    ]), 3, true));
    g.setIndex([...leaf, ...leaf.map(i => i + 5)]);
    const cliff = new Mesh(g, new MeshBasicMaterial({ name: "baked.craft.gate.rock" }));
    cliff.position.set(46, 43, -38);
    group.add(cliff);
    group.updateMatrixWorld(true);
    const tips = (await addPineBoughsSliced([group], "gate", clock, low))!;
    expect(points[7]).toBeLessThan(.25);
    expect(points[12]).toBe(1);
    expect(points.slice(15)).toEqual(new Float32Array(pos));
    expect(tips.geometry.attributes.position.getX(0)).toBeGreaterThan(45);
  });

  it.each([true, false])("keeps both library batches finite and bounded at low=%s", async (low) => {
    const group = batch("library");
    const m = (await addPineBoughsSliced([group], "library", clock, low))!;
    const wood = group.getObjectByName("library.boughs") as Mesh;
    expect(group.children).toHaveLength(3);
    expect(m.geometry.index!.count / 6).toBeLessThanOrEqual(low ? 1950 : 6600);
    for (const g of [m.geometry, wood.geometry]) {
      expect(g.index!.array).toBeInstanceOf(Uint16Array);
      expect(g.index!.array.every(i => i < g.attributes.position.count)).toBe(true);
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.color.count).toBe(g.attributes.position.count);
    }
    let freed = 0;
    m.material.map!.addEventListener("dispose", () => { freed++; });
    wood.geometry.addEventListener("dispose", () => { freed++; });
    m.geometry.addEventListener("dispose", () => { freed++; });
    disposeObjects([group]);
    expect(freed).toBe(3);
  });

  // Only the position/index streams are needed. Check both asset tiers
  // and the far shell cache without decoding the atlas or using WebGL.
  describe.each([
    { id: "abode", ranges: [
      288,324,342,378,396,414,432,450,504,522,540,558,612,666,684,702,720,738,756,774,
    ] },
    { id: "summit", ranges: [72] },
    { id: "library", ranges: [
      ...Array.from({length:21},(_,i)=>49320+18*i),
      ...Array.from({length:25},(_,i)=>70128+18*i),
      ...Array.from({length:21},(_,i)=>76644+18*i),77202,77220,
    ] },
    { id: "gate", ranges: [51084, 51102, 51120, 51138, 51174, 51192, 51228, 51246, 51264, 51282,
      55206, 55224, 55242, 55260, 55278, 55836, 55854, 56286, 56304] },
  ])("replacing sprites in $id", ({ id, ranges }) => {
    const file = id + "_trees.glb.gz";
    it.skipIf(statSync(base + file).size < 1024).each(["", "low/"])("keeps the adjacent sprites in %s", async (tier) => {
      await MeshoptDecoder.ready;
      const glb = gunzipSync(readFileSync(base + tier + file));
      const end = 20 + glb.readUInt32LE(12);
      const data = JSON.parse(glb.toString("utf8", 20, end));
      const node = data.nodes.find((n: { name: string }) => n.name === "trees.cards." + id);
      const part = data.meshes[node.mesh].primitives[0];
      function decode(a: number) {
        const view = data.accessors[a];
        const c = data.bufferViews[view.bufferView].extensions.KHR_meshopt_compression;
        const source = glb.subarray(end + 8 + c.byteOffset, end + 8 + c.byteOffset + c.byteLength);
        const dest = new Uint8Array(c.count * c.byteStride);
        MeshoptDecoder.decodeGltfBuffer(dest, c.count, c.byteStride, source, c.mode);
        return dest.slice(view.byteOffset, view.byteOffset + view.count * c.byteStride).buffer;
      }
      const g = new BufferGeometry();
      const pos = new InterleavedBuffer(new Int16Array(decode(part.attributes.POSITION)), 4);
      const Index = data.accessors[part.indices].componentType === 5125 ? Uint32Array : Uint16Array;
      const idx = new Index(decode(part.indices));
      const saved = idx.slice();
      g.setAttribute("position", new InterleavedBufferAttribute(pos, 3, 0, true));
      g.setIndex(new BufferAttribute(idx, 1));
      const root = new Group();
      const cards = new Mesh(g, new MeshBasicMaterial({ name: "trees.cards." + id }));
      cards.position.fromArray(node.translation);
      cards.scale.fromArray(node.scale);
      root.add(cards);
      root.updateMatrixWorld(true);
      expect(await addPineBoughsSliced([root], id, clock, !!tier)).toBeDefined();
      expect(root.getObjectByName(id + ".boughs")).toBeDefined();
      expect(root.userData.replacedPines).toBe(id);
      for (const first of ranges) expect(new Set(idx.slice(first, first + 18))).toEqual(new Set([first / 1.5]));
      expect(idx.every((x, i) => ranges.some(first => i >= first && i < first + 18) || saved[i] === x)).toBe(true);
      idx.set(saved);
      const other = new Group();
      other.add(cards);
      cards.position.x += 1;
      other.updateMatrixWorld(true);
      expect(await addPineBoughsSliced([other], id, clock, !!tier)).toBeUndefined();
      expect(other.userData.replacedPines).toBeUndefined();
      expect(idx.every((x, i) => saved[i] === x)).toBe(true);
    });

    const shell = base + "veg/" + id + ".veg";
    it.skipIf(statSync(shell).size < 1024)("excludes only the matching modeled trees from distant shells", () => {
      const data = parseVeg(new Uint8Array(readFileSync(shell)).buffer);
      const original = data.flags.slice();
      markModeledPines(data, id);
      const changed = data.flags.filter((v, i) => original[i] !== v);
      expect(changed).toHaveLength(ranges.length);
      expect(changed.every(v => v === VEG_FLAG.mesh)).toBe(true);
      const next = data.flags.slice();
      markModeledPines(data, id);
      expect(data.flags).toEqual(next);
    });
  });
});
