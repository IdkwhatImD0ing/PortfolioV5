/** Stone irradiance and cliff planting along the Mirror ascent. Run once
 * from client/ after the area references and escarpments have been baked.
 * Node 22.18+, CPU only. Both quality levels share the same rooted sites. */
import { readFileSync, writeFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { cutBeds } from "../src/lib/sect/causeway-beds.ts";
import { HEADWALL } from "../src/lib/sect/causeway-headwall.ts";
import { disk, occluders, rev, vertexLight } from "./causeway-rays.mjs";

function oldStone() {
  const source = new URL("../../blender/xianxia-sect/out/escarpments/mirror.rock.bin",import.meta.url);
  const f = readFileSync(source);
  const n = f.readUInt32LE(0), m = f.readUInt32LE(4);
  return {
    position: new Float32Array(f.buffer,f.byteOffset+8,n*3),
    index: new Uint32Array(f.buffer,f.byteOffset+8+24*n,m*3),
  };
}

function surface({position,index}) {
  const g = new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(position,3));
  g.setIndex(new BufferAttribute(index.slice(),1));
  return new MeshBVH(g);
}

function plants(detail, low, sky) {
  const stone = surface(detail), reduced = surface(low);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const n = new Vector3(), ray = new Ray();
  const sites = [], trees = [], scrub = [];
  let seed = 849;
  const rand = () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
  const snap = n => +n.toFixed(2);
  // Sample soil pockets and cracks with comparable geometry on both
  // versions. Lower caps can carry trailing brush, even under an overhang.
  for (let i = 0; i < detail.index.length; i += 3) {
    a.fromArray(detail.position,detail.index[i]*3);
    b.fromArray(detail.position,detail.index[i+1]*3).sub(a);
    c.fromArray(detail.position,detail.index[i+2]*3).sub(a);
    n.crossVectors(b,c);
    const area = n.length(), slope = n.y / area;
    if (area < .17 || slope < .36) continue;
    a.addScaledVector(b,.32).addScaledVector(c,.31);
    const x = snap(a.x), z = snap(a.z);
    if (a.y < 43 || (x > -80 && x < -63) || (x > -62 && z > -126)) continue;
    ray.origin.set(x,a.y+.21,z);
    ray.direction.set(0,-1,0);
    const q = stone.raycastFirst(ray,DoubleSide,0,.44);
    const r = reduced.raycastFirst(ray,DoubleSide,0,.59);
    if (!q || !r || Math.abs(q.point.y-r.point.y) > .196) continue;
    const y = snap(q.point.y);
    ray.origin.set(x,y+.071,z);
    ray.direction.set(0,1,0);
    const gap = sky.raycastFirst(ray,DoubleSide,.009,12)?.distance ?? 13;
    if (gap < 1.2) continue;
    ray.direction.set(-.218,.23,.948).normalize();
    if (sky.raycastFirst(ray,DoubleSide,.013,3.1)) continue;
    sites.push({x,y,z,coarse:snap(r.point.y),slope,area,gap,rank:rand()+slope*.33+Math.min(1,area*.05)});
  }

  sites.sort((a,b) => b.rank-a.rank);
  const seeded = [];
  for (const tree of [true,false]) {
    let ridge = 0, saddle = 0;
    for (const site of sites) {
      const {x,y,z,coarse,slope,area,gap} = site;
      const bank = z < -224;
      if (bank && saddle >= (tree ? 5 : 24)) continue;
      if (!bank && ridge >= (tree ? 8 : 83)) continue;
      if (tree && (area < 3 || gap < 6 || slope < .63 || y > 70.3)) continue;
      const width = tree ? 7.2 + 3.9*rand() : 1.35 + 1.74*rand();
      if (seeded.some(q => (x-q.x)**2+(z-q.z)**2+.57*(y-q.y)**2 < width*width)) continue;
      const h = snap(tree ? 3.51+2.65*rand() : .67+1.32*rand());
      const dx = tree ? snap(.41-1.76*rand()) : 0;
      const dz = tree ? snap(.89+1.12*rand()) : 0;
      ray.origin.set(x+dx*.71,y+.73*h,z+.32+dz*.71);
      let sun = 0;
      for (const dir of disk) {
        ray.direction.copy(dir);
        if (!sky.raycastFirst(ray,DoubleSide,.041,160)) sun++;
      }
      const light = snap(sun/disk.length);
      if (tree) trees.push([x,y,coarse,z,h,light,dx,dz]);
      else scrub.push([x,y,coarse,z,h,light]);
      seeded.push(site);
      if (bank) saddle++;
      else ridge++;
    }
  }
  console.log("Mirror leaders and scrub",trees.length,scrub.length);
  return {trees,scrub};
}

const old = oldStone(), cuts = cutBeds(HEADWALL,false), coarse = cutBeds(HEADWALL,true);
const high = occluders([old,cuts]), low = occluders([old,coarse]);
const ridge = {
  mirror: rev["mirror.glb.gz"],
  ...plants(cuts,coarse,high),
  detail: vertexLight(cuts,high,26,7.1,213),
  low: vertexLight(coarse,low,26,7.1,213),
};
const target = new URL("../src/lib/sect/causeway-headwall-light.json",import.meta.url);
writeFileSync(process.argv[2] ?? target,JSON.stringify({ridge})+"\n");
