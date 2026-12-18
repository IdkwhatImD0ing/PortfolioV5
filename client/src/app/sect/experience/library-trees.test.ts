import { readFileSync, statSync } from "node:fs";
import {
  Group, type InstancedMesh, type Mesh, type MeshBasicMaterial, Raycaster,
  ShaderLib, Vector3, type WebGLRenderer,
} from "three";
import { count, digest, packedTrees } from "./packed-trees.fixture";
import { describe, expect, it } from "vitest";
import { SUNSET_DIR } from "@/lib/sect/night-bake";
import { parseVeg } from "@/lib/sect/veg";
import { hasPlums, pruneLibraryGrove } from "./reflect/library-grove";
import { BANK_TREES, COURT_TREES, hasLibraryTrees, pruneLibraryTrees, RIDGE_TREES, RIM_TREES } from "./library-trees";
import { castsLiveShadow, liveCutout } from "./live-shadow";
import { addPineBoughsSliced, markModeledPines } from "./pine-boughs";
import { pineTrees, treeBudget, treeShade } from "./pine-trees";

const base = "public/sect/full/";
const file = (low: boolean) => base+(low ? "low/" : "")+"library_trees.glb.gz";
const slice = {budgetMs:0,pause:async()=>{}};

async function source(low: boolean) {
  const root = await packedTrees(file(low));
  await pruneLibraryGrove(root,slice);
  expect(hasPlums(root)).toBe(true);
  return root;
}

