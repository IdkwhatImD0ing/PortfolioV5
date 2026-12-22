import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";
import { approachCanopy } from "./abode-canopy";
import { distantGarden } from "./distant-garden";
import { GardenMesh } from "./garden-mesh";

function treeCards() {
  const count = 5225;
  const pos = new BufferAttribute(new Float32Array(36*count),3);
  const indices = new Uint16Array(18*count);
  for (let i=0; i<count; ++i) {
    for (let j=0; j<3; ++j) {
      const a = 12*i+4*j;
      indices.set([a,a+1,a+2,a,a+2,a+3],18*i+6*j);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position",pos);
  g.setIndex(new BufferAttribute(indices,1));
  const m = new Mesh(g,new MeshBasicMaterial());
  m.position.set(47,200,-1278);
  m.name = "treescardsproxyabode";
  // First, middle, last. One tree is too low, one grows on the
  // terrace above the walk and one original record is already cut.
  for (const [i,height,base] of [[0,15,0],[114,13,0],[5224,7,0],[55,3,0],[56,11,48],[60,12,0]]) {
    pos.setXYZ(12*i,-5,base,0);
    pos.setXYZ(12*i+2,5,base+height,0);
  }
  indices.fill(720,18*60,18*61);
  return m;
}

describe("Abode approach from the formation", () => {
  it.each([false,true])("switches proxy stems and inclined shoots as one group, low=%s", low => {
    const root = new Group(), m = treeCards();
    const before = m.geometry.index!, src = new Uint16Array(before.array);
    const list: Mesh[] = [m];
    for (const k of [2,3]) {
      const terrace = new Mesh();
      terrace.name = "proxyabodec"+k;
      list.push(terrace);
    }
    root.add(...list);
    const proxies = new Map([["abode",list]]);
    const steps = distantGarden(root,proxies,low,new ShaderMaterial());
    let end = steps.next();
    while (!end.done) end = steps.next();
    expect(list.length).toBe(3);
    expect(m.geometry.index).toBe(before);
    expect(before.array).toEqual(src);
    end.value!();
    const fan = root.getObjectByName("sect.abode.distant.canopy") as Mesh;
    expect(list).toContain(fan);
    expect(fan.userData.proxyOf).toBe("abode");
    const g = fan.geometry;
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    expect(g.boundingSphere!.radius).toBeLessThan(20);
    expect(g.boundingSphere!.center.z).toBeCloseTo(-1278,-1);
    expect(g.attributes.position.count).toBeGreaterThan(80);
    const kept = m.geometry.index!.array;
    expect(kept.length).toBe(before.count-54);
    expect(kept.slice(0,18*113)).toEqual(src.slice(18,18*114));
    expect(kept.slice(18*113)).toEqual(src.slice(18*115,18*5224));
    expect(distantGarden(root,proxies,low).next().done).toBe(true);
  });

  it("leaves other areas, ambiguous meshes and changed topology alone", () => {
    const wood = new GardenMesh(), m = treeCards();
    const run = (list: Mesh[]) => {
      const steps = approachCanopy(list,wood,false,{value:0});
      let last = steps.next();
      while (!last.done) last = steps.next();
      return last.value;
    };
    expect(run([m,m])).toBeUndefined();
    m.name = "treescardsabode";
    expect(run([m])).toBeUndefined();
    m.name = "treescardsproxyabode";
    m.geometry.index!.setX(18*114,12*114-1);
    expect(run([m])).toBeUndefined();
    expect(wood.count).toBe(0);
  });
});
