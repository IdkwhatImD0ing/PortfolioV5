import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { Mesh, Group, Vector3, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { FOOTGATES, retireFootgate } from "../footgate-sites";
import { joineryFixture } from "../joinery.fixture";
import { isMeshPointer } from "../mesh-pack.fixture";
import { inlaysAvailable, installInlays, reserveInlays } from "./dial-inlays";
import { INSTRUMENT_SITES, lightInstrument } from "./dial-stations";

const center = new Vector3(65,220,-1195);
const formationPointer = isMeshPointer("full/formation") || isMeshPointer("full/low/formation");
const abodePointer = isMeshPointer("full/abode") || isMeshPointer("full/low/abode");
const fingerprint = "90dd9d220930a8882f5ed25580d0197ac57f2f4b176e879ee0a8e40985291bf2";
function localName(n:string) {
  return n.replace(/[.:]/g,"");
}

describe("Eight eyes of the Formation",()=>{
  it.skipIf(formationPointer).each(["","low/"])("binds the correct light record for every vertex of the %s scene",async tier=>{
    const {root,parts} = await joineryFixture(tier,"formation",(name,_,node)=>
      (/^hotspot\.arch:[0-7]$/.test(node) && /^baked\.formation_A0(?:\.surface\.metal)?$/.test(name)) ||
      /^formation\.baked\.A0\.surface\.metal\.c[0-3]$/.test(node));
    root.updateMatrixWorld(true);
    expect(parts).toHaveLength(20);
    const ordered=Array<typeof parts[number]>(20);
    for (const part of parts) {
      const m=part.mesh;
      if (m.name.startsWith("hotspot.")) {
        const metal=m.material.name.endsWith("metal");
        ordered[Number(m.name.at(-1))+(metal?8:0)]=part;
        m.name=localName(m.name)+(metal?"_3":"_1");
      } else {
        const section=Number(m.name.at(-1));
        ordered[16+section]=part;
        m.name=localName(m.name);
        const {x,z}=m.position;
        expect(x>71?(z< -1195?0:1):x>25?2:3).toBe(section);
      }
    }
    lightInstrument(root,true);
    const digest=createHash("sha256"), pos=new Vector3();
    let total=0;
    for(const [index,{mesh:m}] of ordered.entries()){
      const p=m.geometry.attributes.position;
      expect(INSTRUMENT_SITES[index]).toEqual([total,p.count]);
      total+=p.count;
      for(let i=0;i<p.count;i++) {
        pos.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center);
        digest.update(pos.toArray().map(x=>Math.round(x*5000)).join("/"));
      }
      const sample={uniforms:{} as Record<string,{value:unknown}>,vertexShader:"#include <project_vertex>",
        fragmentShader:"void main() {\n#include <opaque_fragment>\n}"};
      m.material.onBeforeCompile(sample as never,{} as WebGLRenderer);
      expect(sample.uniforms.uDialStart.value).toBe(index<16?INSTRUMENT_SITES[index][0]:-1);
      expect(sample.uniforms.uDialBaked.value).toBe(0);
      expect(sample.fragmentShader).toContain("outgoingLight=dialLight");
      m.material.dispose();
    }
    expect(total).toBe(303207);
    expect(digest.digest("hex")).toBe(fingerprint);
  },15000);

  it("keeps the packed lighting image on the decoded corner layout",()=>{
    const file=readFileSync("public/sect/fx/dial-light.webp");
    const bits=file.readUInt32LE(21);
    expect(file.toString("ascii",12,16)).toBe("VP8L");
    expect([1+(bits&16383),1+((bits>>>14)&16383)]).toEqual([512,2*Math.ceil(303207/512)+256]);
    expect(createHash("sha256").update(file).digest("hex").slice(0,12)).toBe("dee237f128a1");
  });

  it("retains the original geometry when the supplemental pack is missing or stale",()=>{
    const {rev}=JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
    expect(inlaysAvailable(rev)).toBe(true);
    expect(inlaysAvailable({...rev,"low/abode.glb.gz":"different"})).toBe(false);
    const stand=new Group();
    expect(installInlays(stand,new Group())).toBe(false);
    expect(stand.children).toHaveLength(0);
  });

  it.skipIf(abodePointer || isMeshPointer("full/backdrop")).each(["","low/","proxy"])("restores Abode faces on the first frame without Formation (%s)",async tier=>{
    const far=tier==="proxy";
    const {root,parts}=await joineryFixture(far?"":tier,far?"backdrop":"abode",(_,__,node)=>
      far?/^proxyabode(c3|glow)$/.test(localName(node)):
        /^abodebaked(A0(c7|glow(flame|formation_rune|molten|rune_gold)|surfacemetalc0)|vcsurfacemetalc[01])$/.test(localName(node)));
    root.updateMatrixWorld(true);
    for(const {mesh} of parts) mesh.name=localName(mesh.name);
    expect(parts).toHaveLength(far?2:8);
    const shadow=reserveInlays(root,far?"global":"abode");
    expect(shadow).toBeDefined();
    shadow!(true);
    const pos=new Vector3();
    let removed=0;
    for(const {mesh} of parts) {
      const g=mesh.geometry;
      const p=g.attributes.position, indices=g.index!.array, count=g.drawRange.count;
      const near=Array.from({length:p.count},(_,i)=>{
        pos.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(center);
        return Math.hypot(pos.x,pos.z)<26 && pos.y>-.16 && pos.y<4;
      });
      const mismatches=[];
      for(let k=0;k<indices.length;k+=3){
        if ((near[indices[k]] && near[indices[k+1]] && near[indices[k+2]]) !== (k>=count)) mismatches.push(k);
      }
      expect(mismatches).toEqual([]);
      removed+=(indices.length-count)/3;
    }
    expect(removed).toBe(far?1066:60202);
    shadow!(false);
    for(const {mesh} of parts) expect(mesh.geometry.drawRange.count).toBe(Infinity);
  });

  it.skipIf(abodePointer).each(["","low/"])("preserves the entire gate cut and altar cut together in %s",async tier=>{
    const {root,parts}=await joineryFixture(tier,"abode",(_,n,node)=>
      FOOTGATES.abode.pieces.some(p=>p[1]===n) ||
      /^abodebaked(A0(c7|glow(flame|formation_rune|molten|rune_gold)|surfacemetalc0)|vcsurfacemetalc[01])$/.test(localName(node)));
    for(const {mesh} of parts) mesh.name=localName(mesh.name);
    expect(retireFootgate(root,"abode")).toBe(true);
    const handoff=reserveInlays(root,"abode");
    expect(handoff).toBeDefined();
    handoff!(true);
    for(const name of ["abodebakedA0surfacemetalc0","abodebakedvcsurfacemetalc0"]){
      const {mesh,before}=parts.find(p=>p.mesh.name===name)!;
      const {drawRange,index}=mesh.geometry;
      const [a,b]=name.includes("A0")?[8737,20313]:[7928,17116];
      const count=drawRange.count;
      expect(count).toBe(index!.count-(b-a)*3);
      expect(index!.array.slice(count)).toEqual(before.slice(a*3,b*3));
    }
    handoff!(false);
    for(const {mesh} of parts) expect(mesh.geometry.drawRange.count).toBe(Infinity);
  });

  it.skipIf(isMeshPointer("fx/inlays"))("keeps the original 60,202 faces including the missing fire", async()=>{
    const data=gunzipSync(readFileSync("public/sect/fx/inlays.glb.gz"));
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
    const root=new Group();
    expect(installInlays(root,scene)).toBe(true);
    let faces=0,flames=0;
    root.traverse(m=>{
      if(!(m as Mesh).isMesh) return;
      const {geometry:g,material}=m as Mesh;
      faces+=g.index!.count/3;
      if(!Array.isArray(material)&&material.name.endsWith(".glow.flame")) flames+=g.index!.count/3;
    });
    expect(faces).toBe(60202);
    expect(flames).toBe(1158);
  });
});
