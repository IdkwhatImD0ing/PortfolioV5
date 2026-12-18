import { statSync } from "node:fs";
import {
  BufferAttribute, type DataTexture, type IUniform, type Material, MeshBasicMaterial,
  RedFormat, ShaderLib, Texture, Vector3, type WebGLRenderer,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fitGateBlades } from "./gate-blades";
import { joineryFixture } from "./joinery.fixture";
import { createDetailUniforms, liveClassOfMaterial, setMaterialLive } from "./materials";
import { disposeObjects, type HotspotEntry, prepareScene } from "./prepare";

function compile(mat: Material) {
  const uniforms: Record<string,IUniform> = {};
  const shader = { ...ShaderLib.basic, uniforms };
  mat.onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0],{} as WebGLRenderer);
  const samples = [...shader.fragmentShader.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)\s*;/g)].map(m=>m[1]);
  expect(new Set(samples).size).toBe(samples.length);
  expect(samples.length+1).toBeLessThanOrEqual(16); // plus the baked atlas
  return shader;
}

async function fixture(low=false) {
  const {root,parts}=await joineryFixture(low ? "low/" : "","gate",(_,__,n)=>n==="hotspot.gate-swords");
  const atlas=new Texture(), hotspots = new Map<string,HotspotEntry>();
  for (const {mesh} of parts) {
    mesh.material.map=atlas;
    const g=mesh.geometry;
    // joineryFixture decodes only the position stream. Use distinct UVs to
    // detect shifts or rewrites of the original metal atlas addresses.
    g.setAttribute("uv",new BufferAttribute(Uint16Array.from({length:g.attributes.position.count*2},(_,i)=>i*17),2,true));
    if (mesh.material.name.endsWith(".metal")) mesh.material.userData.sectSurface="metal";
    if (mesh.material.name.endsWith(".rune_cyan")) mesh.material.userData.glow=1.15;
  }
  const detail=low ? null : createDetailUniforms(new Texture(), {
    time:{value:0},sunDir:new Vector3(0,1,0),rockOctaves:2,
  });
  const {hotspotMeshes}=prepareScene(root,{
    exposure:1,shadows:false,waterfallMaterial:new MeshBasicMaterial(),envTexture:null,hotspots,detail,
  });
  const group=hotspotMeshes.get("gate-swords")!;
  const pick=(suffix:string)=>parts.find(p=>p.mesh.material.name.endsWith(suffix))!.mesh;
  return {root,group,metal:pick(".metal"),jade:pick(".rune_cyan"),mount:pick("_A0"),hl:hotspots.get("gate-swords")!.uniform};
}

afterEach(()=>vi.unstubAllGlobals());

