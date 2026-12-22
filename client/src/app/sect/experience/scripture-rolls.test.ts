import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import {
  type BufferGeometry, Matrix4, Mesh, type MeshBasicMaterial, PropertyBinding,
  ShaderLib, Vector3, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { idleMovers, planIdle, updateIdle } from "./idle";
import { joineryFixture } from "./joinery.fixture";
import { liveCasters } from "./live-shadow";
import type { HotspotEntry } from "./prepare";
import { prepareRolls } from "./scripture-rolls";
import { scrollFrame, scrollPlanes, scrollProjection } from "./scripture-shadow";

const target: HotspotEntry = {
  id:"library",label:"Scripture Pavilion",chunk:"library",uniform:{value:0},
  center:[132.13,186.84,-768.63],size:[26.112,44.57919,26.11206],
};

function finish<T>(g: Generator<void,T>) {
  let step = g.next();
  while (!step.done) step = g.next();
  return step.value;
}

function topology(g: BufferGeometry) {
  const ix = g.index!.array, {position,normal,inlay} = g.attributes;
  const p = new Vector3(), a = p.clone(), b = p.clone(), n = p.clone();
  let faults = 0;
  for (let i=0; i<ix.length; i+=3) {
    const j = ix[i], k = ix[i+1], r = ix[i+2];
    p.fromBufferAttribute(position,j);
    a.fromBufferAttribute(position,k).sub(p);
    b.fromBufferAttribute(position,r).sub(p);
    n.fromBufferAttribute(normal,j).add(p.fromBufferAttribute(normal,k)).add(p.fromBufferAttribute(normal,r));
    if (!(a.cross(b).dot(n)>0) || inlay.getZ(j)!==inlay.getZ(k) || inlay.getZ(j)!==inlay.getZ(r)) faults++;
  }
  return faults;
}

describe("inscribed handscrolls",()=>{
  it("matches the three CPU-projected text channels",()=>{
    const tex = readFileSync("public/sect/fx/scripture-ink.webp");
    expect(tex.toString("ascii",12,16)).toBe("VP8L");
    expect(1+(tex.readUInt32LE(21)&16383)).toBe(768);
    expect(1+((tex.readUInt32LE(21)>>14)&16383)).toBe(288);
    expect(createHash("sha256").update(tex).digest("hex")).toBe(
      "79f9d3391f687f414a470b054474c81a1fe430b04dcfba9065bf60f564f3c1b3");
  });

  it.skipIf(statSync("public/sect/full/library.glb.gz").size<1024).each(["","low/"])(
    "retains the smaller books, page orientation and idle transform at %s",async tier=>{
      const {root,parts} = await joineryFixture(tier,"library",(name,n,node)=>
        !node.startsWith("hotspot") && (name==="baked.library_A0" || n===3696 || n===232464));
      for (const {mesh} of parts) mesh.name = PropertyBinding.sanitizeNodeName(mesh.name);
      const idle = planIdle("library",root,new Map(),new Map([["library",target]]));
      const rig = finish(scrollPlanes(root));
      if (!rig) throw Error("No rollers");
      const shadow = scrollProjection(rig), original = shadow.value.slice();
      const moving = [...idleMovers(idle)].filter(m=>m instanceof Mesh);
      const count = ()=>moving.reduce((n,m)=>n+m.geometry.index!.count/3,0);
      expect(count()).toBe(470180);
      const heroes = moving.find(m=>m.geometry.attributes.position.count===232464)!;
      const ix = heroes.geometry.index!.array, remembered = ix[21];
      ix[21]++;
      expect(finish(prepareRolls(root,rig.planes,!!tier))).toBeUndefined();
      ix[21] = remembered;
      const mount = finish(prepareRolls(root,rig.planes,!!tier));
      expect(count()).toBe(470180);
      expect(mount).toBeDefined();
      mount!();
      expect(count()).toBe(tier ? 17190:25822);
      expect(moving.filter(m=>m.visible)).toHaveLength(12);
      expect(rig.source.geometry.index!.count).toBe(2592);
      // Independent spatial selection of every source triangle
      // outside the 13 measured mounting volumes on the original rig.
      const books = createHash("sha256");
      const volumes = moving.filter(m=>m!==heroes && m.visible).map(m=>m.geometry);
      for (const g of volumes.sort((a,b)=>a.attributes.position.count-b.attributes.position.count)) {
        books.update(Uint32Array.from([g.attributes.position.count])).update(g.index!.array);
      }
      expect(books.digest("hex")).toBe("0e554db65db778a22450b07e3557d419ba6ec03f87ac1faa5e8ea14b9bcd6e72");
      expect(topology(heroes.geometry)).toBe(0);
      const active = liveCasters([root],idleMovers(idle));
      expect(active).not.toContain(heroes);
      const mat = heroes.material as MeshBasicMaterial;
      const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.uniforms.tScrollInk).toBeDefined();
      expect(shader.fragmentShader).toContain("mountedScroll(vColor.rgb)");
      const glyphInverse = heroes.matrixWorld.clone().invert();
      const {position,inlay} = heroes.geometry.attributes;
      const stride = position.count/13;
      let miss = 0;
      const p = new Vector3(), local = new Matrix4();
      for (let t=0; t<640; ++t) {
        updateIdle(idle,t*.1,.1,false,()=>false);
        if (t%10!==0) continue;
        // Express every inscribed vertex in the coordinate frame of
        // the moving roller pair, independently of the glyph carrier.
        const pose = new Matrix4().multiplyMatrices(rig.source.matrixWorld,rig.inverse);
        for (let i=0; i<13; ++i) {
          local.multiplyMatrices(pose,scrollFrame(rig.planes[i])).invert().multiply(heroes.matrixWorld);
          for (let j=i*stride; j<(i+1)*stride; ++j) {
            if (inlay.getZ(j)!==5+i%3) continue;
            p.fromBufferAttribute(position,j).applyMatrix4(local);
            miss = Math.max(miss,Math.abs(p.x-inlay.getX(j)),Math.abs(p.y-inlay.getY(j)));
          }
        }
      }
      expect(idle.rigid.find(r=>r.name==="library.spiral")!.angle).toBeGreaterThan(2*Math.PI);
      expect(miss).toBeLessThan(.0001);
      updateIdle(idle,0,0,true,()=>false);
      expect(shadow.value).toEqual(original);
      expect(heroes.matrixWorld.clone().multiply(glyphInverse).elements[0]).toBeCloseTo(1);
    });
});
