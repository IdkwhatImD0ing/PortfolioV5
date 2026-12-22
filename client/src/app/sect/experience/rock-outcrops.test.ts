import { Group, Mesh, Triangle, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import bridges from "@/lib/sect/bridge-paths.json";
import { addOutcrops } from "./rock-outcrops";

function cliffs(id: string, low = false) {
  const root = new Group(), rock = new Mesh();
  rock.name = low ? `baked.craft.${id}.rock` : `bakedcraft${id}rock`;
  root.add(rock);
  const ledges = addOutcrops([new Group(), root], id, low)!;
  expect(ledges.material).toBe(rock.material);
  expect(root.children).toHaveLength(2);
  return ledges.geometry;
}

describe("Approach outcrops", () => {
  it("ignores proxies, absent materials and unrelated chunks", () => {
    const root = new Group();
    const rock = new Mesh();
    rock.name = "bakedcraftarenarock";
    root.add(rock);
    for (const id of ["global", "gate", "mirror", "forge", "library", "arena"]) {
      expect(addOutcrops([root], id, false)).toBeUndefined();
    }
    expect(root.children).toHaveLength(1);
  });

  it.each(["gate", "mirror", "forge", "library"])("borrows the %s rock shader for one indexed, repeatable batch", (id) => {
    const g = cliffs(id), low = cliffs(id, true);
    for (const mesh of [g, low]) {
      const p = mesh.getAttribute("position"), c = mesh.getAttribute("color");
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(c.count).toBe(p.count);
      expect(c.itemSize).toBe(4);
      expect(c.array.every(x => x >= 0 && x <= 1)).toBe(true);
      expect(mesh.index!.array.every(i => i < p.count)).toBe(true);
      expect(mesh.index!.array).toBeInstanceOf(Uint16Array);
    }
    const limit = id === "library" || id === "forge" ? 15_000 : id === "gate" ? 52_000 : 36_000;
    expect(g.index!.count / 3).toBeLessThan(limit);
    if (id === "library") {
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeLessThan(164.5);
    }
    expect(low.index!.count).toBeLessThan(.72 * g.index!.count);
    const repeat = cliffs(id).getAttribute("position").array;
    expect(g.getAttribute("position").array.every((x, i) => x === repeat[i])).toBe(true);
  });

  it.each([false, true])("keeps vegetation contacts on the fractured surface (low=%s)", low => {
    const contacts = {
      gate: [[-20.3,40.22,52.2], [-13.35,36.49,49.24], [16.3,40.22,48.45], [30,35.5,51.39]],
      mirror: [[-92.7,73.03,-120.18], [-79.8,71.05,-133.67], [-56,69.8,-132.94], [-52,65.5,-130.58]],
    };
    const nearest = new Vector3(), tri = new Triangle();
    for (const [id, roots] of Object.entries(contacts)) {
      const g = cliffs(id, low), p = g.getAttribute("position"), ix = g.index!.array;
      for (const root of roots) {
        const v = new Vector3().fromArray(root);
        let distance = Infinity;
        for (let i = 0; i < ix.length; i += 3) {
          tri.a.fromBufferAttribute(p, ix[i]);
          tri.b.fromBufferAttribute(p, ix[i + 1]);
          tri.c.fromBufferAttribute(p, ix[i + 2]);
          distance = Math.min(distance, tri.closestPointToPoint(v, nearest).distanceToSquared(v));
        }
        expect(Math.sqrt(distance)).toBeLessThan(.01);
      }
    }
  });

  it.each([false, true])("leaves both flights of steps open (low=%s)", low => {
    const gate = cliffs("gate", low).getAttribute("position");
    let edge = Infinity;
    for (let i = 0; i < gate.count; i++) {
      if (gate.getZ(i) > 0) edge = Math.min(edge, Math.abs(gate.getX(i)));
    }
    expect(edge).toBeGreaterThan(10.6);

    const stations = bridges.gate.paths[0].slice(-18).map(p => new Vector3().fromArray(p).multiplyScalar(.01));
    const mirror = cliffs("mirror", low).getAttribute("position");
    const point = new Vector3();
    let clearance = Infinity;
    for (let i = 0; i < mirror.count; i++) {
      point.fromBufferAttribute(mirror, i);
      for (const p of stations) clearance = Math.min(clearance, point.distanceToSquared(p));
    }
    expect(Math.sqrt(clearance)).toBeGreaterThan(3);
  });
});
