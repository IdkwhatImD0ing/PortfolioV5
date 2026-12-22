import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Texture } from "three";
import { describe, expect, it } from "vitest";
import { GardenMesh } from "./garden-mesh";
import { planCut } from "./packed-trim";
import { carveSummit } from "./summit-crag";
import { highlandShadow } from "./summit-shadow";

function finish<T>(steps: Generator<void, T>) {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

function packed() {
  const xyz = Int16Array.from({ length: 36 }, (_, i) => 5000-i*3);
  const uv = Uint16Array.from({ length: 18 }, (_, i) => 6000-i*7);
  const uv1 = Float32Array.from({ length: 18 }, (_, i) => (i+.125)/18);
  const g = new BufferGeometry();
  g.setIndex([0,1,2,3,4,5,6,7,8]);
  g.setAttribute("position", new InterleavedBufferAttribute(new InterleavedBuffer(xyz,4),3,0,true));
  g.setAttribute("uv", new BufferAttribute(uv,2,true));
  g.setAttribute("uv1", new BufferAttribute(uv1,2));
  return g;
}

describe("the upper forest and summit", () => {
  const middle = { vertex: 3, vertices: 3, index: 3, indices: 3 };

  it("can check a packed pair before cutting either and preserves both texture coordinates", () => {
    const g = packed();
    const before = g.clone();
    const apply = finish(planCut(g,middle));
    expect(apply).toBeDefined();
    expect(g.attributes.position.count).toBe(9);
    apply!();
    expect(Array.from(g.index!.array)).toEqual([0,1,2,3,4,5]);
    for (const [name,a] of Object.entries(g.attributes)) {
      expect(a.count).toBe(6);
      expect(a.normalized).toBe(before.attributes[name].normalized);
      for (let i=0; i<6; ++i) {
        const j = i<3 ? i : i+3;
        for (let k=0; k<a.itemSize; ++k) {
          expect(a.getComponent(i,k)).toBe(before.attributes[name].getComponent(j,k));
        }
      }
    }
  });

  it("keeps both pieces intact if the trimmed span shares a vertex", () => {
    for (const [i,k] of [[4,7],[0,4]]) {
      const g = packed();
      g.index!.setX(i,k);
      expect(finish(planCut(g,middle))).toBeUndefined();
      expect(g.index!.count).toBe(9);
      expect(g.attributes.position.count).toBe(9);
    }
  });

  it.each([false,true])("keeps new shelves clear of the walk and pavilion (low %s)", low => {
    const stone = new GardenMesh(), wood = new GardenMesh(), tips = new GardenMesh(new Texture());
    finish(carveSummit(stone,wood,tips,low));
    let highest = 0, farthest = 0, overhang = -Infinity;
    for (const batch of [stone,wood,tips]) {
      const mesh = finish(batch.build("summit", { value: 0 }, low));
      const { index, attributes: { position: p } } = mesh!.geometry;
      expect(index!.array.every(i=>i<p.count)).toBe(true);
      expect(p.array.every(Number.isFinite)).toBe(true);
      if (batch===stone) {
        const masks = mesh!.geometry.attributes.garden;
        const before = masks.clone();
        finish(highlandShadow(mesh!.geometry));
        let exposed = 0, screened = 0, twilight = 0;
        let preserved = true;
        for (let i=0; i<masks.count; ++i) {
          preserved &&= before.getX(i)===masks.getX(i);
          const light = masks.getY(i);
          if (light<.05) ++screened;
          else if (light>.9) ++exposed;
          else ++twilight;
        }
        expect(preserved).toBe(true);
        expect(screened).toBeGreaterThan(400);
        expect(exposed).toBeGreaterThan(400);
        expect(twilight).toBeGreaterThan(400);
      }
      for (let i=0; i<p.count; ++i) {
        const x = p.getX(i), z = p.getZ(i)+1500, y = p.getY(i);
        if (x>110) {
          farthest = Math.max(farthest,y);
          continue;
        }
        highest = Math.max(highest,y);
        const turn = Math.atan2(x,z)*180/Math.PI;
        if (turn>42 && turn<54 && y>306) {
          overhang = Math.max(overhang,Math.hypot(x,z)-.849*(318-y));
        }
      }
    }
    expect(highest).toBeGreaterThan(313);
    expect(highest).toBeLessThan(319.6);
    expect(overhang).toBeLessThan(41.63);
    expect(farthest).toBeGreaterThan(408);
    expect(farthest).toBeLessThan(419);
  });
});
