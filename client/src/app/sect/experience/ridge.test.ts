import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { BufferAttribute, InstancedMesh, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { addGateBay } from "./gate-bay";
import { joineryFixture } from "./joinery.fixture";
import { liveCasters } from "./live-shadow";
import { disposeObjects } from "./prepare";
import { addRoofCraft } from "./ridge";
import { ridgeMoulds } from "./ridge-moulds";
import { ridgeMatrices, separateCorners, separateRidgeFigures } from "./ridge-sites";

describe("glazed ridge guardians", () => {
  it.each([false,true])("seats all twenty rows with the procession facing out, low=%s", low=>{
    const { figures,crests } = ridgeMoulds(low);
    let cost = 0;
    for (const cast of [...figures,...crests]) {
      const {g,matrices} = cast;
      const { position:p, normal:n, color:c, clay } = g.attributes, ix = g.index!.array;
      expect([n.count,c.count,clay.count]).toEqual([p.count,p.count,p.count]);
      if (!("name" in cast)) {
        expect(g.boundingBox!.min.y).toBeLessThan(-.15);
        expect(g.boundingBox!.max.y).toBeGreaterThan(.89);
        expect(g.boundingBox!.max.y).toBeLessThan(1.04);
      }
      const v = new Vector3(), a = new Vector3(), b = new Vector3(), normal = new Vector3();
      let bad = 0;
      for (let i=0; i<ix.length; i+=3) {
        const r = ix[i], s = ix[i+1], t = ix[i+2];
        v.fromBufferAttribute(p,r);
        a.fromBufferAttribute(p,s).sub(v);
        b.fromBufferAttribute(p,t).sub(v);
        normal.fromBufferAttribute(n,r).add(v.fromBufferAttribute(n,s)).add(v.fromBufferAttribute(n,t));
        if (!(a.cross(b).dot(normal)>0) || clay.getX(r)!==clay.getX(s) || clay.getX(r)!==clay.getX(t)) bad++;
      }
      expect(bad).toBe(0);
      cost += ix.length*matrices.length/3;
    }
    expect(cost).toBeLessThan(low ? 107614:300000);
    const bird = ridgeMatrices(0), lion = ridgeMatrices(2);
    expect(lion).toHaveLength(20);
    for (let i=0; i<20; i++) {
      const from = new Vector3().setFromMatrixPosition(lion[i]);
      const toward = new Vector3().setFromMatrixPosition(bird[i]).sub(from);
      toward.y = 0;
      expect(toward.normalize().dot(new Vector3(1,0,0).transformDirection(bird[i]))).toBeCloseTo(1,5);
      expect(lion[i].determinant()).toBeCloseTo(.808**3,6);
    }
  });

  it("keeps the vertex visibility map in step with positions and placement",()=>{
    const { figures,crests,texels } = ridgeMoulds(false);
    const digest = createHash("sha256");
    for (const {g,matrices} of [...figures,...crests]) {
      const {position,normal,stamp} = g.attributes;
      digest.update(Int32Array.from(position.array,x=>Math.round(x*1000)));
      digest.update(Int16Array.from(normal.array,x=>Math.round(x/32)));
      digest.update(g.index!.array);
      digest.update(stamp.array);
      for (const m of matrices) digest.update(Int32Array.from(m.elements,x=>Math.round(x*10000)));
    }
    // Re-run scripts/ridge-shading.mjs whenever this signature changes.
    expect(digest.digest("hex")).toBe("1a7dfff3e39ede084ca5ec850051afaed6a29c8777aa0d22bf5b62f3b7432d0f");
    const data = readFileSync("public/sect/fx/ridge-light.webp");
    expect(data.length).toBeLessThan(65*1024);
    expect(data.toString("ascii",12,16)).toBe("VP8L");
    const size = data.readUInt32LE(21);
    expect(1+(size&0x3fff)).toBe(256);
    expect(1+((size>>14)&0x3fff)).toBe(Math.ceil(texels/256));
  });

  it.skipIf(statSync("public/sect/full/gate.glb.gz").size<1024).each(["","low/"])(
    "protects unfamiliar exports and retains every original hit triangle at %s", async tier=>{
      const { root, parts } = await joineryFixture(tier,"gate",(name,count,node)=>
        name==="baked.craft.gate" || (node==="hotspot.gate" && [154593,143320,64034].includes(count)));
      const picks: Mesh[] = [];
      expect(parts).toHaveLength(4);
      const craft = parts.find(part=>part.mesh.name==="baked.craft.gate")!.mesh;
      const plates = parts.find(part=>part.mesh.geometry.attributes.position.count===154593)!;
      const tiles = parts.filter(part=>part.mesh!==craft && part!==plates);
      const p = tiles[0].mesh.geometry.attributes.position;
      p.array[0] += 1;
      expect(separateRidgeFigures(root,picks)).toBe(false);
      expect(picks).toHaveLength(0);
      p.array[0] -= 1;
      const cg = craft.geometry, pine = tier ? 0 : 8*(2436+242*180);
      if (pine) cg.setIndex(new BufferAttribute(cg.index!.array.subarray(pine),1));
      addGateBay(root,!!tier);
      const bay = (root.getObjectByName("gate.joinery") as Mesh).geometry;
      const sleeves: [number,number][] = bay.userData.cornerSleeves;
      expect(sleeves).toHaveLength(4);
      const before = bay.index!.array.slice(), face = plates.mesh.geometry.index!.array;
      const i = face[2592];
      face[2592] += 1;
      expect(separateCorners(plates.mesh,bay,picks)).toBe(false);
      expect(picks).toHaveLength(0);
      expect(bay.index!.count).toBe(before.length);
      face[2592] = i;
      const original = cg.index!.array.slice();
      const first = 632940-pine, end = 716580-33336-pine;
      addRoofCraft(root,!!tier,picks);
      const visible = before.filter((_,i)=>!sleeves.some(([a,b])=>i>=a && i<b));
      expect(visible.length).toBeLessThan(before.length);
      expect(bay.index!.count).toBe(visible.length);
      expect(bay.index!.array.every((v,i)=>v===visible[i])).toBe(true);
      expect(visible.every(i=>bay.attributes.bay.getZ(i)!==7)).toBe(true);
      const after = cg.index!.array;
      expect(after.length).toBe(original.length-(end-first));
      expect(after.every((v,i)=>v===original[i<first ? i:i+end-first])).toBe(true);
      const bracket = root.getObjectByName("gate.dougong") as Mesh;
      expect(bracket.material).toBe((root.getObjectByName("gate.joinery") as Mesh).material);
      const corners = root.getObjectByName("gate.corner.dougong") as InstancedMesh;
      expect(corners.count).toBe(20);
      expect(corners.geometry.index!.count*20/3).toBeLessThan(tier ? 28385:52000);
      expect(bracket.geometry.index!.count/3).toBeLessThan(tier ? 13500 : 54000);
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
      let rafterEnds = 0, invalid = 0;
      for (const { geometry } of [bracket,corners]) {
        const {position,bay,normal} = geometry.attributes, t = geometry.index!.array;
        for (let i=0; i<t.length; i+=3) {
          const r = t[i], s = t[i+1], k = t[i+2];
          c.fromBufferAttribute(position,r);
          a.fromBufferAttribute(position,s).sub(c);
          b.fromBufferAttribute(position,k).sub(c);
          if (bay.getZ(r)===4 && c.z>14.27) rafterEnds++;
          n.fromBufferAttribute(normal,r).add(c.fromBufferAttribute(normal,s)).add(c.fromBufferAttribute(normal,k));
          if (!(a.cross(b).dot(n)>0) || bay.getZ(r)!==bay.getZ(s) || bay.getZ(r)!==bay.getZ(k)) invalid++;
        }
      }
      expect(invalid).toBe(0);
      expect(rafterEnds).toBeGreaterThanOrEqual(144);
      expect(separateRidgeFigures(root,picks)).toBe(false);
      expect(picks).toHaveLength(3);
      expect(liveCasters([root]).some(m=>picks.includes(m))).toBe(false);
      let retained = 0;
      for (const {mesh,before} of [...tiles,plates]) {
        const coarse = picks.find(p=>p.parent===mesh)!;
        expect(coarse.visible).toBe(false);
        const ix = mesh.geometry.index!.array, hull = coarse.geometry.index!.array;
        let i = 0, j = 0;
        for (const v of before) {
          if (v===ix[i]) i++;
          else if (v===hull[j]) j++;
          else throw new Error("unrelated face changed");
        }
        expect([i,j]).toEqual([ix.length,hull.length]);
        retained += j;
      }
      expect(retained/3).toBe(99582+28385);
      let count = 0, disposed = 0;
      root.traverse(o=>{
        if (!(o instanceof InstancedMesh)) return;
        expect([20,10,6,1]).toContain(o.count);
        o.addEventListener("dispose",()=>disposed++);
        count++;
      });
      expect(count).toBe(7);
      disposeObjects([root]);
      expect(disposed).toBe(count);
    });
});
