/**
 * Mission Hall's movable screens, entrance, records office and suspended
 * tablets. Measurement source is the actual shipped mesh. The untouched
 * lattice panels remain in place on the closed leaves. Only the stock
 * emissive paper and the selected open leaves are removed.
 * node client/scripts/mission-hall.mjs [rays] [result]
 */
import { registry, finishes, sources } from "./mission-registry.mjs";
import { writeCastings } from "./forge-pack.mjs";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { lightArchitecture } from "./architectural-light.mjs";

const folder = new URL("../public/sect/",import.meta.url);
const [rays="84",target] = process.argv.slice(2);
const samples = Number(rays);
if (!Number.isSafeInteger(samples)||samples<4) throw Error("Invalid ray count");
const { light } = JSON.parse(readFileSync(new URL("full/live/mission/index.json",folder),"utf8"));
const bytes = gunzipSync(readFileSync(new URL("full/mission.glb.gz",folder)));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json})=>{
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  return { name:"registry" };
});
const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
scene.updateMatrixWorld(true);

const yaw=Math.atan2(115,140), c=Math.cos(yaw), s=Math.sin(yaw);
const world=([x,y,z])=>new Vector3(-150+x*c-y*s,140+z,-625-x*s-y*c);
const local=p=>new Vector3((p.x+150)*c-(p.z+625)*s,-(p.x+150)*s-(p.z+625)*c,p.y-140);
const cuts=[],occluders=[];
function open(p) {
  if (p.z<4.978||p.z>9.229||Math.abs(p.y-22.5)>.134) return false;
  return Math.abs(p.x)<2.759 || (p.x> -6.786 && p.x< -4.498) || (p.x>4.498&&p.x<6.786);
}
scene.traverse(node=>{
  if(!node.isMesh || !node.geometry.index)return;
  const {index,attributes:{position}} = node.geometry;
  const vertices=Array.from({length:position.count},(_,i)=>
    new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
  const corners=vertices.map(local);
  const timber=node.name==="hotspotmission_1";
  const handles=node.name==="hotspotmission_7";
  const paper=node.name==="hotspotmission_5";
  const ranges=[];
  const removed=[];
  let count=0;
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i),b=index.getX(i+1),d=index.getX(i+2);
    // The cylindrical footings occupy the corners of the door
    // opening too. Limit the search to the exported leaf groups.
    const leaf=(timber&&i>=296769&&i<358221)||(handles&&i>=8682&&i<9702);
    if (paper||(leaf&&open(corners[a])&&open(corners[b])&&open(corners[d]))) {
      if(ranges.at(-1)===i)ranges[ranges.length-1]=i+3;
      else ranges.push(i,i+3);
      count++;
      continue;
    }
    if(leaf&&Math.abs(corners[a].x)<2.567&&Math.abs(corners[a].y-22.5)<.127&&corners[a].z<9.14&&corners[a].z>5.01)
      removed.push([corners[a],corners[b],corners[d]]);
    if (node.name==="hotspotmission_4") continue;
    if ((Math.abs(corners[a].x)>28||corners[a].z<0)&&
        (Math.abs(corners[b].x)>28||corners[b].z<0)&&
        (Math.abs(corners[d].x)>28||corners[d].z<0))continue;
    for(const j of [a,b,d]) occluders.push(vertices[j].x,vertices[j].y,vertices[j].z);
  }
  if (removed.length) throw Error("Partial leaf: "+JSON.stringify(removed.slice(0,2)));
  if(!count)return;
  let hash=2166136261;
  for(let j=0;j<index.count;j++) hash=Math.imul(hash^index.getX(j),16777619);
  console.log(node.name,count,"faces",ranges.length/2,"ranges",index.count,"indices");
  cuts.push({name:node.name,hash,count:index.count,ranges});
});
if (cuts.length!==3||cuts.some(c=>c.ranges.length!==(c.name==="hotspotmission_5"?2:6))) throw Error("Unexpected source");
const parts=registry();
const lamps=sources.map(world);
const meshes=lightArchitecture({
  samples, parts, world, light, names:finishes, occluders, labelsName:"_WOOD",
  divide:g=>g.label==="registry"?.64:.87,
  group:g=>g.label, extra:name=>name==="registry"?{cuts}:undefined,
  casts:mat=>mat!=="silk"&&mat!=="wick",
  source:p=>{
    let nearby, reach=19;
    for(const lamp of lamps) {
      const d=p.distanceToSquared(lamp);
      if (d<reach) { nearby=lamp;reach=d; }
    }
    return nearby;
  },
  spread(point,id,x,y) {
    point.x+=.215*x;
    point.y+=.296*y;
    point.z+=.147*(x+y);
  },
});
await writeCastings(target||new URL("fx/mission-joinery.glb.gz",folder),meshes);
