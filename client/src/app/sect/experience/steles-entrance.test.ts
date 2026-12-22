import { readFileSync, statSync } from "node:fs";
import {
  DoubleSide, Group, LessEqualCompare, Material, Mesh, Raycaster, ShaderLib, Triangle, Vector3,
  type DepthTexture, type WebGLRenderer,
} from "three";
import { describe,expect,it } from "vitest";
import { joineryFixture } from "./joinery.fixture";
import { castsLiveShadow } from "./live-shadow";
import { SECT_ENV, SECT_LIVE } from "./materials";
import { disposeObjects } from "./prepare";
import { SteleCarver } from "./steles-carving";
import { crane } from "./steles-cranes";
import { addStelesEntrance } from "./steles-entrance";

const manifest=JSON.parse(readFileSync("public/sect/full/manifest.json","utf8"));
const rev=(low:boolean)=>manifest.rev[(low ? "low/" : "")+"steles.glb.gz"];

describe("relief at the entrance to the stele court",()=>{
  it.each([false,true])("keeps the red crown above the eye on either wing stroke, low %s",low=>{
    for(const descending of [false,true]) {
      const w=new SteleCarver(low,2200);
      crane(w,descending);
      let crown=-Infinity,eye=-Infinity;
      for(let i=0;i<w.v*3;i+=3) {
        // Only the face sits in the inner two metres of the flight.
        if(Math.abs(w.positions[i])>2) continue;
        if(w.pigments[i]>200 && w.pigments[i+1]<30) crown=Math.max(crown,w.positions[i+1]);
        if(w.pigments[i]>200 && w.pigments[i+1]>100) eye=Math.max(eye,w.positions[i+1]);
      }
      expect(Number.isFinite(eye)).toBe(true);
      expect(crown-eye).toBeGreaterThan(.04);
    }
  });

  it("leaves the original alone on a revision change or an interrupted arrival",async()=>{
    const root=new Group(), controller=new AbortController();
    await addStelesEntrance(root,false,"unknown",{});
    expect(root.children).toHaveLength(0);
    await addStelesEntrance(root,false,rev(false),{
      budgetMs:0, signal:controller.signal, pause:async()=>controller.abort(),
    });
    expect(controller.signal.aborted).toBe(true);
    expect(root.children).toHaveLength(0);
  });

  it.each([false,true])("uses one normally wound batch with shared lighting, low %s",async low=>{
    const root=new Group();
    await addStelesEntrance(root,low,rev(low),{ now:()=>0 });
    await addStelesEntrance(root,low,rev(low),{});
    expect(root.children).toHaveLength(1);
    const model=root.children[0] as Mesh, g=model.geometry;
    expect(model.matrixAutoUpdate).toBe(false);
    expect(g.index!.array).toBeInstanceOf(Uint16Array);
    const {position:p,normal:n,bay,color}=g.attributes;
    expect([n.count,bay.count,color.count]).toEqual([p.count,p.count,p.count]);
    expect(p.count).toBeLessThan(65535);
    const ix=g.index!.array;
    expect(ix.length/3).toBeLessThan(low ? 14000 : 38000);
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),face=new Vector3(),sum=new Vector3(),v=new Vector3();
    let invalid=0;
    for(let i=0;i<ix.length;i+=3) {
      Triangle.getNormal(a.fromBufferAttribute(p,ix[i]),b.fromBufferAttribute(p,ix[i+1]),c.fromBufferAttribute(p,ix[i+2]),face);
      sum.set(0,0,0);
      for(let j=0;j<3;j++)sum.add(v.fromBufferAttribute(n,ix[i+j]));
      if(!(face.dot(sum)>.001))invalid++;
    }
    expect(invalid).toBe(0);
    expect(castsLiveShadow(model.material)).toBe(true);
    const shader={...ShaderLib.basic,uniforms:{}} as Parameters<Material["onBeforeCompile"]>[0];
    (model.material as Material).onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.fragmentShader.match(/varying vec3 vSectWorld;/g)).toHaveLength(1);
    expect(shader.fragmentShader.match(/uniform sampler2D tSectSky;/g)).toHaveLength(1);
    const glaze=shader.fragmentShader.indexOf("diffuseColor.rgb=stelePaint");
    expect(glaze).toBeGreaterThan(0);
    expect(glaze).toBeLessThan(shader.fragmentShader.indexOf("vec3 sectTexel = diffuseColor.rgb"));
    expect(shader.uniforms.tSectSky).toBe(SECT_ENV.tSectSky);
    if(low) {
      expect(shader.uniforms.tCragShadow).toBeUndefined();
      expect(shader.uniforms.tFinishScan).toBeUndefined();
    } else {
      expect(shader.uniforms.tFinishScan).toBeDefined();
      expect(shader.uniforms.uCragMatrix).toBe(SECT_LIVE.uSectLiveSunShadowMatrix);
      expect((shader.uniforms.tCragShadow.value as DepthTexture).compareFunction).toBe(LessEqualCompare);
    }
    disposeObjects([root]);
  });
});

