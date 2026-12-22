import {
  BufferAttribute, Group, Mesh, ShaderLib, MeshBasicMaterial, Texture, Vector3, type BufferGeometry, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { understoryBed, vergeDistance } from "@/lib/sect/understory-field";
import { createDetailUniforms, prepareBakedMaterial } from "./materials";
import { joinLawn } from "./reflect/terrace";
import { GardenMesh } from "./reflect/garden-mesh";
import { addGateUnderstory } from "./understory-garden";
import { mirrorShoulder } from "./understory-rim";

const revisions = ["5be51197ad5c3cb1", "40349eae47e215e8"];
const time = { value: 1 };

describe("gate meadow", () => {
  it.each([false,true])("keeps both shaded batches on the lawn and clear of the rail (low %s)", async low => {
    const root = new Group(), gate = understoryBed("gate")!;
    await addGateUnderstory(root,time,low,revisions[Number(low)],{ pause: async () => {} });
    expect(root.children.map(m => m.name)).toEqual(["sect.gate.rockery","sect.gate.undergrowth"]);
    let triangles = 0, margin = Infinity, reach = 0;
    for (const { geometry, material } of root.children as Mesh<BufferGeometry, MeshBasicMaterial>[]) {
      const p = geometry.getAttribute("position");
      triangles += geometry.index!.count / 3;
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(geometry.index!.array.every(n => n < p.count)).toBe(true);
      expect(geometry.boundingBox!.min.y).toBeLessThan(gate.y);
      expect(geometry.boundingBox!.max.y).toBeGreaterThan(gate.y+1);
      expect(geometry.boundingBox!.max.y).toBeLessThan(gate.y+2.8);
      for (let i=0; i<p.count; i++) {
        margin = Math.min(margin,vergeDistance(gate,p.getX(i),p.getZ(i)));
        reach = Math.max(reach,Math.hypot(p.getX(i),p.getZ(i)));
      }
      const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader };
      material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as WebGLRenderer);
      expect(shader.uniforms).toMatchObject({ uGardenWater: {value:38.5}, uGardenNight: {value:0}, uGardenTime: time });
      expect(shader.fragmentShader.includes("#define CRAG_SHADOW")).toBe(!low);
      expect(shader.vertexShader.includes("sectGust(position")).toBe(!!material.map);
    }
    expect(margin).toBeGreaterThan(.92);
    expect(reach).toBeLessThan(46);
    expect(triangles).toBeLessThan(low ? 8500 : 18000);
  });

  it("skips an unknown revision, either comparison switch and an interrupted load", async () => {
    const root = new Group();
    for (const query of ["?rockery=0", "?tier=high&understory=0"]) {
      await addGateUnderstory(root,time,false,revisions[0],{},query);
    }
    await addGateUnderstory(root,time,false,"changed");
    await addGateUnderstory(root,time,false,undefined);
    const controller = new AbortController();
    let clock = 0;
    await addGateUnderstory(root,time,false,revisions[0],{
      signal: controller.signal, budgetMs:1, now:() => ++clock,
      pause: async () => { if (clock > 24) controller.abort(); },
    });
    expect(controller.signal.aborted).toBe(true);
    expect(root.children).toHaveLength(0);
  });

  it.each([true,false])("adds contact once on shared ground and preserves its other shading (low %s)", async low => {
    const root = new Group(), mat = new MeshBasicMaterial({name:"baked.gate_A1.detail.ground"});
    mat.userData.detail = "ground";
    prepareBakedMaterial(mat);
    const other = new MeshBasicMaterial({name:"baked.gate_A1.detail.rock"});
    root.add(new Mesh(undefined,mat), new Mesh(undefined,mat), new Mesh(undefined,other));
    const key = mat.customProgramCacheKey(), original = other.customProgramCacheKey();
    await addGateUnderstory(root,time,low,revisions[Number(low)],{ pause:async () => {} });
    expect(other.customProgramCacheKey()).toBe(original);
    expect(mat.customProgramCacheKey()).toBe(key+(low ? "|gate-moss" : "|gate-foot"));
    const shader = { uniforms:{}, vertexShader:ShaderLib.basic.vertexShader, fragmentShader:ShaderLib.basic.fragmentShader };
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as WebGLRenderer);
    expect(shader.fragmentShader.match(/float rockFoot\(/g)).toHaveLength(1);
    expect(shader.fragmentShader).toContain("varying vec3 vSectWorld;");
    expect(shader.fragmentShader).toContain("#include <opaque_fragment>");
    expect(shader.fragmentShader).toContain("#include <fog_fragment>");
    expect("tMeadow" in shader.uniforms).toBe(low);
  });
});

