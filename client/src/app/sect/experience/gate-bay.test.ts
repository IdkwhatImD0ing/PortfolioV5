import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import {
  Box3, BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute,
  Mesh, MeshBasicMaterial, Texture, Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { addGateBay, getGateBayGeometry } from "./gate-bay";
import {
  GATE_BAY_RETIRED, GATE_PENDANTS, GATE_RIB_COUNT, GATE_SHADE, GATE_SHADE_Z, gateSilkDaylight, gateSilkTransmission,
} from "./gate-bay-geometry";
import { gateCollarMatrices, getGateCollarGeometry } from "./gate-collar-geometry";
import { disposeObjects } from "./prepare";

const base = "public/sect/full/";

async function craft(tier: string) {
  await MeshoptDecoder.ready;
  const raw = gunzipSync(readFileSync(base + tier + "gate.glb.gz"));
  const end = 20 + raw.readUInt32LE(12);
  const glb = JSON.parse(raw.toString("utf8", 20, end));
  const node = glb.nodes.find((n: { name: string }) => n.name === "baked.craft.gate");
  const part = glb.meshes[node.mesh].primitives[0];
  function decode(accessor: number) {
    const view = glb.bufferViews[glb.accessors[accessor].bufferView];
    const c = view.extensions.KHR_meshopt_compression;
    const src = raw.subarray(end + 8 + c.byteOffset, end + 8 + c.byteOffset + c.byteLength);
    const dest = new Uint8Array(c.count * c.byteStride);
    MeshoptDecoder.decodeGltfBuffer(dest, c.count, c.byteStride, src, c.mode);
    return dest.buffer;
  }
  const g = new BufferGeometry();
  const pos = new InterleavedBuffer(new Int16Array(decode(part.attributes.POSITION)), 4);
  g.setAttribute("position", new InterleavedBufferAttribute(pos, 3, 0, true));
  g.setIndex(new BufferAttribute(new Uint32Array(decode(part.indices)), 1));
  const mesh = new Mesh(g, new MeshBasicMaterial({ name: node.name }));
  mesh.position.fromArray(node.translation);
  mesh.scale.fromArray(node.scale);
  mesh.userData = node.extras;
  return mesh;
}

describe("painted lintels and silk lamps", () => {
  it("filters the 24 bamboo ribs and six stays on the actual source mesh", () => {
    const g = getGateBayGeometry(false), { bay, position } = g.attributes;
    const ix = g.index!.array;
    const u = new Set<number>(), v = new Set<number>();
    const actual = new Map<number, number>();
    const p = new Vector3(), a = new Vector3(), b = new Vector3();
    let area = 0, transmitted = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const r = ix[i], s = ix[i+1], t = ix[i+2];
      if (bay.getZ(r) !== 2) continue;
      p.fromBufferAttribute(position, r);
      a.fromBufferAttribute(position, s).sub(p);
      b.fromBufferAttribute(position, t).sub(p);
      const patch = a.cross(b).length()*.5;
      area += patch;
      for (const id of [r,s,t]) {
        const x = bay.getX(id), y = bay.getY(id);
        const flux = gateSilkTransmission(x,y);
        u.add(x); v.add(y);
        if (y === .5 && x < 1) actual.set(x, flux);
        transmitted += patch*flux/3;
      }
    }
    expect(u.size-1).toBe(GATE_SHADE.ribs*4);
    expect(v.size-1).toBe(GATE_SHADE.hoops/2);
    expect([...actual.values()].filter(f => f < .9)).toHaveLength(GATE_SHADE.ribs);
    expect([...actual.values()].filter(f => f < .73)).toHaveLength(GATE_SHADE.stays);
    expect(gateSilkTransmission(0,.5)).toBeCloseTo(gateSilkTransmission(1,.5),6);
    expect(area).toBeCloseTo(11.397,2);
    expect(transmitted / area).toBeCloseTo(.471,2);
  });

  it("keeps the lamp profile out of the sun mask and casts a warmer folded edge", () => {
    const clear = .5/GATE_RIB_COUNT;
    const middle = gateSilkDaylight(clear,.5);
    expect(gateSilkDaylight(clear,.25)).toEqual(middle);
    expect(gateSilkTransmission(clear,.25)).toBeLessThan(gateSilkTransmission(clear,.5)*.7);
    const hem = gateSilkDaylight(clear,0);
    const rib = gateSilkDaylight(1/GATE_RIB_COUNT,.5);
    const stay = gateSilkDaylight(0,.5);
    expect(gateSilkDaylight(1,.5)).toEqual(stay);
    for (let c=0; c<3; c++) {
      expect(hem[c]).toBeGreaterThan(0);
      expect(hem[c]).toBeLessThan(middle[c]);
      expect(stay[c]).toBeLessThan(rib[c]);
      expect(rib[c]).toBeLessThan(middle[c]);
      expect(middle[c]).toBeLessThan(1);
    }
    expect(hem[0]/hem[1]).toBeGreaterThan(middle[0]/middle[1]);
  });

  it("shares the collar instance transforms and linear paint with the light bake", () => {
    for (const upper of [true,false]) {
      const g = getGateCollarGeometry(upper);
      expect(gateCollarMatrices(upper)).toHaveLength(6);
      const {position, normal, bay, color} = g.attributes;
      expect([normal.count,bay.count,color.count]).toEqual(Array(3).fill(position.count));
      const n = new Vector3(), p = new Vector3();
      let error = 0, least = 1;
      for (let i = 0; i < normal.count; i++) {
        n.fromBufferAttribute(normal, i);
        p.fromBufferAttribute(position, i); p.y = 0;
        error = Math.max(error, Math.abs(n.lengthSq()-1));
        least = Math.min(least,n.dot(p));
      }
      expect(error).toBeLessThan(.00001);
      expect(least).toBeGreaterThan(0);
    }
  });

  it("keeps the light bake's rail stations aligned with the removable sleeves and panel charts", () => {
    const rails = new Set<number>();
    getGateBayGeometry(true, rails);
    expect(rails.size).toBe(0);
    const g = getGateBayGeometry(false, rails);
    const { position, normal, color, bay } = g.attributes;
    const ix = g.index!.array;
    const firstStation = 49_864;
    expect(ix).toBeInstanceOf(Uint16Array);
    expect([position.count, ix.length/3, rails.size]).toEqual([61_804, 93_572, 15_236]);
    expect(g.userData.cornerSleeves).toEqual([
      [19656,22164], [63462,65970], [107268,109776], [151074,153582],
    ]);
    const used = new Set<number>();
    const a = new Vector3(), b = new Vector3();
    let bad = 0, front = 0;
    for (let i = 0; i < ix.length; i += 3) {
      const r = ix[i], s = ix[i+1], t = ix[i+2];
      if (Math.max(r, s, t) < firstStation) continue;
      if (ix[i+3] !== r || ix[i+4] !== t) bad++;
      for (const [u, v] of [[r,s], [ix[i+5],t]]) {
        used.add(u); used.add(v);
        if (!rails.has(u) || !rails.has(v) || ![0,1,5].includes(bay.getZ(u))) bad++;
        for (const attr of [normal, color]) {
          if (!a.fromBufferAttribute(attr,u).equals(b.fromBufferAttribute(attr,v))) bad++;
        }
        a.fromBufferAttribute(position,u);
        b.fromBufferAttribute(position,v);
        if (a.z + b.z >= 24 && Math.abs(a.z-b.z) < .15) front = Math.max(front, a.distanceTo(b));
      }
      i += 3;
    }
    expect(bad).toBe(0);
    expect(used.size).toBe(rails.size);
    expect(front).toBeGreaterThan(.3);
    expect(front).toBeLessThan(.36);
  });

  it.each([false, true])("fits all four luminous centres to the gate lanterns on low=%s", low => {
    const g = getGateBayGeometry(low);
    const { bay, position, normal, color } = g.attributes;
    const ix = g.index!.array;
    // High adds 20,196 rail triangles to the original 73,376 so recessed
    // ends cannot shadow the entire span. The mesh still fits 16-bit indices.
    expect(ix.length / 3).toBeLessThan(low ? 22_000 : 94_000);
    expect([bay.count, normal.count, color.count]).toEqual([position.count, position.count, position.count]);
    expect([bay, position, normal, color].every(a => a.array.every(Number.isFinite))).toBe(true);
    const bulbs = GATE_PENDANTS.map(() => new Box3());
    const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3();
    let bad = 0, ribs = 0;
    for (let i = 0; i < position.count; i++) {
      if (bay.getZ(i) !== 2) continue;
      p.fromBufferAttribute(position, i);
      const bulb = GATE_PENDANTS.findIndex(([x]) => Math.abs(p.x - x) < .6);
      bulbs[bulb].expandByPoint(p);
      if (Math.abs(bay.getY(i) - .5) < .001 && bay.getX(i) < 1 &&
          Math.abs(bay.getX(i) * GATE_RIB_COUNT - Math.round(bay.getX(i) * GATE_RIB_COUNT)) < .001) ribs++;
    }
    expect(ribs).toBe(4 * GATE_RIB_COUNT);
    for (let i = 0; i < bulbs.length; i++) {
      const [x, y, scale] = GATE_PENDANTS[i];
      expect(bulbs[i].getCenter(p).distanceTo(new Vector3(x, y - 1.29 * scale, GATE_SHADE_Z))).toBeLessThan(.00001);
    }
    for (let i = 0; i < ix.length; i += 3) {
      const r = ix[i], s = ix[i+1], t = ix[i+2];
      p.fromBufferAttribute(position, r);
      a.fromBufferAttribute(position, s).sub(p);
      b.fromBufferAttribute(position, t).sub(p);
      n.fromBufferAttribute(normal, r).add(p.fromBufferAttribute(normal, s)).add(p.fromBufferAttribute(normal, t));
      if (!(a.cross(b).dot(n) > 0) || bay.getZ(r) !== bay.getZ(s) || bay.getZ(s) !== bay.getZ(t)) bad++;
    }
    expect(bad).toBe(0);
  });

  it.skipIf(statSync(base + "gate.glb.gz").size < 1024).each(["", "low/"])(
    "replaces only the measured inlays and lamps in %s, and frees the paint texture", async tier => {
      const source = await craft(tier);
      const root = new Group();
      root.add(source);
      const g = source.geometry;
      const raw = g.index!.array;
      // Exercise both the untouched craft stream and the shorter pine mesh.
      const offset = tier ? 8 * (2436 + 242 * 180) : 0;
      const ix = raw.subarray(offset);
      g.setIndex(new BufferAttribute(ix, 1));
      const first = GATE_BAY_RETIRED[0][2] - offset;
      const saved = ix[first];
      ix[first] = 0;
      addGateBay(root, !!tier);
      expect(root.children.length).toBe(1);
      ix[first] = saved;
      const before = ix.slice();
      addGateBay(root, !!tier);
      expect(root.children.length).toBe(2);
      const after = g.index!.array;
      let j = 0;
      for (let i = 0; i < ix.length; i++) {
        if (GATE_BAY_RETIRED.some(([, , start, end]) => i+offset >= start && i+offset < end)) continue;
        if (after[j++] !== before[i]) throw new Error("Changed an unrelated gate triangle");
      }
      expect(j).toBe(after.length);
      const mat = (root.children[1] as Mesh).material;
      const paint = Object.values(mat).find(t => t instanceof Texture)!;
      let disposed = 0;
      paint.addEventListener("dispose", () => { disposed++; });
      disposeObjects([root]);
      expect(disposed).toBe(1);
    },
  );

  it.each(["gate-beams.webp", "gate-beams-low.webp"])("tracks regenerated paint on %s", file => {
    const bytes = readFileSync("public/sect/fx/" + file);
    const script = readFileSync("src/app/sect/experience/gate-bay.ts", "utf8");
    const rev = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    expect(script).toContain(file + "?v=" + rev);
  });
});
