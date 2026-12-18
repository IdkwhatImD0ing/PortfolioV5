import { readFileSync, statSync } from "node:fs";
import { Box3, type BufferGeometry, Group, Mesh, MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { glacierEnabled, glacierStrata, retireLibraryIce } from "./glacier";
import { island } from "./island-data";
import { addIceFire } from "./island-icefire";
import { islandStrata, SITE_BYTES } from "./island-strata";
import { joineryFixture } from "./joinery.fixture";
import { SECT_PULL } from "./materials";
import { addPeakShrines } from "./peak-shrines";
import { disposeObjects, prepareScene } from "./prepare";

const { rev }=JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const source=statSync("public/sect/full/backdrop.glb.gz").size>1024;

async function fixture(shrines=false) {
  const { root, parts }=await joineryFixture("","backdrop",(_,n,node)=>
    node.startsWith("proxy.library.") || (shrines && (n===11525 || n===14256)));
  for (const {mesh} of parts) {
    if (mesh.name.startsWith("proxy.library.")) mesh.userData.proxyOf="library";
    mesh.name=mesh.name.replaceAll(".","");
  }
  const { proxies }=prepareScene(root,{
    exposure:1,shadows:false,waterfallMaterial:new MeshBasicMaterial(),envTexture:null,hotspots:new Map(),
  });
  const group=proxies.get("library")!;
  return {root,group,proxies,parts};
}

function verifyClosed(g:BufferGeometry) {
  const { position:p, color }=g.attributes, ix=g.index!.array;
  const table=new Map<string,number>(), ids:number[]=[];
  for (let i=0;i<p.count;i++) {
    const k=[p.getX(i),p.getY(i),p.getZ(i)].join(",");
    if (!table.has(k)) table.set(k,table.size);
    ids.push(table.get(k)!);
  }
  const edges=new Map<number,number>();
  let hot=0, mixed=false, collapsed=false;
  for (let i=0;i<ix.length;i+=3) {
    // The continuous ice surface uses the alpha range 128..191 for
    // varying optical thickness. All three corners must still be ice.
    const roleAt=(i:number)=>color.getW(i)>.5 && color.getW(i)<.76 ? .5 : color.getW(i);
    const role=roleAt(ix[i]);
    if (role===1) hot++;
    for (let k=0;k<3;k++) {
      const a=ids[ix[i+k]], b=ids[ix[i+(k+1)%3]];
      if (a===b) collapsed=true;
      if (roleAt(ix[i+k])!==role) mixed=true;
      const key=Math.min(a,b)*p.count+Math.max(a,b);
      edges.set(key,(edges.get(key)??0)+1);
    }
  }
  expect(collapsed).toBe(false);
  expect(mixed).toBe(false);
  expect(new Set(edges.values())).toEqual(new Set([2]));
  return hot;
}

describe("Ice-Fire Island on the way to the library",()=>{
  it("uses just the measured packs and retains identical sky, sun, path length and snow on Low",async()=>{
    expect(glacierEnabled(rev)).toBe(true);
    for (const file of ["backdrop.glb.gz","library.glb.gz","low/library.glb.gz"]) {
      expect(glacierEnabled({...rev,[file]:"changed"})).toBe(false);
    }
    const {MeshoptDecoder}=await import("three/addons/libs/meshopt_decoder.module.js");
    await MeshoptDecoder.ready;
    const generate=(low:boolean)=>{
      const steps=glacierStrata(atob(island.sockets),atob(island.light),low);
      for(;;) {
        const step=steps.next();
        if(step.done)return step.value;
      }
    };
    const full=generate(false),mobile=generate(true),n=island.glacier.vertices;
    expect(mobile.position.slice(-n*3)).toEqual(full.position.slice(-n*3));
    expect(mobile.color.slice(-n*4)).toEqual(full.color.slice(-n*4));
    const start=full.position.length/3-n;
    const mobileStart=mobile.position.length/3-n;
    const hot=full.index.slice(-island.glacier.high.count);
    const cold=mobile.index.slice(-island.glacier.low.count);
    expect(new Set(hot).size).toBe(n);
    expect(hot.every(i=>i>=start && i<start+n)).toBe(true);
    expect(cold.every(i=>i>=mobileStart && i<mobileStart+n)).toBe(true);
    expect(cold.length).toBeLessThan(hot.length*.5);
    for(let k=0;k<4;k++){
      const levels=new Set(full.color.slice(-n*4).filter((_,j)=>j%4===k));
      expect(levels.size).toBeGreaterThan(28);
    }
  });

  it.skipIf(!source).each(["","low/"])("removes only the old ice spikes from %slibrary including after earlier trims",async tier=>{
    const {root,parts}=await joineryFixture(tier,"library",(_,n)=>n===25775);
    const {mesh,before}=parts[0],g=mesh.geometry;
    const old=g.index!;
    old.array[55316]^=1;
    expect(retireLibraryIce(root)).toBe(false);
    old.array[55316]^=1;
    // The departure gate and scripture pavilion trim the same chart
    // earlier. None of those triangles belong to Ice-Fire Island.
    if(tier) g.setIndex(Array.from(before.slice(18708)));
    expect(retireLibraryIce(root)).toBe(true);
    expect(Array.from(g.index!.array)).toEqual([...before.slice(tier?18708:0,55296),...before.slice(66258)]);
    expect(retireLibraryIce(root)).toBe(false);
    disposeObjects([root]);
  });
  it("matches the source packs and the light addresses",()=>{
    expect(island.backdrop).toBe(rev["backdrop.glb.gz"]);
    expect(island.library).toBe(rev["library.glb.gz"]);
    const n=atob(island.sockets).length/SITE_BYTES;
    expect(Number.isInteger(n)).toBe(true);
    expect(n).toBeGreaterThan(180);
    expect(atob(island.light).length).toBe(n*36);
  });

  it("keeps the same visibility samples at every retained Low corner",()=>{
    const generate=(low:boolean)=>{
      const steps=islandStrata(atob(island.sockets),low,atob(island.light));
      for (;;) {
        const part=steps.next();
        if (part.done) return part.value;
      }
    };
    const high=generate(false), low=generate(true);
    const samples=new Set<string>();
    for (let i=0;i<high.position.length/3;i++) samples.add(
      high.position.subarray(i*3,i*3+3).join(",")+":"+high.color.subarray(i*4,i*4+4).join(","));
    let missing=0;
    for (let i=0;i<low.position.length/3;i++) {
      if (!samples.has(low.position.subarray(i*3,i*3+3).join(",")+":"+low.color.subarray(i*4,i*4+4).join(","))) missing++;
    }
    expect(missing).toBe(0);
  });

  it.skipIf(!source).each([false,true])("replaces the old spikes and two connected skins and leaves a continuous profile, low=%s",async low=>{
    const { root, proxies, group, parts }=await fixture();
    const { core,ledges }=(await addIceFire(root,proxies,rev,low,{now:()=>0}))!;
    expect(group).toContain(core);
    expect(group).not.toContain(ledges);
    expect(core.material).toBe(ledges.material);
    expect(core.userData.proxyOf).toBe("library");
    expect(core.geometry.index!.count/3).toBeLessThan(2500);
    const lava=verifyClosed(core.geometry);
    expect(lava).toBeGreaterThan(200);
    expect(verifyClosed(ledges.geometry)).toBe(0);
    expect(ledges.geometry.index!.count/3).toBeLessThan(low?7600:18000);
    expect(core.geometry.index!.array).toBeInstanceOf(Uint16Array);
    expect(ledges.geometry.index!.array).toBeInstanceOf(Uint16Array);
    const channel=new Box3(new Vector3(356,212,-1000),new Vector3(377,282,-979));
    const p=ledges.geometry.attributes.position, pt=new Vector3();
    let touches=0;
    for (let i=0;i<p.count;i++) if (channel.containsPoint(pt.fromBufferAttribute(p,i))) touches++;
    expect(touches).toBe(0);
    for (const {mesh,before} of parts) {
      if (mesh.name==="proxylibraryc0") {
        before.fill(0,50655,51408);
        before.fill(0,52359,52413);
        before.fill(0,52416,52893);
        before.fill(0,53199,53910);
        before.fill(0,54228,54888);
      } else if (mesh.name==="proxylibraryglow") before.fill(0,0,129);
      const a=mesh.geometry.index!.array;
      expect(a.length===before.length && a.every((v,i)=>v===before[i])).toBe(true);
    }
    const shader={...ShaderLib.basic,uniforms:{}};
    core.material.onBeforeCompile(shader as Parameters<MeshBasicMaterial["onBeforeCompile"]>[0],{} as WebGLRenderer);
    expect(shader.fragmentShader).toContain("islandLight(vColor,vSectWorld)");
    expect(shader.fragmentShader).toContain("sectGrade( sectTexel )");
    expect(shader.uniforms).toHaveProperty("uIslandDay",SECT_PULL.uSectPullAmount);
    expect(shader.uniforms).toHaveProperty("tIceNoise.value");
    expect(shader.fragmentShader).toContain("glacierLight(q,p,n,v,pixel,sky,moonlit)");
    expect(shader.fragmentShader.indexOf("outgoingLight=islandMagma(vSectWorld,vColor.b,vColor.r)"))
      .toBeGreaterThan(shader.fragmentShader.indexOf("sectGrade( sectTexel )"));
    const banks = core.geometry.attributes.color;
    const hot = new Set<number>();
    for (let i=0;i<banks.count;i++) if (banks.getW(i)===1) hot.add(banks.getZ(i));
    expect(hot.size).toBeGreaterThan(48);
    expect(Math.min(...hot)).toBeLessThan(.08);
    expect(Math.max(...hot)).toBeGreaterThan(.92);
    expect(await addIceFire(root,proxies,rev,low)).toBeUndefined();
    disposeObjects([root]);
  });

  it.skipIf(!source)("accepts the exact index layout left by the peak shrines",async()=>{
    const {root,group,proxies}=await fixture(true);
    await addPeakShrines(root,"global",false,rev,{budgetMs:12000});
    expect(root.userData.peakShrines).toBe(true);
    const g=group.find(x=>x.name==="proxylibraryc0")!.geometry;
    expect(g.index!.count).toBe(54888);
    const before=g.index!.array.slice();
    before.fill(0,50655,51408);
    before.fill(0,52359,52413);
    before.fill(0,52416,52893);
    before.fill(0,53199,53910);
    before.fill(0,54228,54888);
    const result=await addIceFire(root,proxies,rev,false,{now:()=>0});
    expect(result?.core.name).toBe("sect.island.distant");
    expect(g.index!.array.every((v,i)=>v===before[i])).toBe(true);
    disposeObjects([root]);
  });

  it.skipIf(!source)("leaves both originals intact on cancellation or a changed index",async()=>{
    const {root,group,proxies}=await fixture();
    const rock=group.find(x=>x.name==="proxylibraryc0")!.geometry.index!.array;
    const glow=group.find(x=>x.name==="proxylibraryglow")!.geometry.index!.array;
    const before=rock.slice();
    const controller=new AbortController();
    let t=0;
    expect(await addIceFire(root,proxies,rev,false,{
      now:()=>++t,budgetMs:1,signal:controller.signal,pause:async()=>controller.abort(),
    })).toBeUndefined();
    expect(controller.signal.aborted).toBe(true);
    expect(await addIceFire(new Group(),new Map<string,Mesh[]>(),rev,false)).toBeUndefined();
    expect(await addIceFire(root,proxies,{} ,false)).toBeUndefined();
    glow[18]^=1;
    expect(await addIceFire(root,proxies,rev,false)).toBeUndefined();
    expect(rock.every((v,i)=>v===before[i])).toBe(true);
    expect(root.getObjectByName("sect.island.jointed")).toBeUndefined();
    disposeObjects([root]);
  });
});