describe.each([false,true])("library pines, low %s",low=>{
  // This also exercises installations with the optional vegetation
  // batch alone or an unrecognised revision of either source mesh.
  it.each([[true,true],[true,false],[false,true]])("plants only the matched roots (court %s, rim %s)",(near,rim)=>{
    const wood:number[]=[], bark:number[]=[], faces:number[]=[];
    let n = 0, darkest = Infinity, brightest = 0;
    const plan = pineTrees(near,rim,low,wood,bark,faces,(_p,_a,_rise,_size,_sky,sun)=>{
      ++n;
      darkest = Math.min(darkest,sun);
      brightest = Math.max(brightest,sun);
    });
    let step = plan.next();
    while (!step.done) step = plan.next();
    expect(step.value.length>0).toBe(near);
    expect(n).toBe(treeBudget(near,rim,low));
    expect(darkest).toBeLessThan(.1);
    expect(brightest).toBeGreaterThan(.9);
    expect(wood.length).toBe(bark.length);
    expect(bark.every(c=>c>=0 && c<=255)).toBe(true);
    const groups = [COURT_TREES,BANK_TREES,RIM_TREES,RIDGE_TREES];
    for (const sites of groups) {
      const included = sites===COURT_TREES || sites===BANK_TREES ? near : rim;
      for (const [x,y,z,h] of sites) {
        let rooted = false;
        for (let i=0; i<wood.length; i+=3) {
          if (wood[i+1]>y-.02 || wood[i+1]<y-h*.18) continue;
          if ((wood[i]-x)**2+(wood[i+2]-z)**2<(h*.13)**2) {
            rooted = true;
            break;
          }
        }
        expect(rooted).toBe(included);
      }
    }
  });
  const test = it.skipIf(statSync(file(low)).size<1024);
  test("retains every unrelated triangle, including the bamboo behind the left court",async()=>{
    const root = await source(low), before = count(root);
    const [wood,leaf,needle] = root.getObjectByName("treesnearlibrary")!.children as Mesh[];
    const kept = [
      digest(wood,[[99948,4044],[150825,3675],[170475,3195],[176865,3195],[228150,30000]]),
      digest(leaf,[9120,41040,54720,59280].map(i=>[i,2280])),digest(needle,[[0,24000]]),
    ];
    const pair = root.children.find(g=>g.userData.name==="trees.library.pine.broadleaf.v3.sun2")!;
    const matrices = (pair.children as InstancedMesh[]).map(m=>m.instanceMatrix.array.slice(0,16));
    await pruneLibraryTrees(root,slice);
    await pruneLibraryTrees(root,slice);
    expect(hasLibraryTrees(root)).toBe(true);
    expect(count(root)).toEqual({instances:before.instances-16,triangles:before.triangles-40903});
    expect([wood,leaf,needle].map(m=>digest(m))).toEqual(kept);
    expect([wood,leaf,needle].map(m=>castsLiveShadow(m.material))).toEqual([true,false,false]);
    (pair.children as InstancedMesh[]).forEach((m,i)=>{
      expect(m.count).toBe(1);
      expect(m.instanceMatrix.array.slice(0,16)).toEqual(matrices[i]);
    });
    const scene = new Group();
    const shoots = (await addPineBoughsSliced([scene,root],"library",{value:0},low,slice))!;
    const bark = root.getObjectByName("library.boughs") as Mesh;
    expect(treeShade(scene)).toBe(treeShade(root));
    expect(treeShade(scene)?.length).toBeGreaterThan(5);
    expect(shoots.geometry.index!.count/6).toBeGreaterThanOrEqual(treeBudget(true,true,low));
    expect(liveCutout(shoots.material)).toBe(shoots.material);
    const material = bark.material as MeshBasicMaterial;
    const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.fragmentShader).toContain(low ? "texture2D(tWetNoise,grainUV)" : "texture2D(tBark, barkUV)");
    expect(shader.uniforms.tWetNoise).toBeDefined();
    expect("tScale" in shader.uniforms).toBe(!low);
    for (const m of [shoots,bark]) {
      expect(castsLiveShadow(m.material)).toBe(true);
      const {index,attributes:{position,color}} = m.geometry;
      expect(position.count).toBe(color.count);
      expect(position.array.every(Number.isFinite)).toBe(true);
      expect(index!.array.every(i=>i<position.count)).toBe(true);
    }
    const p = new Vector3(), v = bark.geometry.attributes.position;
    for (const [x,y,z] of COURT_TREES) {
      let below = false, above = false;
      for (let i=0; i<v.count; i++) {
        p.fromBufferAttribute(v,i);
        if ((p.x-x)**2+(p.z-z)**2<1) {
          if (p.y<y-.18) below = true;
          if (p.y>y+.72) above = true;
        }
      }
      expect(below && above).toBe(true);
    }
    // Samples from the long trunk shadow beyond the left-hand pavilion.
    // Each ray should still reach living wood. Sunlight must get through
    // on the neighbouring strip of unshaded lawn.
    const ray = new Raycaster(new Vector3(),new Vector3(...SUNSET_DIR).normalize(),0,10);
    const blocked = (x:number,z:number)=>{
      ray.ray.origin.set(x,164.624,z);
      return ray.intersectObject(bark,false).length>0;
    };
    expect(blocked(135.464,-806.924)).toBe(true);
    expect(blocked(138.911,-808.216)).toBe(true);
    expect(blocked(140.982,-808.987)).toBe(true);
    expect(blocked(135.348,-806.070)).toBe(false);
    // Previous wood and sprays plus the 40,903 retired triangles.
    expect((shoots.geometry.index!.count+bark.geometry.index!.count)/3).toBeLessThan(low ? 54000 : 80000);
  });

  test("keeps the original layers if the cuts are interrupted or either partner changes",async()=>{
    const root = await source(low);
    const ac = new AbortController();
    const before = count(root);
    const parts = root.getObjectByName("treesnearlibrary")!.children as Mesh[];
    const original = parts.map(m=>m.geometry.index);
    await pruneLibraryTrees(root,{...slice,signal:ac.signal,pause:async()=>ac.abort()});
    expect(ac.signal.aborted).toBe(true);
    expect(hasLibraryTrees(root)).toBe(false);
    if (low) {
      const m = root.children.find(g=>g.userData.name==="trees.library.pine.broadleaf.v3.sun2")!;
      m.children[1].position.z += 1;
    } else {
      parts[2].geometry.index!.array[23999] = 16000;
    }
    await pruneLibraryTrees(root,slice);
    expect(count(root)).toEqual(before);
    expect(hasLibraryTrees(root)).toBe(false);
    expect(treeShade(root)).toBeUndefined();
    parts.forEach((m,i)=>expect(m.geometry.index).toBe(original[i]));
  });
});

it.skipIf(statSync(base+"veg/library.veg").size<1024)("excludes just the eastern lip and ridge from the far crowns",()=>{
  const data = parseVeg(new Uint8Array(readFileSync(base+"veg/library.veg")).buffer);
  const before = data.flags.slice();
  markModeledPines(data,"library");
  const delta = Array.from(data.flags, (value,i)=>value===before[i] ? -1 : i).filter(i=>i!==-1);
  expect(delta).toEqual([
    ...Array.from({length:21},(_,i)=>3226+i),
    ...Array.from({length:25},(_,i)=>4564+i),
    ...Array.from({length:21},(_,i)=>5001+i),5032,5033,
  ]);
});
