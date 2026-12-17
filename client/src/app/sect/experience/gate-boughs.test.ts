import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  BufferAttribute, BufferGeometry, Group, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute,
  Matrix4, Mesh, MeshBasicMaterial, Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { bridgeGrove, pruneBridgeGrove } from "./bridge-grove";
import { gateBoughs, gatePlumes, shapeGateBough } from "./gate-boughs";
import { fernBudget, ledgeFerns } from "./ledge-ferns";

const base = "public/sect/full/";

describe("alpine crowns", () => {
  it("compacts the two instanced layers together without moving adjacent plants", () => {
    const group = new Group();
    const matrix = new Matrix4();
    for (const name of ["trees.mesh.gate", "trees.needle.leaf.gate", "other"]) {
      const mesh = new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial({ name }), 4);
      for (const [i, x] of [15, 45.18, 46.78, 65].entries()) mesh.setMatrixAt(i, matrix.makeTranslation(x, 41, -20.7));
      group.add(mesh);
    }
    pruneBridgeGrove(group);
    expect(group.userData.bridgeGrove).toBe(true);
    expect(group.children.map(m => (m as InstancedMesh).count)).toEqual([2, 2, 4]);
    for (const m of group.children.slice(0, 2) as InstancedMesh[]) {
      m.getMatrixAt(1, matrix);
      expect(matrix.elements[12]).toBe(65);
    }
  });

  it.each([false, true])("keeps the grove and the cliff plants in budget at low=%s", low => {
    for (const id of ["gate", "mirror", "bridge"]) {
      let n = 0;
      const shoot = () => { n++; };
      const roots: Vector3[] = [];
      const limb = (path: Vector3[]) => roots.push(path[0]);
      const growth = id === "bridge" ? bridgeGrove(low, limb, shoot) : ledgeFerns(id, low, limb, shoot);
      expect([...growth].length).toBeGreaterThan(0);
      expect(roots.every(p => Number.isFinite(p.length()))).toBe(true);
      expect(n).toBeLessThanOrEqual(id === "bridge" ? (low ? 1260 : 4200) : fernBudget(id, low));
    }
  });

  it("extends the eastern leader while keeping its socket at the trunk", () => {
    const root = new Vector3(37.6, 43.4, 37.6), out = new Vector3(42.4, 44.2, 41.9);
    shapeGateBough(root);
    shapeGateBough(out);
    expect(root.toArray()).toEqual([37.6, 43.4, 37.6]);
    expect(out.x).toBeGreaterThan(44);
    expect(out.y).toBeLessThan(44.2);
  });

  it.skipIf(statSync(base + "gate.glb.gz").size < 1024).each(["", "low/"])(
    "replaces all closed plumes while preserving vegetation beyond the eight trunks in %s", async tier => {
      await MeshoptDecoder.ready;
      const glb = gunzipSync(readFileSync(base + tier + "gate.glb.gz"));
      const end = 20 + glb.readUInt32LE(12);
      const data = JSON.parse(glb.toString("utf8", 20, end));
      const node = data.nodes.find((n: { name: string }) => n.name === "baked.craft.gate");
      const part = data.meshes[node.mesh].primitives[0];
      function decode(a: number) {
        const view = data.accessors[a];
        const c = data.bufferViews[view.bufferView].extensions.KHR_meshopt_compression;
        const src = glb.subarray(end + 8 + c.byteOffset, end + 8 + c.byteOffset + c.byteLength);
        const dest = new Uint8Array(c.count * c.byteStride);
        MeshoptDecoder.decodeGltfBuffer(dest, c.count, c.byteStride, src, c.mode);
        return dest.buffer;
      }
      const geo = new BufferGeometry(), idx = new Uint32Array(decode(part.indices));
      const pos = new InterleavedBuffer(new Int16Array(decode(part.attributes.POSITION)), 4);
      geo.setAttribute("position", new InterleavedBufferAttribute(pos, 3, 0, true));
      geo.setAttribute("color", new BufferAttribute(new Uint8Array(decode(part.attributes.COLOR_0)), 4, true));
      geo.setIndex(new BufferAttribute(idx, 1));
      const mesh = new Mesh(geo);
      mesh.position.fromArray(node.translation);
      mesh.scale.fromArray(node.scale);
      mesh.updateMatrixWorld(true);
      expect(gatePlumes(mesh)).toBeUndefined();
      mesh.userData = node.extras;
      const pattern = gatePlumes(mesh)!;
      expect(pattern.starts).toHaveLength(242);
      for (const order of pattern.orders) expect(new Set(order).size).toBe(408);
      const tail = idx.slice(8 * 64368), saved = idx[0];
      idx[0] = 9;
      expect(gatePlumes(mesh)).toBeUndefined();
      idx[0] = saved;
      let sprays = 0;
      const wood: number[] = [], color: number[] = [], faces: number[] = [];
      // Simulate the collars sharing the wood buffer. A trunk triangle
      // must never reach into one of these intervening blocks.
      const collars = new Set<number>();
      function collar() {
        for (let i = 0; i < 18; i++) {
          collars.add(wood.length / 3);
          wood.push(0, 0, 0);
          color.push(0, 0, 0);
        }
      }
      const growth = gateBoughs(mesh, pattern, !!tier, wood, color, faces, collar, () => { sprays++; });
      expect([...growth].length).toBeGreaterThan(8);
      expect(sprays).toBe(1936 * (tier ? 3 : 9) + (tier ? 56 : 140));
      expect(wood.every(Number.isFinite)).toBe(true);
      expect(color.length).toBe(wood.length);
      expect(faces.every(i => i >= 0 && i < wood.length / 3 && !collars.has(i))).toBe(true);
      expect(geo.index!.count).toBe(idx.length - 8 * (2436 + 242 * 180));
      const offset = geo.index!.count - tail.length;
      expect(tail.every((v, i) => v === idx[i + offset])).toBe(true);
    });
});
