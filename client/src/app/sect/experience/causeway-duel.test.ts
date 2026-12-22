import { meshPackHash } from "./mesh-pack.fixture";
import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DataTexture, Group, Mesh, MeshBasicMaterial, ShaderLib, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import data from "@/lib/sect/causeway-duel.json";
import { distantArena } from "./causeway-duel";

const { rev } = JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const { drop, blade, glyphs }=data;

function fixture() {
  const old=drop.map(({mesh,length})=>{
    const geo=new BufferGeometry();
    geo.setIndex(new BufferAttribute(new Uint16Array(length).fill(1),1));
    const m=new Mesh(geo);
    m.name=mesh;
    return m;
  });
  return { old, proxies:new Map([["arena",old]]) };
}

describe("the distant duel",()=>{
  it("hands the whole court to the live asset without leaving partial groups",()=>{
    const { old, proxies }=fixture(), root=new Group();
    expect(data.hash).toBe(meshPackHash("public/sect/fx/arena-jian.glb.gz").slice(0,12));
    expect([...distantArena(root,{ rev,proxies })].length).toBeGreaterThan(4);
    expect(root.children).toHaveLength(1);
    const item=old.at(-1)!;
    expect(item.userData.proxyOf).toBe("arena");
    expect(item.parent).toBe(root);
    const g=item.geometry;
    const p=g.getAttribute("position"), code=g.getAttribute("sectBrocade");
    expect(p.count).toBeLessThan(13_000);
    expect(p.array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array.every(i=>i<p.count)).toBe(true);
    expect(g.index!.count/3).toBeLessThan(17_000);
    const sword=atob(blade.points).length/9;
    expect(g.index!.array.slice(0,blade.count).every(i=>i<sword)).toBe(true);
    const dyes=new Set<number>();
    let stone=0, fans=0;
    for (let j=sword;j<p.count;j++) {
      const k=code.getW(j);
      if(k<0) stone++;
      if(k>0) {dyes.add(k);fans++;}
    }
    expect(fans).toBe(40*53);
    expect(dyes.size).toBe(8);
    expect(stone).toBe(1441);
    for (const [i,{ranges,length}] of drop.entries()) {
      const idx=old[i].geometry.index!.array;
      const expected=new Uint16Array(length).fill(1);
      for(let j=0;j<ranges.length;j+=2) expected.fill(0,ranges[j],ranges[j+1]);
      expect(idx.every((a,i)=>a===expected[i])).toBe(true);
    }
    if (!(item.material instanceof MeshBasicMaterial)) throw Error("Unexpected material");
    const mat=item.material;
    const shader={ ...ShaderLib.basic, uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.fragmentShader).toContain("practiceCircle(vCourtLocal.xz)");
    expect(shader.fragmentShader.indexOf("#include <map_pars_fragment>"))
      .toBeLessThan(shader.fragmentShader.indexOf("vec3 practiceCircle("));
    expect(shader.vertexShader).toContain("vSectBrocade = sectBrocade");
    if (!(mat.map instanceof DataTexture)) throw Error("Missing glyph field");
    const mask=mat.map.image.data as Uint8Array;
    expect(mask.length).toBe(glyphs.size**2);
    expect(mask.reduce((n,q)=>n+(q?1:0),0)).toBeGreaterThan(12_000);
  });

  it("preserves every original triangle if a subset changed",()=>{
    const { old, proxies }=fixture(), root=new Group();
    old.pop();
    expect([...distantArena(root,{ rev,proxies })]).toHaveLength(0);
    expect(old[0].geometry.index!.array.every(i=>i===1)).toBe(true);
    expect(root.children).toHaveLength(0);
  });
});
