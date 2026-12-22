import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { Matrix4, Mesh, PlaneGeometry, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { craneAttitude, craneShape, CRANE_VERTEX } from "@/lib/sect/crane";
import { craneFlights } from "@/lib/sect/fx";
import { forgeMode } from "@/lib/sect/forge-shadow";
import { LIVE_LOOK, liveStep, liveStopKept } from "@/lib/sect/live";
import type { LoadedSet } from "./assets";
import { forgeCaster, ForgeShadow, ORBIT_VIEW, prepareForgeCaster } from "./forge-shadow";
import { FOOT_Y, gatePostGeometry, GATE_POSTS } from "./gate-post-geometry";
import type { IdlePlan } from "./idle";

describe("gate threshold", () => {
  it("keeps a closed circumference with separate strip UVs and outward winding on all six skins", () => {
    const g = gatePostGeometry(), { position:p, uv, normal:n } = g.attributes;
    const width = 97, rows = 19;
    expect(p.count).toBe(width*rows*GATE_POSTS.length);
    const at = (i:number) => new Vector3().fromBufferAttribute(p,i);
    const index = g.index!;
    let worst = 1;
    for (let i=0; i<index.count; i+=3) {
      const k = index.getX(i), a = at(k);
      const face = at(index.getX(i+1)).sub(a).cross(at(index.getX(i+2)).sub(a)).normalize();
      worst = Math.min(worst, face.dot(new Vector3().fromBufferAttribute(n,k)));
    }
    expect(worst).toBeGreaterThan(.999);
    for (const [j,[x,h]] of GATE_POSTS.entries()) {
      for (let r=0; r<rows; ++r) {
        const i = (j*rows+r)*width;
        expect(at(i)).toEqual(at(i+width-1));
        expect(uv.getX(i)).toBeCloseTo(j/6,6);
        expect(uv.getX(i+width-1)).toBeCloseTo((j+1)/6,6);
        expect(at(i).x).toBeCloseTo(x,5);
        expect(at(i).z).toBeLessThan(12);
        expect(at(i).y).toBeCloseTo(40+h+(FOOT_Y-40-h)*r/(rows-1),4);
      }
    }
    g.dispose();
  });

  it("keeps the lamp session on both edges of the real bridge handoff and reuses it on rapid reversal", () => {
    const areas = [{id:"gate",frameStart:1,frameEnd:165},{id:"mirror",frameStart:166,frameEnd:286}];
    const select = (f: number, lit: string) =>
      liveStopKept(f,areas,["gate","mirror"],lit,LIVE_LOOK.handover.stayFrames)?.id;
    expect([155.99,156,165,165.4,175,175.01].map(f=>select(f,"gate")))
      .toEqual(["gate","gate","gate","gate","gate","mirror"]);
    expect([175,165.4,165,156,155.99].map(f=>select(f,"mirror")))
      .toEqual(["mirror","mirror","mirror","mirror","gate"]);
    const tick = {lit:{stop:"gate",fading:false},mix:.92,starting:null,here:"mirror",set:{},ready:true,failed:false,passing:false};
    expect(liveStep(tick)).toBe("fade");
    expect(liveStep({...tick,lit:{...tick.lit,fading:true},mix:.68,here:"gate"})).toBe("resume");
  });
});

function rotor(): IdlePlan["rigid"][number] {
  return {
    name:"forge.ring",angle:0,clock:0,axis:new Vector3(0,1,0),pivot:new Vector3(),speed:.1,bob:.2,pauseOn:null,
    groups:[-5,3].map(x=>{
      const base = new Matrix4().makeTranslation(x,101,-332);
      const m = new Mesh(new PlaneGeometry(2,2));
      m.matrixWorld.copy(base);
      return {meshes:[{m,base,parentInv:new Matrix4()}],box:null,bobPhase:0};
    }),
  };
}

describe("the moving blocker map", () => {
  it("shares a rigid transform per group, independently of source and camera visibility", () => {
    const ring = rotor();
    expect(forgeCaster(ring)).toBeNull();
    expect([...prepareForgeCaster(ring)]).toHaveLength(2);
    const caster = forgeCaster(ring)!;
    expect(caster.geometry.instanceCount).toBe(2);
    expect([...caster.geometry.attributes.groupIndex.array]).toEqual([0,0,0,0,1,1,1,1]);
    const second = ring.groups[1].meshes[0].m;
    second.visible=false;
    second.matrixWorld.premultiply(new Matrix4().makeTranslation(3,-2,4));
    caster.place();
    expect(caster.motion[0].equals(new Matrix4())).toBe(true);
    expect(caster.motion[1].equals(new Matrix4().makeTranslation(3,-2,4))).toBe(true);
    caster.dispose();
    expect(forgeMode("",false)).toBe("disc");
    expect(forgeMode("?forgeShadow=0",true)).toBe("0");
    expect(forgeMode("?forgeShadow=disc",true)).toBe("disc");
  });

  it("redraws for bob alone, holds still when paused and releases on eviction", () => {
    const ring = rotor();
    Array.from(prepareForgeCaster(ring));
    const area = {id:"forge",ready:true,drawn:true,idle:{rigid:[ring]}} as LoadedSet;
    const state = new ForgeShadow("high");
    const gl = {
      getClearAlpha:()=>1,getClearColor:()=>{},getRenderTarget:()=>null,setRenderTarget:()=>{},
      setClearColor:()=>{},clear:()=>{},render:()=>{},autoClear:true,
    } as unknown as WebGLRenderer;
    try {
      state.update(gl,[area],352);
      state.update(gl,[area],353);
      expect(state.renders).toBe(1);
      expect(gl.autoClear).toBe(true);
      expect(ORBIT_VIEW.uOrbit.value.x).toBe(1);
      ring.clock+=.1;
      state.update(gl,[area],353);
      expect(state.renders).toBe(2);
      state.update(gl,[area],485);
      expect(ORBIT_VIEW.uOrbit.value.x).toBeCloseTo(11/24,5);
      state.update(gl,[],354);
      expect(state.target).toBeUndefined();
      expect(ORBIT_VIEW.tOrbit.value).toBeNull();
    } finally { state.dispose(); }
  });
});

describe("sky", () => {
  it("banks both ways with the flight direction, with consistent paired flight feathers", () => {
    const f = craneFlights([[0,40,0]],1)[0];
    const a = craneAttitude(f,0), b = craneAttitude({...f,speed:-f.speed},0);
    expect(a.roll).toBeCloseTo(-b.roll,7);
    expect(a.pitch).toBeCloseTo(-b.pitch,7);
    const g = craneShape();
    expect(g.attributes.position.count).toBe(g.attributes.iPlume.count);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeCloseTo(-g.boundingBox!.min.x,4);
    expect(g.boundingBox!.max.x).toBeGreaterThan(1.12);
    expect(CRANE_VERTEX.match(/{/g)?.length).toBe(CRANE_VERTEX.match(/}/g)?.length);
    g.dispose();
  });

  it("packs the four-channel valley and the periodic detail in the WebGL upload order", () => {
    const cells = 192*96*320;
    const buf = gunzipSync(readFileSync(resolve(__dirname,"../../../../public/sect/fx/cloud-banks.bin.gz")));
    expect(buf.byteLength).toBe(4*cells+64**3);
    let full=0, skips=0, overlap=0;
    for(let i=0;i<4*cells;i+=4) {
      if(buf[i]) full++;
      if(buf[i+3]) skips++;
      if(buf[i] && buf[i+3]) overlap++;
    }
    expect(full).toBeGreaterThan(cells/100);
    expect(skips).toBeGreaterThan(cells/4);
    expect(overlap).toBe(0);
  });
});
