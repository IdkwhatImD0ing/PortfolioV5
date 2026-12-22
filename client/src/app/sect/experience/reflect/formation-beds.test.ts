import { Group, Mesh, MeshBasicMaterial, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { addFormationBeds } from "./formation-beds";

describe("Formation cliff and gardens", () => {
  it.each([false,true])("keeps both central walks clear and fits two batches (low %s)", async low => {
    const root = new Group();
    const floor = new Mesh(undefined,new MeshBasicMaterial({name:"baked.formation_A0.detail.ground"}));
    root.add(floor);
    await addFormationBeds(root,{value:0},low,{pause:async()=>{}});
    expect(root.children.map(c=>c.name)).toEqual(["","sect.garden.masonry","sect.garden.undergrowth"]);
    let tris=0, min=1e4, clearance=1e4;
    for (const m of root.children.slice(1) as Mesh<BufferGeometry>[]) {
      const p=m.geometry.attributes.position;
      tris+=m.geometry.index!.count/3;
      for (let i=0; i<p.count; i++) {
        const x=p.getX(i)-65,z=p.getZ(i)+1195;
        min=Math.min(min,Math.hypot(x,z));
        if(p.getY(i)>219.98) clearance=Math.min(clearance,Math.abs(x*150+z*190)/Math.hypot(150,190));
      }
    }
    expect(min).toBeGreaterThan(48);
    expect(clearance).toBeGreaterThan(6);
    expect(tris).toBeLessThan(low?118000:153000);
  });
  it("leaves an unmatched export alone", async()=>{
    const root=new Group();
    await addFormationBeds(root,{value:0},false,{pause:async()=>{}});
    expect(root.children).toHaveLength(0);
  });
});
