import { statSync } from "node:fs";
import {
  Box3, BufferAttribute, DepthTexture, InstancedMesh, LessEqualCompare, Material, Mesh, Raycaster, ShaderLib, Triangle, Vector3, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { addGateBay } from "./gate-bay";
import { getGateBayGeometry } from "./gate-bay-geometry";
import { finishGateStock } from "./gate-finishing";
import { gateLandscapeGeometry, gateLandscapeStation } from "./gate-landscape";
import { fretStations, gateScreenGeometry } from "./gate-screen-geometry";
import { installGateScreens } from "./gate-screens";
import { joineryFixture } from "./joinery.fixture";
import { castsLiveShadow } from "./live-shadow";
import { SECT_LIVE } from "./materials";
import { disposeObjects } from "./prepare";
import { addRoofCraft } from "./ridge";
import { separateLattice } from "./ridge-sites";

describe("pierced dragon screens", () => {
  it.each([[false,false],[true,false],[false,true],[true,true]])("forms closed relief with consistent winding, low %s, outer %s", (low,small) => {
    const g = gateScreenGeometry(low,small), ix = g.index!.array;
    const { position:p, normal:n, bay, color } = g.attributes;
    expect([n.count,bay.count,color.count]).toEqual([p.count,p.count,p.count]);
    expect(ix.length/3).toBeLessThan(low ? 3600 : 11000);
    expect(p.count).toBeLessThan(65535);
    // Weld the flat faces of the rebate only for the edge check. The draw
    // needs distinct normals on both sides of those arrises.
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),face=new Vector3(),v=new Vector3(),mean=new Vector3();
    const weld=new Map<string,number>();
    const ids = Array.from({length:p.count},(_,i)=>{
      const tag = v.fromBufferAttribute(p,i).toArray().join(",");
      if(!weld.has(tag)) weld.set(tag,i);
      return weld.get(tag)!;
    });
    const edges = new Map<number, number>();
    let bad=0;
    for(let i=0;i<ix.length;i+=3) {
      Triangle.getNormal(a.fromBufferAttribute(p,ix[i]),b.fromBufferAttribute(p,ix[i+1]),c.fromBufferAttribute(p,ix[i+2]),face);
      mean.set(0,0,0);
      for(let j=0;j<3;j++) {
        const id = ix[i+j];
        mean.add(v.fromBufferAttribute(n,id));
        const u=ids[id],w=ids[ix[i+(j+1)%3]], key=Math.min(u,w)*p.count+Math.max(u,w);
        edges.set(key,(edges.get(key)??0)+(u<w ? 1 : -1));
      }
      if (!(face.dot(mean)>0)) bad++;
    }
    expect(bad).toBe(0);
    expect(new Set(edges.values())).toEqual(new Set([0]));
    const frames = fretStations();
    expect(frames).toHaveLength(4);
    for(const station of frames) {
      const box = g.boundingBox!.clone().applyMatrix4(station);
      const ctr = box.getCenter(a);
      expect(station.determinant()).toBeGreaterThan(0);
      expect(ctr.z).toBeCloseTo(12);
      expect(box.min.y).toBeLessThan(ctr.y-.84);
      expect(box.max.y).toBeGreaterThan(ctr.y+.84);
      expect(Math.abs(ctr.y-53.2)<.001 || Math.abs(ctr.y-50.56)<.001).toBe(true);
    }
    g.dispose();
  });
});

describe("reverse landscape",()=>{
  it.each([false,true])("keeps the panel inside the reverse field and each flute facing outward, low %s", low=>{
    const g=gateLandscapeGeometry(low), station=gateLandscapeStation();
    const {position,normal,bay}=g.attributes,ix=g.index!.array;
    const box = new Box3(),point = new Vector3();
    const seam = (p:typeof position,from:number)=>{
      const knots: number[][] = [];
      for(let i=from;i<p.count;i++){
        point.fromBufferAttribute(p,i);
        if(Math.abs(point.x)>3.7 && point.y<55.4 && point.y>53.9 &&
          Math.abs(point.z-12.2)<.0001) knots.push(point.toArray());
      }
      return knots.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    };
    g.applyMatrix4(station);
    const front=getGateBayGeometry(low,undefined,finishGateStock);
    const back=seam(position,g.userData.panelVertices);
    expect(back).toHaveLength(low?72:218);
    expect(back).toEqual(seam(front.attributes.position,0));
    front.dispose();
    for(let i=0;i<g.userData.panelVertices;i++)box.expandByPoint(point.fromBufferAttribute(position,i));
    expect(box.max.x).toBeLessThan(6.05);
    expect(box.min.x).toBeGreaterThan(-6.05);
    expect(box.max.y).toBeLessThan(58.84);
    expect(box.min.y).toBeGreaterThan(56.2);
    expect(box.max.z).toBeGreaterThan(11.815);
    expect(box.min.z).toBeGreaterThan(11.5);
    expect(ix.length/3).toBeLessThan(low ? 6700 : 21500);
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),face=new Vector3(),sum=new Vector3(),v=new Vector3();
    let invalid=0,shell=0;
    for(let i=0;i<ix.length;i+=3) {
      Triangle.getNormal(a.fromBufferAttribute(position,ix[i]),b.fromBufferAttribute(position,ix[i+1]),c.fromBufferAttribute(position,ix[i+2]),face);
      sum.set(0,0,0);
      for(let j=0;j<3;j++)sum.add(v.fromBufferAttribute(normal,ix[i+j]));
      if(!(face.dot(sum)>.001))invalid++;
      if(bay.getW(ix[i]))shell++;
    }
    expect(invalid).toBe(0);
    expect(shell).toBeGreaterThan(20);
    g.dispose();
  });
});

