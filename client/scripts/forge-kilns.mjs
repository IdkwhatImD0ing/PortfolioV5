/**
 * Cache the kiln castings as one untextured mesh with per-corner transport.
 * Run after export_kilns.py, e.g. node client/scripts/forge-kilns.mjs input.json 128
 * The old atlases are left intact for mobile and for a failed download.
 */
import { finishes, replaceWorkshopPart, workshopParts } from "./forge-workshop.mjs";
import { writeCastings } from "./forge-pack.mjs";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Box3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { lightArchitecture } from "./architectural-light.mjs";

const folder = new URL("../public/sect/",import.meta.url);
const [file, n = "128", target] = process.argv.slice(2);
const samples = Number(n);
if (!file || !Number.isSafeInteger(samples) || samples<4) throw Error("Supply kiln source and ray count");
const parts = JSON.parse(readFileSync(file,"utf8"));
const additions = workshopParts();
const { light } = JSON.parse(readFileSync(new URL("full/live/forge/index.json",folder),"utf8"));
const bytes = gunzipSync(readFileSync(new URL("full/forge.glb.gz",folder)));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json})=>{
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  return { name:"kilnGeometry" };
});
const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
scene.updateMatrixWorld(true);
const yaw = Math.atan2(-210,150), c = Math.cos(yaw), s = Math.sin(yaw);
// Blender forge, y into the hall, z up. Three world space, y up.
const world = ([x,y,z])=>new Vector3(115+x*c-y*s,z+95,-335-x*s-y*c);
const forge = p=>new Vector3((p.x-115)*c-(p.z+335)*s, -(p.x-115)*s-(p.z+335)*c,p.y-95);
const names = ["ashlar","granite","brick","bronze","iron","silver","gold","red","wood","coal","ash","ember","molten",...finishes];
const hall = new Box3(new Vector3(-64,-44,-14),new Vector3(74,76,78));
const oven = parts.filter(p=>!p.label.startsWith("sun")&&!p.label.startsWith("moon")).map(
  part=>new Box3().setFromPoints(part.positions.map(p=>new Vector3(...p))).expandByScalar(.055));

// Cut only the bands of triangles around the original castings. Keep the
// hall, its roof, the stack roofs including the exposed eaves, the flues
// leading to the towers, and every pick mesh. Guard each edit at load time.
function interior(p) {
  const d = Math.max(Math.abs(Math.abs(p.x)-10),Math.abs(p.y-39));
  if (p.z>=-.11 && p.z<=27.99 && p.y>35) {
    if (p.z<3.78) return d<=3.26;
    if (p.z<24) return d<=2.43;
    if (p.z<=25.48) return d<=2.9;
    return d<=2.28;
  }
  return p.z>=1.36 && p.y>21 && p.y<28 && oven.some(box=>box.containsPoint(p));
}
const occluders = [];
const cuts = [];
const repair = /^forgebakedA0(?:c\d+|glowpaper_screen_lit|surfacemetalc\d+)$/;
const affected = /^forgebakedA0(?:c\d+|glowember|glowmolten|surfacemetalc\d+)$/;
scene.traverse(node=>{
  if(!node.isMesh || !node.geometry.index) return;
  const {index, attributes:{position}} = node.geometry;
  const selected = affected.test(node.name);
  const remodel = repair.test(node.name);
  const vertices = Array.from({length:position.count},(_,i)=>
    new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
  const local = vertices.map(forge);
  const within = local.map(p=>hall.containsPoint(p));
  const ranges = [];
  const midpoint = new Vector3();
  let mask = 0;
  for(let i=0;i<index.count;i+=3) {
    const x=index.getX(i), y=index.getX(i+1), z=index.getX(i+2);
    if(!within[x]&&!within[y]&&!within[z]) continue;
    const a=local[x], b=local[y], d=local[z];
    midpoint.copy(a).add(b).add(d).multiplyScalar(1/3);
    const removed=selected && interior(midpoint) && interior(a) && interior(b) && interior(d);
    if (removed || (remodel && replaceWorkshopPart(a) && replaceWorkshopPart(b) && replaceWorkshopPart(d))) {
      if (ranges.at(-1)===i) ranges[ranges.length-1]=i+3;
      else ranges.push(i,i+3);
      mask++;
    } else {
      for(const j of [x,y,z]) occluders.push(vertices[j].x,vertices[j].y,vertices[j].z);
    }
  }
  if (mask) {
    let hash=2166136261;
    for (let i=0;i<index.count;i++) hash=Math.imul(hash^index.getX(i),16777619);
    console.log(node.name,mask,"faces",ranges.length/2,"ranges",index.count,"indices");
    cuts.push({ name:node.name,count:index.count,hash,ranges });
  }
});
if (!cuts.some(q=>q.name==="forgebakedA0c0") || cuts.length<4) throw Error("Recheck source");
const hearths = [[-10,39,26.34],[10,39,26.34],[0,24.92,3.25],[7.5,24.83,2.98],[-7.5,24.83,2.98]].map(world);
for (const k of [-1,1]) hearths.push(world([k*31.14,4,2.035]));
const meshes=lightArchitecture({
  samples, parts:[...parts,...additions], world, light, names, occluders, labelsName:"_KILN",
  divide:part=>part.label.endsWith("shaft") ? 1.26 : part.label.startsWith("shop") ? .98 : .814,
  group:part=>part.label.startsWith("shop")?part.label:"kilns",
  extra:name=>name==="kilns"?{cuts}:undefined,
  source:p=>hearths.find(l=>l.distanceToSquared(p)<18),
  spread(toLight,id,x,y) {
    toLight.x+=(id>=13 ? .22:.47)*x;
    toLight.y+=(id>=13 ? .145:.49)*y;
    toLight.z+=(id>=13 ? .36:.41)*x+.21*y;
  },
});
await writeCastings(target || new URL("fx/forge-kilns.glb.gz",folder),meshes);
