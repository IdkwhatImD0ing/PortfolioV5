import { readFileSync, statSync } from "node:fs";
import {
  Box3, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Ray, Texture, Triangle, Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { parseVeg } from "@/lib/sect/veg";
import { SUNSET_DIR } from "@/lib/sect/night-bake";
import { createDetailUniforms } from "./materials";
import { makeKarst } from "./karst";
import { hasLedgeTrees, ledgeScrub, ledgeTrees } from "./ledge-trees";
import { count, digest, packedTrees } from "./packed-trees.fixture";
import { addPineBoughsSliced, markModeledPines } from "./pine-boughs";
import { cliffBudget } from "./pine-trees";
import { prepareArenaBeds } from "./reflect/arena-bank";
import {
  ARENA_CARDS, arenaBank, arenaLip, hasArenaTrees, MISSION_CARDS, MISSION_LIP, pruneSpanTrees,
} from "./span-trees";

const base = "public/sect/full/";
const file = (id: string, low: boolean) => base+(low ? "low/" : "")+id+"_trees.glb.gz";
const slice = {budgetMs:0,pause:async()=>{}};
const clock = {value:0};

// A box belongs to one closed rock if its centre lies inside (odd
// ray parity) and no surface triangle touches it. For boxes crossing
// several rocks, subdivide and require a proof for both halves.
type Rock = {bounds: Box3; triangles: Triangle[]};
function buried(box: Box3, rocks: Rock[], depth = 0): boolean {
  const centre = box.getCenter(new Vector3());
  const ray = new Ray(centre,new Vector3(.035,1,.129).normalize());
  const hit = new Vector3();
  const near = rocks.filter(o=>o.bounds.intersectsBox(box));
  let covered = false;
  for (const {bounds,triangles} of near) {
    if (!bounds.containsPoint(centre)) continue;
    let crossings = 0;
    for (const t of triangles) if (ray.intersectTriangle(t.a,t.b,t.c,false,hit)) crossings++;
    if (!(crossings&1)) continue;
    if (bounds.containsBox(box) && !triangles.some(t=>box.intersectsTriangle(t))) return true;
    covered = true;
  }
  if (!covered || depth>=7) return false;
  const size = box.getSize(new Vector3());
  const k = size.x>size.y && size.x>size.z ? "x" : size.y>size.z ? "y" : "z";
  const a = box.clone(), b = box.clone();
  a.max[k] = b.min[k] = centre[k];
  return buried(a,near,depth+1) && buried(b,near,depth+1);
}

function rocksNear(boxes: Box3[], low: boolean) {
  const atlas = new Texture(), sun = new Vector3(...SUNSET_DIR);
  const detail = low ? null : createDetailUniforms(atlas,{time:clock,sunDir:sun,rockOctaves:3});
  const cliffs = makeKarst(sun,detail,atlas,true,true);
  const rocks: Rock[] = [];
  const matrix = new Matrix4();
  for (const m of cliffs.group.children) {
    if (!(m instanceof InstancedMesh)) continue;
    const g = m.geometry;
    g.computeBoundingBox();
    for (let i=0; i<m.count; ++i) {
      m.getMatrixAt(i,matrix);
      const bounds = g.boundingBox!.clone().applyMatrix4(matrix);
      if (!boxes.some(b=>b.intersectsBox(bounds))) continue;
      const p = g.attributes.position;
      const triangles: Triangle[] = [];
      const index = g.index!.array;
      const vertex = (i: number)=>new Vector3().fromBufferAttribute(p,index[i]).applyMatrix4(matrix);
      for (let j=0; j<index.length; j+=3) {
        triangles.push(new Triangle(vertex(j),vertex(j+1),vertex(j+2)));
      }
      rocks.push({bounds,triangles});
    }
  }
  cliffs.dispose();
  return rocks;
}

function surveyShrubs(root: Group) {
  const rows = root.children.filter(o=>o.userData.name?.includes(".shrub.") &&
    o.children.length===2 && o.children[0] instanceof InstancedMesh).map(o=>{
    const [a,b] = o.children as InstancedMesh[];
    const transforms = Array.from({length:a.count},(_,i)=>{
      const matrix = new Matrix4();
      a.getMatrixAt(i,matrix);
      return matrix;
    });
    return {a,b,transforms};
  });
  return ()=>{
    const boxes: Box3[] = [];
    const active = new Matrix4(), tips = new Matrix4(), point = new Vector3();
    for (const {a,b,transforms} of rows) {
      if (transforms.length===a.count) continue;
      let keep = 0;
      for (const original of transforms) {
        if (keep<a.count) {
          a.getMatrixAt(keep,active);
          b.getMatrixAt(keep,tips);
          if (active.equals(original) && tips.equals(original)) {
            keep++;
            continue;
          }
        }
        const box = new Box3();
        for (const part of [a,b]) {
          const attr = part.geometry.attributes.position;
          const matrix = original.clone().premultiply(part.matrixWorld);
          for (let j=0; j<attr.count; ++j) {
            box.expandByPoint(point.fromBufferAttribute(attr,j).applyMatrix4(matrix));
          }
        }
        boxes.push(box.expandByScalar(.12));
      }
      expect(keep).toBe(a.count);
      expect(a.count).toBe(b.count);
    }
    return boxes;
  };
}

function backdrop(atlas: Texture | null) {
  const row = new Mesh(new BufferGeometry(),new MeshBasicMaterial({name:"trees.cards.backdrop",map:atlas}));
  row.name = "treescardsfar";
  return new Group().add(row);
}

it("keeps the original plantings until the matching backdrop has been built",async()=>{
  const empty = backdrop(null);
  expect(await addPineBoughsSliced([empty],"global",clock,false,slice)).toBeUndefined();
  const root = backdrop(new Texture());
  const ac = new AbortController();
  await addPineBoughsSliced([root],"global",clock,false,{...slice,signal:ac.signal,pause:async()=>ac.abort()});
  expect(root.children.length).toBe(1);
  expect(hasLedgeTrees([root])).toBe(false);
  await addPineBoughsSliced([root],"global",clock,false,slice);
  expect(hasLedgeTrees([root])).toBe(true);
  expect(hasLedgeTrees([empty])).toBe(false);
  await addPineBoughsSliced([root],"global",clock,false,slice);
  expect(root.children.length).toBe(3);
});

describe.each([false,true])("suspension bridge pines, low %s",low=>{
  it("keeps the procedural ledges and every unrelated atlas tile in draw order",async()=>{
    const atlas = new Texture(), sun = new Vector3(...SUNSET_DIR);
    const detail = low ? null : createDetailUniforms(atlas,{time:clock,sunDir:sun,rockOctaves:3});
    const previous = makeKarst(sun,detail,atlas,true,false);
    const next = makeKarst(sun,detail,atlas,true,true);
    expect(count(previous.group).triangles-count(next.group).triangles).toBe(134*4);
    // Removing one root must not advance or rewind the planting RNG.
    const groups = [previous,next].map(m=>m.group.children.filter(o=>
      (o as Mesh<BufferGeometry,MeshBasicMaterial>).material.name==="trees.cards.karst") as Mesh[]);
    expect(groups[1]).toHaveLength(groups[0].length);
    let missing = 0;
    for (const [i,old] of groups[0].entries()) {
      const [a,b] = [old,groups[1][i]].map(m=>m.geometry.attributes);
      const p = a.position.array, q = b.position.array, u = a.uv.array, v = b.uv.array;
      // The floating islands have their own mixed triangle layout.
      if (p.length===q.length) {
        expect(p.every((n,j)=>n===q[j])).toBe(true);
        expect(u.every((n,j)=>n===v[j])).toBe(true);
        continue;
      }
      let head = 0, equal = true;
      for (let j=0; j<a.position.count; j+=8) {
        if (q[head*3]!==p[j*3] || q[head*3+2]!==p[j*3+2]) {
          missing++;
          continue;
        }
        for (let k=0; k<24; k++) if (p[j*3+k]!==q[head*3+k]) equal = false;
        for (let k=0; k<16; k++) if (u[j*2+k]!==v[head*2+k]) equal = false;
        head += 8;
      }
      expect(equal).toBe(true);
      expect(head).toBe(b.position.count);
    }
    expect(missing).toBe(134);
    const root = backdrop(atlas);
    const tips = (await addPineBoughsSliced([root],"global",clock,low,slice))!;
    expect(tips.geometry.index!.count/6).toBe(cliffBudget(ledgeTrees(low),ledgeScrub(low),low));
    expect(count(root).triangles).toBeLessThan(low ? 8000 : 11000);
    previous.dispose();
    next.dispose();
  });

  const test = it.skipIf(statSync(file("arena",low)).size<1024 || statSync(file("mission",low)).size<1024);
  test("cuts only the matched nine trees, preserving UVs and paired transforms",async()=>{
    const root = await packedTrees(file("arena",low));
    await prepareArenaBeds(root,slice);
    const before = count(root);
    const [wood,leaf,needle] = root.getObjectByName("treesneararena")!.children as Mesh[];
    const keep = [
      digest(wood,[[945,3435],[7815,7350],[18840,12780]]),
      digest(leaf,[[0,2280],[4560,4560],[11400,9120]]),
      digest(needle),
    ];
    const pair = root.children.find(o=>o.userData.name==="trees.arena.pine.broadleaf.v0.shade")!;
    const old = (pair.children as InstancedMesh[]).map(m=>m.instanceMatrix.array.slice(0,32));
    await pruneSpanTrees(root,slice);
    await pruneSpanTrees(root,slice);
    expect(hasArenaTrees(root)).toBe(true);
    expect([wood,leaf,needle].map(m=>digest(m))).toEqual(keep);
    (pair.children as InstancedMesh[]).forEach((m,i)=>{
      expect(m.count).toBe(2);
      expect(m.instanceMatrix.array.slice(0,32)).toEqual(old[i]);
    });
    expect(count(root)).toEqual({instances:before.instances-40,triangles:before.triangles-26271});
  });

  test("every retired low shrub fits inside the closed crags with 12 cm to spare",async()=>{
    const boxes: Box3[] = [];
    for (const id of ["arena","mission"] as const) {
      const root = await packedTrees(file(id,low));
      if (id==="arena") await prepareArenaBeds(root,slice);
      const removed = surveyShrubs(root);
      await pruneSpanTrees(root,slice,id);
      await pruneSpanTrees(root,slice,id);
      const batch = removed();
      expect(batch.length).toBe(id==="arena" ? 18 : 2);
      boxes.push(...batch);
    }
    const rocks = rocksNear(boxes,low);
    expect(boxes.filter(b=>!buried(b,rocks))).toEqual([]);
  });

  test("leaves both layers intact on cancellation or a different export",async()=>{
    const root = await packedTrees(file("arena",low)), before = count(root);
    const ac = new AbortController();
    await pruneSpanTrees(root,{...slice,signal:ac.signal,pause:async()=>ac.abort()});
    expect(ac.signal.aborted).toBe(true);
    expect(hasArenaTrees(root)).toBe(false);
    if (low) {
      const pair = root.children.find(o=>o.userData.name==="trees.arena.pine.broadleaf.v0.shade")!;
      pair.children[1].position.z += 1;
    } else {
      const mesh = root.getObjectByName("treesneararena")!.children[1] as Mesh;
      mesh.geometry.index!.array[2] = 1140;
    }
    await pruneSpanTrees(root,slice);
    expect(hasArenaTrees(root)).toBe(false);
    expect(count(root)).toEqual(before);
  });

  test.each(["arena","mission"])("replaces the card and shell stream together for %s",async id=>{
    const arena = id==="arena";
    const markers = arena ? ARENA_CARDS : MISSION_CARDS;
    const root = await packedTrees(file(id,low));
    if (arena) await pruneSpanTrees(root,slice);
    const cards = root.getObjectByName("treescards"+id) as Mesh;
    const old = cards.geometry.index!.array;
    const skip = new Set(markers.map(([i])=>i/12));
    const retained = old.filter((_,i)=>!skip.has(Math.floor(i/18)));
    const shots = (await addPineBoughsSliced([root],id,clock,low,slice))!;
    expect(root.userData.replacedPines).toBe(id);
    const current = cards.geometry.index!.array;
    expect(current.length).toBe(retained.length);
    expect(current.every((v,i)=>v===retained[i])).toBe(true);
    const plants = arena ? [...arenaBank(low),...arenaLip(low)] : MISSION_LIP;
    expect(shots.geometry.index!.count/6).toBeGreaterThanOrEqual(cliffBudget(plants,[],low));
    const wood = root.getObjectByName(id+".boughs") as Mesh;
    for (const mesh of [shots,wood]) {
      const {attributes:{position},index} = mesh.geometry;
      expect(index!.array.every(i=>i<position.count)).toBe(true);
      expect(position.array.every(Number.isFinite)).toBe(true);
    }
    const data = parseVeg(new Uint8Array(readFileSync(base+"veg/"+id+".veg")).buffer);
    const before = data.flags.slice();
    markModeledPines(data,id);
    const delta = Array.from(data.flags,(v,i)=>v===before[i] ? -1 : i).filter(i=>i!==-1);
    expect(delta).toEqual(arena ? [
      1723,1725,1726,1729,1730,1731,1732,1857,1861,1869,1870,1871,1872,
      ...Array.from({length:11},(_,i)=>1918+i),
    ] : [2940]);
  });
});