describe.skipIf(statSync("public/sect/full/gate.glb.gz").size<1024)("the two gate exports",()=>{
  it.each([false,true])("replaces only the four measured recesses and keeps the pick hull, low %s",async low=>{
    const {root,parts} = await joineryFixture(low?"low/":"","gate",(name,count,node)=>
      name==="baked.craft.gate" || (node==="hotspot.gate" && [154593,143320,64034].includes(count)));
    const craft=parts.find(p=>p.mesh.name==="baked.craft.gate")!.mesh.geometry;
    craft.setIndex(new BufferAttribute(craft.index!.array.subarray(8*(2436+242*180)),1));
    const plate=parts.find(p=>p.mesh.geometry.attributes.position.count===154593)!.mesh;
    const picks: Mesh[] = [plate];
    expect(separateLattice(plate,picks)).toBe(false);
    addGateBay(root,low);
    addRoofCraft(root,low,picks);
    const old=plate.geometry.index!.array.slice();
    const before=picks.length;
    expect(old.length).toBe(267093);
    const index=plate.geometry.index!.array;
    index[125807]^=1;
    expect(separateLattice(plate,picks)).toBe(false);
    index[125807]^=1;
    installGateScreens(root,low,picks);
    installGateScreens(root,low,picks);
    expect(plate.geometry.index!.count).toBe(old.length-31377);
    expect(picks).toHaveLength(before+1);
    const original=picks.at(-1)!;
    expect(original.geometry.index!.count).toBe(31377);
    expect(castsLiveShadow(original.material)).toBe(false);
    const model=root.getObjectByName("gate.twin.dragons") as InstancedMesh;
    const flower=root.getObjectByName("gate.lotus") as InstancedMesh;
    const panel=root.getObjectByName("gate.landscape") as Mesh;
    expect([model.count,flower.count]).toEqual([2,2]);
    expect(flower.geometry.index!.count).toBeLessThan(model.geometry.index!.count);
    expect(panel.material).toBe(model.material);
    expect(flower.material).toBe(model.material);
    expect(castsLiveShadow(model.material)).toBe(true);
    const shader={...ShaderLib.basic,uniforms:{}};
    (model.material as Material).onBeforeCompile(shader as Parameters<Material["onBeforeCompile"]>[0],{} as WebGLRenderer);
    const samplers=[...shader.fragmentShader.matchAll(/uniform\s+(?:highp\s+)?sampler\w+\s+(\w+)\s*;/g)].map(m=>m[1]);
    expect(new Set(samplers).size).toEqual(samplers.length);
    expect(samplers.length).toBeLessThanOrEqual(16);
    expect(samplers.includes("tGateTransport")).toBe(!low);
    for (const key of ["tSectLiveSunShadow", "tSectLiveShadow"] as const) {
      const bound = (shader.uniforms as Record<string,{value: DepthTexture}>)[key];
      if (low) {
        expect(bound).toBeUndefined();
        continue;
      }
      const slot = SECT_LIVE[key], old = slot.value;
      const map = new DepthTexture(2,2);
      map.compareFunction = LessEqualCompare;
      try {
        slot.value = null;
        expect(bound.value.isDepthTexture).toBe(true);
        expect(bound.value.compareFunction).toBe(LessEqualCompare);
        slot.value = map;
        expect(bound.value).toBe(map);
        slot.value = null;
        expect(bound.value.isDepthTexture).toBe(true);
        expect(bound.value).not.toBe(map);
      } finally {
        slot.value = old;
        map.dispose();
      }
    }
    root.updateMatrixWorld(true);
    // Every hole between the rods has clear air on the other side and
    // picking still lands on the landmark, through that same hole.
    const ray=new Raycaster();
    for(const facing of [-1,1]) {
      let holes=0;
      for(const station of fretStations()) {
        for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++) {
          const p = new Vector3(.513*i,.298*j,1.1*facing).applyMatrix4(station);
          ray.set(p,new Vector3(0,0,-facing));
          if (ray.intersectObjects([model,flower],false).length) continue;
          expect(ray.intersectObject(original,false).length).toBeGreaterThan(0);
          expect(ray.intersectObject(plate,false)).toHaveLength(0);
          holes++;
        }
      }
      expect(holes).toBeGreaterThan(12);
    }
    disposeObjects([root]);
  });
});