describe.skipIf(statSync("public/sect/full/gate.glb.gz").size<1024)("fitted gate swords",()=>{
  it("preserves both lore targets, glyphs and original coordinates, adding only well-oriented fittings",async()=>{
    const {root,group,metal,jade,mount}=await fixture();
    const old=[...group];
    const g=metal.geometry;
    const {position:p,uv}=g.attributes;
    const ix=g.index!.array;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const box=g.boundingBox!.clone(), sphere=g.boundingSphere!.clone();
    const j=jade.geometry.index, m=mount.geometry.index;
    expect(fitGateBlades(group)).toBe(true);
    expect(fitGateBlades(group)).toBe(false);
    expect(group).toHaveLength(3);
    expect(group.every((mesh,i)=>mesh===old[i])).toBe(true);
    expect(jade.geometry.index).toBe(j);
    expect(mount.geometry.index).toBe(m);
    const {position,bladeChase:normal}=g.attributes;
    const indices=g.index!.array;
    expect(position.count).toBeLessThan(32768);
    expect(indices.length-ix.length).toBeLessThan(3*24200);
    expect(normal.count).toBe(position.count);
    expect(uv.array.every((x,i)=>x===g.attributes.uv.array[i])).toBe(true);
    expect(ix.every((x,i)=>x===indices[i])).toBe(true);
    let edges=0, cheeks=0;
    for (let i=0; i<p.count; i++) {
      const n=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i));
      if (normal.getW(i)===-1) {
        if (n===0) cheeks++;
        else if (Math.abs(n-127)<.8) edges++;
        else throw Error("Broken guard normal "+i);
      } else if (normal.getW(i)!==0 || n!==0) throw Error("Changed blade finish "+i);
    }
    expect(edges+cheeks).toBe(478);
    expect(edges).toBe(245);
    const a=new Vector3(),b=new Vector3(),d=new Vector3(),n=new Vector3();
    for (let i=0;i<p.count;i++) {
      if (!a.fromBufferAttribute(p,i).equals(b.fromBufferAttribute(position,i))) throw Error("Changed original vertex "+i);
    }
    for (let i=p.count; i<position.count; i++) {
      a.fromBufferAttribute(position,i);
      if (!box.containsPoint(a) || !sphere.containsPoint(a)) throw Error("Outside original pick bounds "+i);
    }
    const tags=new Set<number>();
    for (let i=ix.length; i<indices.length; i+=3) {
      const x=indices[i],y=indices[i+1],z=indices[i+2];
      const tag=normal.getW(x);
      tags.add(tag);
      if (Math.min(x,y,z)<p.count || normal.getW(y)!==tag || normal.getW(z)!==tag) throw Error("Crossed finishes "+i);
      a.fromBufferAttribute(position,x);
      b.fromBufferAttribute(position,y).sub(a);
      d.fromBufferAttribute(position,z).sub(a);
      const cross=b.cross(d);
      n.fromBufferAttribute(normal,x).add(a.fromBufferAttribute(normal,y)).add(a.fromBufferAttribute(normal,z));
      const side=Math.sign(position.getX(x));
      n.applyAxisAngle(a.set(0,1,0),-side*Math.PI/15);
      if (!(cross.dot(n)>0)) throw Error("Reversed winding "+i);
    }
    expect([...tags].sort()).toEqual([1,2,3,4,5,6]);
    disposeObjects([root]);
  });

  it("finds the dragon outlines on the actual iron and frees the one shared chart",async()=>{
    const {root,group,metal,jade,mount,hl}=await fixture();
    expect(fitGateBlades(group)).toBe(true);
    const shader=compile(metal.material);
    expect(shader.vertexShader).toContain("vBladeChase=bladeChase;");
    const cut=shader.uniforms.tBladeCut.value as DataTexture;
    expect(cut.format).toBe(RedFormat);
    expect([cut.image.width,cut.image.height]).toEqual([192,576]);
    const data=cut.image.data as Uint8Array;
    expect(data.filter(v=>v>128)).toHaveLength(13158);
    expect(data.filter(v=>v>180)).toHaveLength(1693);
    expect(data.includes(128)).toBe(false); // sign survives both chamfer sweeps
    expect(compile(jade.material).uniforms.tBladeCut.value).toBe(cut);
    const glow=jade.material.color.clone();
    for (const [mesh,fn] of [[metal,"bladeAlloy"],[jade,"gateJade"],[mount,"gateBindings"]] as const) {
      const mat=mesh.material, key=mat.customProgramCacheKey();
      expect(key).toContain(fn);
      const source=compile(mat);
      expect(source.fragmentShader).toContain(fn+"(outgoingLight,vSectWorld)");
      expect(source.uniforms.uSectHighlight).toBe(hl);
      if (mesh===jade) continue;
      setMaterialLive(mat,{atlas:"gate_A0",cls:liveClassOfMaterial(mat)});
      const live=compile(mat);
      expect(mat.customProgramCacheKey()).not.toBe(key);
      expect(live.fragmentShader).toContain("sectLiveRadiance(");
      expect(live.fragmentShader).toContain(fn+"(outgoingLight,vSectWorld)");
      expect(live.uniforms.uSectHighlight).toBe(hl);
      setMaterialLive(mat,null);
      expect(mat.customProgramCacheKey()).toBe(key);
    }
    expect(glow.equals(jade.material.color)).toBe(true);
    let count=0;
    cut.addEventListener("dispose",()=>count++);
    disposeObjects([root]);
    expect(count).toBe(1);
  });

  it("keeps unrecognised or shared parts and disabled or low settings completely untouched",async()=>{
    const {root,group,metal,jade}=await fixture();
    const index=metal.geometry.index, key=metal.material.customProgramCacheKey();
    expect(fitGateBlades([...group,jade])).toBe(false);
    vi.stubGlobal("window",{location:{search:"?gateBlades=0"}});
    expect(fitGateBlades(group)).toBe(false);
    vi.unstubAllGlobals();
    jade.position.x=.031;
    jade.updateMatrix();
    expect(fitGateBlades(group)).toBe(false);
    jade.position.x=0;
    jade.updateMatrix();
    jade.geometry.index!.array[177]++;
    expect(fitGateBlades(group)).toBe(false);
    expect(metal.geometry.index).toBe(index);
    expect(metal.material.customProgramCacheKey()).toBe(key);
    expect("dragonCut" in metal.material).toBe(false);
    disposeObjects([root]);
    const low=await fixture(true);
    expect(fitGateBlades(low.group)).toBe(false);
    expect(low.metal.geometry.attributes.bladeChase).toBeUndefined();
    disposeObjects([low.root]);
  });
});
