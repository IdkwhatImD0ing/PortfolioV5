import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Raycaster,
  ShaderLib, Texture, Vector3, type DataTexture, type WebGLRenderer,
} from "three";
import { describe, expect, it } from "vitest";
import { createDetailUniforms, getNoiseTexture, prepareBakedMaterial } from "../materials";
import { shelterOrchard } from "./abode-ambient";
import { abodeBeds } from "./abode-beds";
import { carveCliff } from "./abode-ledges";
import { orchardHills } from "./abode-rockery";
import { abodeVerge } from "./abode-verge";
import { GardenMesh } from "./garden-mesh";
import { pathSides, walks } from "./garden-path";
import { planting } from "./garden-planting";
import { departureShelf } from "./mountain-shelf";
import { joinLawn } from "./terrace";

// The same eight paving corners are present in both packed variants.
// Include the landing from walks(), which sits 20 cm lower.
function paved() {
  const corners = [
    [148.35,-1307.15],[150.93,-1304.93],[182.93,-1342.27],[180.35,-1344.48],
    [151.05,-1366.07],[149.10,-1363.80],[176.66,-1340.17],[178.61,-1342.45],
  ];
  const geo = new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(corners.flatMap(([x,z]) => [x,250.1,z]),3));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const path = new Mesh(geo);
  path.name = "abode.baked.A0.detail.paving.c0";
  return walks(path,"abode");
}

function build(batch: GardenMesh, low: boolean) {
  const g = batch.build("abode",{value:0},low);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value!;
}

