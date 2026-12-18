import { statSync } from "node:fs";
import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { addFootgate, retireFootgate } from "./footgate";
import { footgateGeometry } from "./footgate-geometry";
import { FOOTGATES, type FootArea } from "./footgate-sites";
import { joineryFixture } from "./joinery.fixture";

const base = "public/sect/full/";
const areas = Object.keys(FOOTGATES) as FootArea[];
const retiredCounts = { gate: 26746, mirror: 38151, mission: 15095, library: 18772, abode: 37985 };

describe("stair landing and secondary arch", () => {
  const forms: [FootArea,boolean][] = [["gate",false],...areas.map((id): [FootArea,boolean] => [id,true])];
  it.each(forms)("fits the landing, clears the passage and faces outwards at %s on low=%s", (area,low) => {
    const g = footgateGeometry(low,area);
    const { position, normal, color, inlay } = g.attributes, ix = g.index!.array;
    expect(ix.length/3).toBeLessThan(low ? 25_000 : 65_000);
    expect(g.boundingBox!.max.z).toBeLessThan(2.5);
    expect(g.boundingBox!.min.z).toBeGreaterThan(-2.5);
    expect([normal.count,color.count,inlay.count]).toEqual(Array(3).fill(position.count));
    expect([position,normal,color,inlay].every(attr=>attr.array.every(Number.isFinite))).toBe(true);
    const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3();
    let bad = 0, blocked = 0;
    for (let i=0; i<ix.length; i+=3) {
      const r = ix[i], s = ix[i+1], t = ix[i+2];
      p.fromBufferAttribute(position,r);
      if (p.y>.1 && p.y<4.8 && Math.abs(p.x)<(area==="abode" ? 2.75 : 3.4)) blocked++;
      a.fromBufferAttribute(position,s).sub(p);
      b.fromBufferAttribute(position,t).sub(p);
      n.fromBufferAttribute(normal,r).add(p.fromBufferAttribute(normal,s)).add(p.fromBufferAttribute(normal,t));
      if (!(a.cross(b).dot(n)>0) || inlay.getZ(r)!==inlay.getZ(s) || inlay.getZ(r)!==inlay.getZ(t)) bad++;
    }
    expect(bad).toBe(0);
    expect(blocked).toBe(0);
  });

  const streams = areas.flatMap(area=>["","low/"].map((tier): [FootArea,string]=>[area,tier]));
  it.skipIf(statSync(base+"gate.glb.gz").size<1024).each(streams)(
    "replaces only the %s structure on %s and leaves a changed export untouched", async (area,tier) => {
      const { root, parts } = await joineryFixture(tier,area,(name,count)=>
        FOOTGATES[area].pieces.some(p=>p[0]===name && p[1]===count));
      const cap = parts.find(q=>q.mesh.material.name==="baked.vc.surface.metal")!.mesh;
      cap.position.x += 17;
      expect(retireFootgate(root,area)).toBe(false);
      for (const { mesh, before } of parts) {
        expect(mesh.geometry.index!.array.every((v,i)=>v===before[i])).toBe(true);
      }
      cap.position.x -= 17;
      addFootgate(root,!!tier,area);
      const [x,y,z,angle] = FOOTGATES[area].pose;
      expect(root.getObjectByName(area+".footgate")!.position.toArray()).toEqual([x,y,z]);
      const local = new Matrix4().makeRotationY(angle).setPosition(x,y,z).invert();
      expect(retireFootgate(root,area)).toBe(false);
      const p = new Vector3();
      let retired = 0, unrelated = 0;
      for (const { mesh, before } of parts) {
        const g = mesh.geometry, pos = g.attributes.position, after = g.index!.array;
        mesh.updateMatrixWorld();
        let j = 0;
        for (let i=0; i<before.length; i++) {
          if (after[j]===before[i]) { j++; continue; }
          p.fromBufferAttribute(pos,before[i]).applyMatrix4(mesh.matrixWorld).applyMatrix4(local);
          if (p.y<-.32 || p.y>9.55 || Math.abs(p.x)>6.08 || Math.abs(p.z)>1.88) unrelated++;
        }
        expect(j).toBe(after.length);
        retired += before.length-after.length;
      }
      expect(unrelated).toBe(0);
      expect(retired/3).toBe(retiredCounts[area]);
    },
  );
});