describe("Mirror's exposed shoulders", () => {
  it.each([false,true])("fits the measured cliff outside the rail in the existing garden batches (low %s)", low => {
    const slope = new Mesh(), stone = new GardenMesh(), leaves = new GardenMesh();
    slope.name = "mirrorbakedA1detailrockc0";
    const grow = (query = "") => Array.from(mirrorShoulder(slope,stone,leaves,low,query));
    expect(grow()).toHaveLength(0);
    slope.geometry.setIndex(new BufferAttribute(new Uint16Array(2865),1));
    slope.geometry.setAttribute("position",new BufferAttribute(new Float32Array(1337*3),3));
    expect(grow("?rim=0")).toHaveLength(0);
    expect(grow("?understory=0")).toHaveLength(0);
    expect(grow().length).toBeGreaterThan(2);
    expect(stone.index.length+leaves.index.length).toBeLessThan((low ? 1300 : 3200)*3);
    for (const group of [stone,leaves]) {
      const steps = group.build("mirror",time,low);
      let result = steps.next();
      while (!result.done) result = steps.next();
      const geo = result.value!.geometry;
      const p = geo.getAttribute("position");
      let min = Infinity, stair = 0;
      for (let i=0; i<p.count; ++i) {
        min = Math.min(min, Math.hypot(p.getX(i)+95,p.getZ(i)+185));
        if (p.getX(i)>-79.5 && p.getX(i)<-72.45) stair++;
      }
      expect(min).toBeGreaterThan(51.75);
      expect(geo.boundingBox!.max.y).toBeLessThan(70.75);
      expect(stair).toBe(0);
      expect(geo.index!.array.every(i=>i<p.count)).toBe(true);
    }
  });

  it.each([false,true])("preserves the terrace patch on both ground atlases below the bridge (low %s)", low => {
    const shelf = new Mesh(), stone = new GardenMesh(), leaves = new GardenMesh();
    shelf.name = "mirrorbakedA1detailrockc0";
    shelf.geometry.setIndex(new BufferAttribute(new Uint16Array(2865),1));
    shelf.geometry.setAttribute("position",new BufferAttribute(new Float32Array(1337*3),3));
    const detail = low ? null : createDetailUniforms(new Texture(),{ time,sunDir:new Vector3(0,1,0), rockOctaves:2 });
    const materials = [0,1].map(i => {
      const mat = new MeshBasicMaterial({name:`baked.mirror_A${i}.detail.ground`});
      mat.userData.detail = "ground";
      prepareBakedMaterial(mat,detail);
      const lawn = new Mesh(undefined,mat);
      lawn.name = `mirrorbakedA${i}detailgroundc0`;
      shelf.add(lawn);
      return mat;
    });
    joinLawn(shelf);
    const grow = (query:string) => Array.from(mirrorShoulder(shelf,stone,leaves,low,query));
    grow("?hollow=0");
    expect(materials[0].customProgramCacheKey()).not.toContain("mirror-bank");
    grow("");
    for (const mat of materials) {
      const shader = { uniforms:{}, vertexShader:ShaderLib.basic.vertexShader, fragmentShader:ShaderLib.basic.fragmentShader };
      mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as WebGLRenderer);
      expect(shader.fragmentShader).toContain("gardenLawn(sectTexel, vSectWorld)");
      expect(shader.fragmentShader).toContain("mirrorBank(outgoingLight,vSectWorld)");
      expect(shader.fragmentShader).toContain(low ? "textureGrad(tBankMoss" : "textureGrad(tSectGroundNoise");
      expect("tBankMoss" in shader.uniforms).toBe(low);
    }
  });
});
