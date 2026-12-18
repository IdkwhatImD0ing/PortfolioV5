/**
 * Directional visibility, skylight and emitter lighting of the eight
 * huabiao and the instrument at Formation. Uses the packed scene at full
 * precision after the GLB's quantization, including the fronts of the
 * capitals, dragons, claws, brazier bowls and all four armillary legs.
 *
 * node client/scripts/dial-light.mjs [hemisphere samples] [webp]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const root = new URL("../public/sect/full/", import.meta.url);
const samples = Number(process.argv[2] ?? 96);
if (!Number.isInteger(samples) || samples < 8) throw Error("Set the sample count");
const output = process.argv[3] ?? "dial-light.webp";
const {light} = JSON.parse(readFileSync(new URL("live/formation/index.json", root)));
const center = new Vector3(65, 220, -1195);
const origin = Math.PI*3/8-Math.atan2(150,190), stride = .25*Math.PI;
function station(p) {
  return (Math.round((origin - Math.atan2(p.z,p.x))/stride) + 8) % 8;
}
function bounds() {
  return Array.from({length:8}, () => new Box3());
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json}) => {
  json.materials=json.materials.map(({name})=>({name}));
  return {name:"dialGeometry"};
});
async function source(id) {
  const data = gunzipSync(readFileSync(new URL(id+".glb.gz",root)));
  const {scene} = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
  scene.updateMatrixWorld(true);
  return scene;
}

const wings = bounds(), eyes = bounds(), spindle = new Box3();
const casting = [];
const stations = [], trims = [], frame = [];
// Two stands and the eighth fire are split across Formation and Abode.
// Trace the assembled landmark, regardless of runtime pack residency.
for (const id of ["formation","abode"]) (await source(id)).traverse(m => {
  if (!m.isMesh) return;
  const g = m.geometry, p = g.attributes.position, ix = g.index.array;
  if (id==="abode") {
    if (!g.boundingBox) g.computeBoundingBox();
    const bounds=g.boundingBox.clone().applyMatrix4(m.matrixWorld).translate(center.clone().negate());
    if (bounds.min.x>57 || bounds.max.x< -90 || bounds.min.z>77 || bounds.max.z< -77 || bounds.max.y<-.2) return;
  }
  const a = Array.from({length:p.count},(_,i) => new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center));
  const key = m.material.name;
  const obj = { name:m.name, a, ix };
  if (/^hotspotarch[0-7]_1$/.test(m.name)) stations[Number(m.name[11])] = obj;
  else if (/^hotspotarch[0-7]_3$/.test(m.name)) trims[Number(m.name[11])] = obj;
  else if (/^formationbakedA0surfacemetalc[0-3]$/.test(m.name)) frame.push(obj);
  if (key.includes(".glow.")) {
    for (const v of a) {
      if (id==="formation" && key.endsWith(".jade_glow")) eyes[station(v)].expandByPoint(v);
      if (m.name==="hotspotformation_1" && key.endsWith(".formation_rune")) spindle.expandByPoint(v);
      if (key.endsWith(".flame") && Math.hypot(v.x,v.z)<30) wings[station(v)].expandByPoint(v);
    }
    return;
  }
  // A moving ring should not bake a stationary shadow on the spindle.
  if (m.name === "hotspotformation_2") return;
  for (let i=0;i<ix.length;i+=3) {
    const u=a[ix[i]], v=a[ix[i+1]], w=a[ix[i+2]];
    if (Math.max(u.y,v.y,w.y)<-.2) continue;
    if (Math.min(u.x,v.x,w.x)>57 || Math.max(u.x,v.x,w.x)<-90) continue;
    for (const p of [u,v,w]) casting.push(p.x,p.y,p.z);
  }
});
const pos = box => {
  if (box.isEmpty()) throw Error("Light geometry not found");
  return box.getCenter(new Vector3());
};
const flames = wings.map(pos), pearls = eyes.map(pos), core = pos(spindle);
if (Math.abs(core.y-10.5)>.001 || core.lengthSq()>111) throw Error("Check the instrument centre");
for (let i=0;i<8;++i) {
  if (Math.abs(flames[i].y-2.7)>.015 || Math.abs(pearls[i].y-10.45)>.005 ||
    Math.abs(Math.hypot(flames[i].x,flames[i].z)-24.6)>.07 || Math.abs(Math.hypot(pearls[i].x,pearls[i].z)-29)>.005)
    throw Error("Check station "+i);
}
const all = [...stations,...trims,...frame], width=512;
if (all.length!==20 || all.includes(undefined)) throw Error("Unexpected receiver count");
const total = all.reduce((n,m)=>n+m.a.length,0);
const rows = Math.ceil(total/width), strideBytes = rows*width*3;
const records = Buffer.alloc(strideBytes*2+width*256*3);
const solids = new BufferGeometry().setAttribute("position", new BufferAttribute(Float32Array.from(casting),3));
console.log({total, rows, occluders:casting.length/9, core, brazier:flames[0], eye:pearls[0]});
const world = new MeshBVH(solids, {maxLeafTris:6});
const ray = new Ray(), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
const tangent = new Vector3(), bitangent = new Vector3();
function basis(n) {
  tangent.crossVectors(Math.abs(n.y)<.9 ? y : z, n).normalize();
  bitangent.crossVectors(n,tangent);
}
const golden = Math.PI*(3-Math.sqrt(5));
function disk(count,radius=1) {
  return Array.from({length:count},(_,j) => {
    const u=(j+.5)/count, r=Math.sqrt(u)*radius;
    return [Math.cos(j*golden)*r,Math.sin(j*golden)*r,Math.sqrt(1-u)];
  });
}
const dome = disk(samples);
const count = Math.max(3,samples>>2);
const beams = [light.sun,light.key].map(({dir,angleDeg})=>{
  const axis = new Vector3(...dir).normalize();
  basis(axis);
  return disk(count,Math.tan(angleDeg*Math.PI/360)).map(([x,y]) => axis.clone().addScaledVector(tangent,x).addScaledVector(bitangent,y).normalize());
});
const volume = Array.from({length:count},(_,j)=>{
  const u = 1-2*(j+.5)/count, r = Math.sqrt(1-u*u);
  return new Vector3(r*Math.cos(golden*j), u, r*Math.sin(golden*j));
});
const byte = x=>Math.round(Math.max(0,Math.min(1,x))*255);
const start=performance.now();

function aperture(n) {
  let total=0;
  basis(n);
  for(const [x,y,z] of dome) {
    ray.direction.copy(n).multiplyScalar(z).addScaledVector(tangent,x).addScaledVector(bitangent,y);
    const hit=world.raycastFirst(ray,DoubleSide,.003,17);
    const clear=hit ? hit.distance/(.47+hit.distance) : 1;
    // Open sky above the horizon, with one weaker bounce from the
    // paving. Give a narrow recess less fill even when a ray gets out.
    const sky=Math.max(.0,Math.min(1,.5+ray.direction.y*5.));
    total+=clear*(hit ? .25+.27*sky : .29+.71*sky);
  }
  return total/samples;
}
function direct(n,rays) {
  let sum=0;
  for (const d of rays) {
    const cosine=n.dot(d);
    if(cosine<=0) continue;
    ray.direction.copy(d);
    if(!world.raycastFirst(ray,DoubleSide,.003,128)) sum+=cosine;
  }
  return sum/rays.length;
}
function bulb(n,source,radius,scale) {
  let sum=0;
  for(const offset of volume) {
    ray.direction.copy(source).addScaledVector(offset,radius).sub(ray.origin);
    const length=ray.direction.length();
    ray.direction.multiplyScalar(1/length);
    const cosine=ray.direction.dot(n);
    if(cosine<=0) continue;
    if(!world.raycastFirst(ray,DoubleSide,.003,Math.max(.004,length-radius*.04)))
      sum+=cosine/(1+length*length/scale);
  }
  return sum/volume.length;
}
const digest=createHash("sha256"), sites=[];
let base=0;
for (const [piece, {name,a,ix}] of all.entries()) {
  // Duplicate corners across UV seams refer to the same physical point.
  // Use angular weights so slivers in the scale pattern do not flatten
  // the ridge underneath. Do not weld adjacent, separated shell layers.
  const map=new Map();
  const points=a.map(p=>{
    const k=p.toArray().map(x=>Math.round(x*5000)).join("/");
    if (!map.has(k)) map.set(k,{p,n:new Vector3(),targets:[]});
    return map.get(k);
  });
  for(let i=0;i<points.length;i++){
    points[i].targets.push(i);
    digest.update(a[i].toArray().map(x=>Math.round(x*5000)).join("/"));
  }
  for(let i=0;i<ix.length;i+=3) {
    for(let j=0;j<3;j++) {
      const {p,n}=points[ix[i+j]];
      const u=tangent.copy(a[ix[i+(j+1)%3]]).sub(p).normalize();
      const v=bitangent.copy(a[ix[i+(j+2)%3]]).sub(p).normalize();
      const angle=Math.acos(Math.min(1,Math.max(-1,u.dot(v))));
      n.addScaledVector(u.cross(v).normalize(),angle);
    }
  }
  const stats=[0,0,0,0,0];
  for(const {n,p,targets} of map.values()) {
    const d=Math.hypot(p.x,p.z);
    if (piece>=16 && (d>33 || p.y<-.05)) continue;
    if (n.lengthSq()<1e-10) n.copy(y);
    n.normalize();
    ray.origin.copy(p).addScaledVector(n,.006);
    const sun=direct(n,beams[0]), key=direct(n,beams[1]);
    const sky=aperture(n), k=station(p);
    const warm = d<13 || p.y<7;
    const emission=d<13 ? bulb(n,core,1.08,12.) : warm ? bulb(n,flames[k],.45,9.) : bulb(n,pearls[k],.86,5.);
    // The octahedral record restores cast normals across lightmap seams.
    const t=1/(Math.abs(n.x)+Math.abs(n.y)+Math.abs(n.z));
    const u=n.z<0?(1-Math.abs(n.y)*t)*(n.x<0?-1:1):n.x*t;
    const v=n.z<0?(1-Math.abs(n.x)*t)*(n.y<0?-1:1):n.y*t;
    for(const i of targets) {
      const index=3*(base+i);
      records[index]=byte(.5*u+.5);
      records[index+1]=byte(.5*v+.5);
      records[index+2]=byte(sky);
      records[strideBytes+index]=byte(sun);
      records[strideBytes+index+1]=byte(key);
      records[strideBytes+index+2]=byte(Math.sqrt(emission));
    }
    stats[0]++;
    stats[1]+=sun;
    stats[2]+=key;
    stats[3]+=sky;
    stats[4]+=emission;
  }
  console.log(name, base, a.length, stats[0], stats.slice(1).map(x=>+(x/stats[0]).toFixed(3)), ((performance.now()-start)*.001).toFixed(1));
  sites.push([base,a.length]);
  base+=a.length;
}
// A single 7.54 m triangle goes from one buried tenon to the
// other. Neither vertex sees the sky. Give each intervening face a
// continuous chart in the tapered frame of the actual octagon.
const angle=Math.PI*3/8-Math.atan2(150,190);
for (let k=0;k<8;k++) {
  for (let side=0;side<8;side++) {
    const az=angle-side*stride, ux=Math.cos(az), uz=Math.sin(az);
    const n=new Vector3(ux,.22/7.6,uz).normalize();
    for (let j=0;j<128;j++) {
      const h=1.28+7.54*j/127;
      const apothem=1.3-.22*(h-1.25)/7.6;
      for (let i=0;i<16;i++) {
        const offset=(2*i/15-1)*(apothem*Math.tan(Math.PI/8)-.03);
        ray.origin.set(pearls[k].x+ux*apothem-uz*offset,h,pearls[k].z+uz*apothem+ux*offset);
        ray.origin.addScaledVector(n,.005);
        const address=2*strideBytes+3*((Math.floor(k/4)*128+j)*width+(k%4)*128+side*16+i);
        records[address]=byte(direct(n,beams[0]));
        records[address+1]=byte(direct(n,beams[1]));
        records[address+2]=byte(aperture(n));
      }
    }
  }
  console.log("Shaft",k,((performance.now()-start)*.001).toFixed(1));
}
const packed=await sharp(records,{raw:{width,height:2*rows+256,channels:3}}).webp({lossless:true,effort:6}).toBuffer();
const restored=await sharp(packed).raw().toBuffer();
if (!restored.equals(records)) throw Error("Vertex data changed during packing");
writeFileSync(output,packed);
console.log({sites,geometry:digest.digest("hex"),bytes:packed.length,sha:createHash("sha256").update(packed).digest("hex").slice(0,12)});