describe.each([false,true])("the Abode orchard, low=%s",low => {
  it("keeps both walks, the gate and stair landing clear across two existing batches",() => {
    const paths = paved();
    expect(paths.edges).toHaveLength(8);
    expect(paths.inside(164.5,-1323)).toBe(true);
    expect(paths.inside(164,-1353)).toBe(true);
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    expect(Array.from(orchardHills(stone,leaves,paths,low)).length).toBeGreaterThan(75);
    expect(Array.from(abodeVerge(stone,leaves,low)).length).toBeGreaterThan(42);
    const triangles = (stone.index.length+leaves.index.length)/3;
    expect(triangles).toBeLessThan(low ? 31000 : 58000);
    let blocked = 0, gate = 0, stair = 0;
    const masonry = build(stone,low), plants = build(leaves,low);
    for (const {geometry:g} of [masonry,plants]) {
      const p = g.attributes.position;
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(g.index!.array.every(i => i<p.count)).toBe(true);
      for (let i=0; i<p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (y>250.08 && y<253 && paths.inside(x,z)) blocked++;
        if (y<241 || y>255 || Math.hypot(x-185,z+1335)<45) continue;
        const t = Math.atan2(x-185,z+1335)*180/Math.PI;
        if (Math.abs(t+50)<4.3) stair++;
        if (Math.abs(t+131)<5) gate++;
      }
    }
    expect({blocked,gate,stair}).toEqual({blocked:0,gate:0,stair:0});

    // At each azimuth cover the 15–28 cm drop from the inner to
    // the outer bake with solid ground under the plant roots.
    const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0),0,8);
    let min = Infinity;
    for (const [from,to] of [[-115,-61],[-39,68]]) {
      for (let t=from; t<=to; t+=5) {
        const a = t*Math.PI/180;
        ray.ray.origin.set(185+49.3*Math.sin(a),254,-1335+49.3*Math.cos(a));
        min = Math.min(min,ray.intersectObject(masonry,false)[0]?.point.y ?? 0);
      }
    }
    expect(min).toBeGreaterThan(249.91);
    expect(plants.geometry.attributes.uv.count).toEqual(plants.geometry.attributes.position.count);
    expect(plants.material.map).toBeInstanceOf(Texture);
  });

  it("retains 16-bit indices on the full garden masonry",() => {
    const paths = paved();
    const stone = new GardenMesh(), leaves = new GardenMesh(new Texture());
    for (const job of [
      pathSides(stone,paths,"abode",low), planting(stone,leaves,paths,"abode",low),
      abodeBeds(stone,leaves,paths,low), orchardHills(stone,leaves,paths,low),
      abodeVerge(stone,leaves,low), departureShelf(stone,leaves,low),
      carveCliff(new GardenMesh(),stone,leaves,low),
    ]) Array.from(job);
    expect(stone.count).toBeLessThan(low ? 32768 : 65535);
    expect(stone.index.pack(stone.count).array).toBeInstanceOf(Uint16Array);
  });

  it("joins the two ground bakes without altering the koi material",() => {
    const group = new Group();
    const detail = low ? null : createDetailUniforms(new Texture(),{
      time:{value:0},sunDir:new Vector3(0,1,0),rockOctaves:2,
    });
    const materials = ["abode.baked.A0.detail.ground.c0","abodebakedA1detailgroundc1","fact:6"].map((name,i) => {
      const mat = new MeshBasicMaterial({name:"baked.abode_A"+(i%2)+".detail.ground"});
      mat.userData.detail = "ground";
      prepareBakedMaterial(mat,detail);
      const tile = new Mesh(undefined,mat);
      tile.name = name;
      group.add(tile);
      return mat;
    });
    joinLawn(group);
    // A small raised shoulder with a projecting twig well off its side.
    const stone = new GardenMesh(), plant = new BufferGeometry();
    for (const [x,z] of [[182,-1338],[188,-1338],[188,-1332],[182,-1332]]) {
      stone.vertex(x,252,z,[.21,.22,.19],1,0,1,0,.47);
    }
    stone.index.push(0,2,1,0,3,2);
    const masonry = build(stone,low);
    plant.setAttribute("position",new Float32BufferAttribute([
      194,250,-1329, 195,250,-1329, 194,250.5,-1328, 195,250.5,-1328,
    ],3));
    const path = new Mesh(new BufferGeometry(),new MeshBasicMaterial({name:"baked.abode_A0.detail.paving"}));
    path.name = "abode.baked.A0.detail.paving.c0";
    path.material.userData.detail = "paving";
    prepareBakedMaterial(path.material,detail);
    path.geometry.setAttribute("position",new Float32BufferAttribute([
      180,250.1,-1344, 183,250.1,-1342, 152,250.1,-1305, 149,250.1,-1307,
    ],3));
    path.geometry.setIndex([0,1,2,0,2,3]);
    path.geometry.setAttribute("uv1",new Float32BufferAttribute([0,0,3,0,3,48,0,48],2));
    group.add(path);
    walks(group,"abode");
    const steps = shelterOrchard(group,masonry,new Mesh(plant),{
      firstIndex:0,lastIndex:6,firstLeaf:0,lastLeaf:4,
    });
    expect(Array.from(steps).length).toBeGreaterThan(20);
    const maps = new Set<DataTexture>();
    for (const [i,mat] of materials.entries()) {
      const shader = { ...ShaderLib.basic, uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      expect(shader.fragmentShader.includes("gardenLawn(sectTexel, vSectWorld)")).toBe(i<2);
      expect(shader.fragmentShader.includes("abs(r-49.3)")).toBe(i<2);
      expect(shader.fragmentShader.includes("orchardShade(outgoingLight,vSectWorld)")).toBe(i<2);
      if (i<2) maps.add(shader.uniforms.tWetNoise.value);
    }
    expect(maps.size).toBe(1);
    const [map] = maps;
    for (const mat of [path.material,masonry.material]) {
      const shader = { ...ShaderLib.basic, uniforms:{} } as Parameters<typeof mat.onBeforeCompile>[0];
      mat.onBeforeCompile(shader,{} as WebGLRenderer);
      if (mat===path.material) {
        expect(shader.fragmentShader).toContain("abodeWalk(outgoingLight,vSectUv1,vVerge)");
        expect(shader.fragmentShader.match(/varying vec2 vSectUv1;/g)).toHaveLength(1);
        expect(shader.vertexShader.match(/varying vec2 vSectUv1;/g)).toHaveLength(1);
        expect(shader.uniforms.tWetNoise.value).toBe(map);
      } else {
        expect(shader.fragmentShader).toContain("float column = cover.b*8.");
        expect(shader.uniforms.tGardenNoise.value).toBe(map);
      }
    }
    const original = getNoiseTexture();
    expect(map).not.toBe(original);
    const { width, data } = map.image;
    const red = original.image.data!;
    const n = width/2;
    expect(red.every((v,k) => v===data![4*k])).toBe(true);
    expect(data![4*(n*width+n)+1]).toBeGreaterThan(176);
    expect(data![4*(n*width+n)+3]).toBeGreaterThan(55);
    expect(data![4*(n*width+n-47)+1]).toBe(0);
    expect(data!.some((v,k) => k%4===2 && v>0)).toBe(true);
    let disposed = 0;
    map.addEventListener("dispose",() => disposed++);
    materials[0].dispose();
    expect(disposed).toBe(0);
    materials[1].dispose();
    path.material.dispose();
    expect(disposed).toBe(0);
    masonry.material.dispose();
    materials[0].dispose();
    expect(disposed).toBe(1);
  });
});
