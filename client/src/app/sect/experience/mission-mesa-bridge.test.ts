import { statSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { describe, expect, it, vi } from "vitest";
import { joineryFixture } from "./joinery.fixture";
import { mesaBridge } from "./mission-mesa-bridge";

function build() {
  const steps = mesaBridge();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

// Copy only the selected faces into world space. BVH construction may
// reorder indices, so never hand it an original chart.
function section(mesh: Mesh, start: number, faces: number) {
  const v = new Vector3(), p = new Float32Array(9*faces);
  const { index, attributes } = mesh.geometry;
  for (let j=0; j<3*faces; j++) {
    v.fromBufferAttribute(attributes.position,index!.array[start*3+j]);
    v.applyMatrix4(mesh.matrixWorld).toArray(p,3*j);
  }
  const part = new BufferGeometry();
  part.setAttribute("position",new BufferAttribute(p,3));
  part.setIndex(new BufferAttribute(Uint16Array.from({length:3*faces},(_,i) => i),1));
  return part;
}

const source = ["","low/"].every(tier => statSync("public/sect/full/"+tier+"arena.glb.gz").size > 1024);

describe("suspension below the two lantern towers", () => {
  it("keeps the bridge independently removable and inside one bounded draw", () => {
    try {
      vi.stubGlobal("window",{location:{search:"?mesaBridge=0"}});
      expect(build()).toBeUndefined();
      vi.stubGlobal("window",{location:{search:"?mesaShelter=0"}});
      expect(build()!.geometry.index!.count/3).toBeLessThan(4_000);
    } finally {
      vi.unstubAllGlobals();
    }
    const mesh = build()!;
    const g = mesh.geometry, p = g.attributes.position;
    expect(p.count).toBeLessThan(3_700);
    expect(g.index!.count/3).toBeLessThan(6_200);
    expect(g.boundingSphere!.radius).toBeLessThan(67);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array.every(i => i<p.count)).toBe(true);
    expect(mesh.material.vertexColors).toBe(true);
    expect(mesh.matrixAutoUpdate).toBe(false);
    const ix = g.index!.array, edges = new Map<number,number>();
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    let smallest = Infinity;
    for (let i=0; i<ix.length; i+=3) {
      a.fromBufferAttribute(p,ix[i]);
      b.fromBufferAttribute(p,ix[i+1]).sub(a);
      c.fromBufferAttribute(p,ix[i+2]).sub(a);
      smallest = Math.min(smallest,b.cross(c).length()*.5);
      for (let j=0; j<3; j++) {
        const u = ix[i+j], v = ix[i+(j+1)%3];
        const key = Math.min(u,v)*p.count+Math.max(u,v);
        edges.set(key,(edges.get(key) ?? 0)+(u<v ? 1 : -1));
      }
    }
    expect(smallest).toBeGreaterThan(.00001);
    expect(edges.size*2).toBe(ix.length);
    expect(new Set(edges.values())).toEqual(new Set([0]));
  });

  it("restores the two west eaves and seats the finials on both peaks", () => {
    const tree = new MeshBVH(build()!.geometry);
    const ray = new Ray(new Vector3(),new Vector3(0,-1,0));
    const column = (q: number, u: number) => {
      ray.origin.set(-343.03875+.95437658*q-.29860567*u,205,-433.90775+.29860567*q+.95437658*u);
      return tree.raycast(ray,DoubleSide).map(hit => hit.point.y);
    };
    const west = column(-6.4,0);
    expect(Math.max(...west)).toBeCloseTo(179.402+9.737,2);
    // Plate, lintel, skirt / frieze, then upper roof under the gold finial.
    for (const h of [178.702,179.402,182.706,184.223,185.222,187.239]) {
      expect(west.some(y => Math.abs(y-h)<.005)).toBe(true);
    }
    expect(Math.max(...column(-6.4,4.95))).toBeGreaterThan(183.67);
    expect(Math.max(...column(-6.4,3.57))).toBeGreaterThan(185.61);
    const east = Math.max(...column(109.24776+5.2,0));
    expect(east).toBeGreaterThan(198.6);
    expect(east).toBeLessThan(198.8);
  });

  const lamps = [
    ["mission",0,52],["mirror",3584,1792],
  ] as const;
  it.each(lamps)("leaves the original %s lamps clear",async (area,start,count) => {
    if (statSync("public/sect/full/"+area+".glb.gz").size<=1024) return;
    const { root, parts } = await joineryFixture("",area,(_,__,name) => name===area+".baked.A0.glow.lantern");
    root.updateMatrixWorld(true);
    const tree = new MeshBVH(build()!.geometry);
    expect(tree.intersectsGeometry(section(parts[0].mesh,start,count),new Matrix4())).toBe(false);
  });

  it.skipIf(!source).each(["","low/"])("ties into both decks and clears all 156 cross planks, tier %s",async tier => {
    const wood = "arena.baked.A0.c7", metal = "arena.baked.A0.surface.metal.c1";
    const { root, parts } = await joineryFixture(tier,"arena",(_,__,name) => name===wood || name===metal);
    root.updateMatrixWorld(true);
    const deck = parts.find(p => p.mesh.name===wood)!.mesh;
    const rails = parts.find(p => p.mesh.name===metal)!.mesh;
    const tree = new MeshBVH(build()!.geometry);
    const touches = (mesh: Mesh, a: number, n: number) =>
      tree.intersectsGeometry(section(mesh,a,n),new Matrix4());
    // Four chains, four anchoring posts, then the east retaining wall.
    for (let i=0; i<4; i++) {
      expect(touches(rails,40480+560*i,560)).toBe(true);
      expect(touches(deck,25469+12*i,12)).toBe(true);
    }
    expect(touches(deck,22637,72)).toBe(true);
    // Each of the original flat bearers intersects the new suspension.
    for (let i=0; i<74; i++) expect(touches(deck,22709+12*i,12)).toBe(true);
    const ray = new Ray(new Vector3(),new Vector3(0,-1,0));
    let clearance = Infinity;
    for (let i=0; i<156; i++) {
      const plank = section(deck,23597+12*i,12);
      plank.computeBoundingBox();
      const box = plank.boundingBox!;
      const c = box.getCenter(new Vector3());
      // Sample both edges of the 1.9 m footway. The limiting case is
      // the tall riser near the eastern end, just above the first shoe.
      for (const q of [-.325,0,.325]) for (const u of [-.95,0,.95]) {
        ray.origin.set(c.x+.954377*q-.298606*u,205,c.z+.298606*q+.954377*u);
        const hit = tree.raycastFirst(ray,DoubleSide);
        if (hit) clearance = Math.min(clearance,box.max.y-hit.point.y);
      }
    }
    expect(clearance).toBeGreaterThan(.05);
    expect(clearance).toBeLessThan(.09);
  });
});