describe.skipIf(statSync("public/sect/full/steles.glb.gz").size<1024)("the shipped paifang",()=>{
  it.each([false,true])("seats in front of the boarded bays and keeps the flight path clear, low %s",async low=>{
    const {root,parts}=await joineryFixture(low ? "low/" : "","steles",(name,_,node)=>
      name==="baked.steles_A0" && /^steles\.baked\.A0\.c[456]$/.test(node));
    expect(parts).toHaveLength(3);
    await addStelesEntrance(root,low,rev(low),{ now:()=>0 });
    const model=root.getObjectByName("steles.entrance") as Mesh;
    root.updateMatrixWorld(true);
    const original=parts.map(({mesh})=>mesh);
    // The position-only fixture leaves material defaults intact. The
    // original steles_A0 atlas is flagged doubleSided in both exports.
    for(const mesh of original) mesh.material.side=DoubleSide;
    const ray=new Raycaster();
    for(const sign of [-1,1]) {
      ray.ray.direction.set(0,0,-sign).transformDirection(model.matrixWorld);
      for(const [x,y] of [[0,17.52],[-3.3,17.52],[1.64,15.78],[11.59,13.2],[-11.73,11.94],[9.04,14.58]]) {
        ray.ray.origin.set(x,y,2*sign).applyMatrix4(model.matrixWorld);
        const hit=ray.intersectObject(model,false)[0];
        const behind=ray.intersectObjects(original,false)[0];
        expect(behind, [x,y,sign].join("/")).toBeDefined();
        expect(behind.distance-hit.distance).toBeGreaterThan(.007);
        expect(behind.distance-hit.distance).toBeLessThan(.4);
      }
      for(const [x,y] of [[0,15.29],[-4.2,15.23],[4.2,15.23],[-11.24,11.44],[11.24,11.44]]) {
        ray.ray.origin.set(x,y,2*sign).applyMatrix4(model.matrixWorld);
        expect(ray.intersectObject(model,false)).toHaveLength(0);
      }
    }
    // From the low passing angle the square end of a baked shadow used
    // to show through the joint on the inner column. Check the shoulder
    // from there as well as from the opposite side of the flight path.
    for(const sign of [-1,1]) {
      ray.ray.origin.set(sign*2.546,9.183,12.059).applyMatrix4(model.matrixWorld);
      ray.ray.direction.set(sign*6.938,14.363,.346).applyMatrix4(model.matrixWorld).sub(ray.ray.origin).normalize();
      const shoulder=ray.intersectObject(model,false)[0];
      const shaft=ray.intersectObjects(original,false)[0];
      expect(shaft.distance-shoulder.distance).toBeGreaterThan(.025);
    }
    for(const {mesh,before} of parts) {
      const current=mesh.geometry.index!.array;
      expect(current.length).toBe(before.length);
      expect(current.every((v,i)=>v===before[i])).toBe(true);
    }
    disposeObjects([root]);
  });
});
