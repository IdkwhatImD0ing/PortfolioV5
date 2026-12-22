import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { MeshoptDecoder } from "meshoptimizer";
import { DoubleSide, Mesh, Raycaster, ShaderLib, Vector3, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { ARENA_HANGS, hangStill } from "@/lib/sect/idle";
import { planIdle } from "../idle";
import { cragUniforms } from "../crags";
import { ARENA_RAILS, clearArenaBridge, hasArenaBank, prepareArenaBeds, RAIL_STEP, railRadius } from "./arena-bank";
import { addArenaGarden } from "./arena-beds";
import { arenaDrum } from "./arena-skirting";
import { abutment, BRIDGE_LEDGES, bridgeFoot, departure, rearBank } from "./arena-landing";
import { lowFacing, lowPaving, shadeLowFacing } from "./arena-low";
import { arenaPavilions } from "./arena-pavilion";
import { arenaStands } from "./arena-stands";
import { polar } from "./arena-stonework";
import { GardenMesh } from "./garden-mesh";

function testMesh(low: boolean) {
  const stone = new GardenMesh();
  Array.from(arenaDrum(stone,low));
  Array.from(arenaStands(stone,low));
  const build = stone.build("arena",{value:0},low);
  let next = build.next();
  while (!next.done) next=build.next();
  return next.value!;
}

function top(m: Mesh, angle: number, r: number) {
  const {x,z} = polar(angle,r);
  return new Raycaster(new Vector3(x,130,z),new Vector3(0,-1,0)).intersectObject(m)[0]?.point.y;
}

// Retain material classification, but skip texture decode in Node.
async function readArena(path: string) {
  const data = gunzipSync(readFileSync(path));
  const len = data.readUInt32LE(12);
  const json = JSON.parse(data.toString("utf8",20,len+20));
  json.materials = json.materials.map(({name,extras}: {name: string; extras?: unknown})=>({name,extras}));
  delete json.images;
  delete json.textures;
  data.write(JSON.stringify(json).padEnd(len),20,len);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene} = await loader.parseAsync(new Uint8Array(data).buffer,"");
  scene.updateMatrixWorld(true);
  return scene;
}

it("reuses the existing high-tier rock relief and lichen textures",()=>{
  const source = cragUniforms("baked.craft.mirror.rock");
  const stone = cragUniforms("baked.craft.arena.rock");
  expect(stone.tSplit).toBe(source.tSplit);
  expect(stone.tLichen).toBe(source.tLichen);
  expect(stone.uLichen).toBe(source.uLichen);
  expect(stone.uSplit).toBe(source.uSplit);
});

