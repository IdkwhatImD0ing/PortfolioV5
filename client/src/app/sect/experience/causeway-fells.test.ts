import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, Group, Mesh } from "three";
import { describe, expect, it } from "vitest";
import samples from "@/lib/sect/causeway-fells.json";
import { upperWalls } from "./causeway-fells";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const { cliffs, revision } = samples;

function fixture() {
  return new Map(Object.entries(cliffs).map(([id,wall]) => [id,wall.drop.map(({ mesh, length })=>{
    const geo=new BufferGeometry();
    geo.setIndex(new BufferAttribute(new Uint16Array(length).fill(1),1));
    const result=new Mesh(geo);
    result.name=mesh;
    return result;
  })]));
}

describe("distant blue-hour cliffs",()=>{
  it("matches the stand-in revisions and keeps every adjacent building face",()=>{
    expect(revision).toBe(rev["backdrop.glb.gz"]);
    const root=new Group(),proxies=fixture();
    expect([...upperWalls(root,{proxies,rev})].length).toBeGreaterThan(2);
    expect(root.children).toHaveLength(2);
    let vertices=0, triangles=0, removed=0;
    for (const [id,wall] of Object.entries(cliffs)) {
      const list=proxies.get(id)!;
      const replacement=list.at(-1)!;
      expect(replacement.userData.proxyOf).toBe(id);
      expect(replacement.parent).toBe(root);
      const geometry=replacement.geometry, n=geometry.getAttribute("position").count;
      expect(n).toBe(atob(wall.points).length/9);
      expect(geometry.getAttribute("color").array.every(q=>Number.isFinite(q)&&q>=0&&q<=1)).toBe(true);
      expect(geometry.index!.array.every(q=>q<n)).toBe(true);
      vertices+=n;
      triangles+=geometry.index!.count/3;
      for (let j=0;j<wall.drop.length;j++) {
        const { length, ranges }=wall.drop[j];
        const actual=list[j].geometry.index!.array;
        expect(actual).toHaveLength(length);
        const expected=new Uint16Array(length).fill(1);
        for (let k=0;k<ranges.length;k+=2) {
          expect(ranges[k]%3).toBe(0);
          expect(ranges[k+1]%3).toBe(0);
          removed+=(ranges[k+1]-ranges[k])/3;
          expected.fill(0,ranges[k],ranges[k+1]);
        }
        expect(actual.every((q,p)=>q===expected[p])).toBe(true);
      }
    }
    expect(removed).toBe(2562);
    expect(vertices).toBeLessThan(4400);
    expect(triangles).toBeLessThan(7300);
  });
  it("leaves the whole area untouched when one input group has changed",()=>{
    const root=new Group(),proxies=fixture();
    proxies.get("abode")!.pop();
    proxies.get("summit")![0].geometry.setIndex([0,1,2]);
    expect([...upperWalls(root,{proxies,rev})]).toHaveLength(0);
    expect(root.children).toHaveLength(0);
    expect(proxies.get("abode")![0].geometry.index!.array.every(q=>q===1)).toBe(true);
  });
});