describe.each([false,true])("Arena spectator terrace, low %s",low=>{
  it("grounds each seat and preserves all sixty aisle treads",()=>{
    const m = testMesh(low);
    const g = m.geometry;
    expect(g.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(g.index!.array.every(i=>i<g.attributes.position.count)).toBe(true);
    expect(g.index!.count/3).toBeLessThan(low ? 18000 : 29000);
    for (const angle of [-76,-45,-14]) {
      for (let j=0; j<20; ++j) {
        const y = top(m,angle,33.62+.26*j);
        expect(y).toBeCloseTo(119.65+.17*(j+1)+.027,1);
      }
    }
    for (const angle of [-87,-57,-33,-5]) {
      for (let row=0; row<4; row++) {
        const r = 34.8+row*1.3;
        const step = top(m,angle,r-.316)!, seat = top(m,angle,r+.09)!;
        expect(seat-step).toBeGreaterThan(.391);
        expect(seat-step).toBeLessThan(.476);
        expect(seat).toBeGreaterThan(120.5+row*.85);
      }
    }
    expect(top(m,45,34.11)).toBeUndefined();
    expect(top(m,139.4,34.11)).toBeUndefined();
    expect(top(m,-152,34.11)).toBeUndefined();
    expect(top(m,104,34.11)).toBeGreaterThan(119.59);
  });

  it("keeps both bridge chains and the route to the stepping stones clear",()=>{
    const stone = new GardenMesh(), leaves = new GardenMesh();
    Array.from(departure(stone,low));
    Array.from(bridgeFoot(stone,leaves,low));
    Array.from(rearBank(stone,leaves,low));
    const build = stone.build("arena",{value:0},low);
    let next = build.next();
    while (!next.done) next=build.next();
    const m = next.value!;
    expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    const local = (angle: number, r: number, t: number) =>
      top(m,angle+Math.atan2(t,r)*180/Math.PI,Math.hypot(r,t));
    for (let r=44.73; r<51.; r+=.29) {
      for (const t of [-1.91,-1.55,0,1.55,1.91]) expect(local(45,r,t)).toBeUndefined();
    }
    for (let r=35.71; r<43.99; r+=.33) {
      for (const t of [-1.15,0,1.15]) expect(local(208,r,t)).toBeCloseTo(118.73,1);
    }
    for (const t of [-2.328,2.328]) expect(local(208,38.06,t)).toBeGreaterThan(119.64);
    expect(local(208,44.26,0)).toBeUndefined();
  });

  it("keeps the three entrances and the original judges' plaque unobstructed",()=>{
    const stone = new GardenMesh();
    Array.from(arenaPavilions(stone,low));
    const build = stone.build("arena",{value:0},low);
    let next = build.next();
    while (!next.done) next=build.next();
    const m = next.value!;
    expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(m.geometry.index!.count/3).toBeLessThan(low ? 3100 : 5000);
    for (const [a,r] of [[-76,41.907],[-14,43.158]]) {
      expect(top(m,a,r-.68)).toBeUndefined();
      expect(top(m,a,r+.46)).toBeCloseTo(123.775,2);
    }
    const {x,z} = polar(-45,40.5);
    const ray = new Raycaster(new Vector3(x,127.2,z),new Vector3(.707107,0,-.707107));
    expect(ray.intersectObject(m)).toHaveLength(0);
    expect(top(m,-45,41.78)).toBeUndefined();
    expect(top(m,-45,42.74)).toBeCloseTo(124.41,1);
    expect(top(m,-45,44.36)).toBeGreaterThan(125.99);
  });

  const path = "public/sect/full/"+(low ? "low/" : "")+"arena.glb.gz";
  const trees = path.replace("arena.glb","arena_trees.glb");
  const available = (file: string) => (statSync(file,{throwIfNoEntry:false})?.size ?? 0)>1024;
  it.skipIf(!available(path) || !available(trees))("packs all exterior work into the two existing batches",async()=>{
    const [root,grove] = await Promise.all([readArena(path),readArena(trees)]);
    const slice = {pause:async()=>{}};
    await prepareArenaBeds(grove,slice);
    await prepareArenaBeds(root,slice);
    await addArenaGarden(root,[root,grove],{value:0},low,slice);
    const meshes = root.children.filter(o=>o.name.startsWith("sect.garden.")) as Mesh[];
    expect(meshes.map(m=>m.name)).toEqual(["sect.garden.masonry","sect.garden.undergrowth"]);
    const [stone,leaves] = meshes.map(m=>m.geometry);
    expect(stone.index!.array).toBeInstanceOf(Uint16Array);
    if (low) expect(leaves.index!.array).toBeInstanceOf(Uint16Array);
    expect(leaves.attributes.position.count).toBeLessThan(low ? 65535 : 131072);
    for (const mesh of meshes) {
      expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(mesh.geometry.boundingSphere?.radius).toBeGreaterThan(42);
    }
  });
  if (low) it.skipIf(!available(path))("covers the low disc and sockets, leaving both inscriptions open",async()=>{
    const scene = await readArena(path);
    expect(lowPaving(scene)).toBe(true);
    expect(lowPaving(scene)).toBe(false);
    const floor = scene.getObjectByName("arenabakedA0detailpavingc0") as Mesh;
    const mat = floor.material;
    if (Array.isArray(mat)) throw Error("Unexpected multi-material primitive");
    const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader,{} as WebGLRenderer);
    expect(shader.fragmentShader).toContain("outgoingLight=stoneLaying(outgoingLight)");
    const stone = new GardenMesh();
    Array.from(lowFacing(stone));
    const build = stone.build("arena",{value:0},true);
    let next = build.next();
    while (!next.done) next=build.next();
    const m = next.value!;
    expect(m.geometry.index!.count/3).toBeLessThan(4500);
    for (let a=0; a<360; a+=7) {
      expect(top(m,a,6.74)).toBeCloseTo(120.365,3);
      expect(top(m,a,8.41)).toBeCloseTo(120.174,3);
      expect(top(m,a,30.19)).toBeCloseTo(119.849,3);
      for (const r of [8.705,10.7,12.695,26.4,27.1,27.8]) expect(top(m,a,r)).toBeUndefined();
    }
    for (const h of ARENA_HANGS) {
      const x = h.hook[0]-1.53*h.out[0], z = h.hook[2]-1.53*h.out[1];
      const ray = new Raycaster(new Vector3(x,130,z),new Vector3(0,-1,0));
      expect(ray.intersectObject(m)[0]?.point.y).toBeCloseTo(119.711,3);
    }
    shadeLowFacing(m.material);
    const wall = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
    m.material.onBeforeCompile(wall,{} as WebGLRenderer);
    expect(wall.fragmentShader).toContain("outgoingLight=courtFace(outgoingLight,vGardenWorld)");
    expect(wall.uniforms.tGardenNoise.value).toBe(shader.uniforms.tArenaNoise.value);
  });
  it.skipIf(!available(path))("clears the actual rock through the rightmost chain-bridge planks",async()=>{
    const scene = await readArena(path);
    const rock = scene.getObjectByName("bakedcraftarenarock") as Mesh;
    if (!Array.isArray(rock.material)) rock.material.side = DoubleSide;
    const probe = (across: number, reach: number) => {
      const x = (reach+across)*Math.SQRT1_2-35, z = (reach-across)*Math.SQRT1_2-485;
      const ray = new Raycaster(new Vector3(x,135,z),new Vector3(0,-1,0));
      return ray.intersectObject(rock)[0]?.point.y ?? -Infinity;
    };
    expect(probe(1.585,47.32)).toBeGreaterThan(118.8);
    await prepareArenaBeds(scene,{pause:async()=>{}});
    expect(hasArenaBank(scene)).toBe(true);
    expect(clearArenaBridge(rock)).toBe(false);
    const cliff = [rock,scene.getObjectByName("arenabakedA0detailrockc0") as Mesh];
    for (const m of cliff) if (!Array.isArray(m.material)) m.material.side=DoubleSide;
    const ribs = new GardenMesh();
    Array.from(abutment(ribs,low));
    const build = ribs.build("arena",{value:0},low);
    let next = build.next();
    while (!next.done) next = build.next();
    const pos = next.value!.geometry.attributes.position;
    let tips = 0;
    for (let i=0; i<pos.count; ++i) {
      const p = new Vector3().fromBufferAttribute(pos,i);
      if (p.y>107.1 && p.y<117.45) continue;
      const axis = new Vector3(-Math.SQRT1_2,0,-Math.SQRT1_2);
      const ray = new Raycaster(p.addScaledVector(axis,-16),axis);
      expect(ray.intersectObjects(cliff,false)[0]?.distance).toBeLessThan(16);
      ++tips;
    }
    expect(tips).toBe(2*3*(low ? 8 : 14));
    for (const [d,t,y,,h] of BRIDGE_LEDGES) {
      const x = (d-t)*Math.SQRT1_2-35, z = (d+t)*Math.SQRT1_2-485;
      const ray = new Raycaster(new Vector3(x,130,z),new Vector3(0,-1,0));
      const surface = ray.intersectObjects(cliff,false)[0]?.point.y;
      expect(surface,"footing at "+d+" / "+t).toBeGreaterThan(y);
      expect(surface,"crown at "+d+" / "+t).toBeLessThan(y+h);
    }
    for (const {start,radii} of ARENA_RAILS.slice(2)) {
      let ceiling = 0;
      for (let j=0; j<2*radii.length-1; ++j) {
        const a = start+j*.5*RAIL_STEP;
        ceiling = Math.max(ceiling,top(rock,a,railRadius(a)+.15) ?? 0);
      }
      expect(ceiling).toBeLessThan(118.04);
    }
    for (const u of [.85,1.27,1.589,1.9]) {
      for (const q of [45.23,46.35,47.32,48.1,48.78,49.11,49.37,50.1]) {
        expect(probe(u,q)).toBeLessThan(118.62-.44*Math.max(0,q-49));
      }
    }
  });

  it.skipIf(!available(path))("keeps the 36 cloth picks, rigid fittings and clamped heads",async()=>{
    const scene = await readArena(path);
    const targets = new Map<string,Mesh[]>();
    scene.traverse(o=>{
      const id = o.userData.hotspot;
      if (!id?.startsWith("hackathon:")) return;
      const pieces: Mesh[] = [];
      o.traverse(c=>{
        const m = c as Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        m.material = m.material.clone();
        pieces.push(m);
      });
      targets.set(id,pieces);
    });
    expect(targets.size).toBe(36);
    planIdle("arena",null,targets,new Map());
    let head = 0, tails = 0;
    const v = new Vector3();
    for (const [id,meshes] of targets) {
      const h = ARENA_HANGS[Number(id.split(":")[1])];
      for (const m of meshes) {
        const sway = m.geometry.getAttribute("sectSway");
        const mat = m.material;
        if (Array.isArray(mat)) throw Error("Unexpected multi-material primitive");
        if (mat.userData.sectSurface==="metal") {
          expect(sway).toBeUndefined();
          continue;
        }
        expect(mat.customProgramCacheKey()).toMatch(/\|arena\|brocade\|sway$/);
        const shader = {...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0];
        mat.onBeforeCompile(shader,{} as WebGLRenderer);
        expect(shader.fragmentShader).toContain("#define ARENA_FAN");
        const p = m.geometry.getAttribute("position");
        let peak = 0, fixed = 0, clearance = 5;
        for (let i=0; i<p.count; ++i) {
          v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
          const down = h.hook[1]-v.y;
          const along = (v.x-h.hook[0])*h.out[0]+(v.z-h.hook[2])*h.out[1];
          const w = Math.hypot(sway.getX(i),sway.getZ(i));
          if (down<=hangStill(h) || along<-.91) {
            fixed = Math.max(fixed,w);
            head++;
          }
          if (w>0) {
            peak = Math.max(peak,w);
            // Offset normal to the arm cannot reduce this distance.
            clearance = Math.min(clearance,.75+.6*h.width+along);
            tails++;
          }
        }
        expect(fixed).toBe(0);
        expect(peak).toBeGreaterThan(.01);
        expect(clearance).toBeGreaterThan(.63);
      }
    }
    expect(head).toBeGreaterThan(300);
    expect(tails).toBeGreaterThan(2000);
  });
});
