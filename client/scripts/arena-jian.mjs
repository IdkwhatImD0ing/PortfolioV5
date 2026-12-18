/**
 * Bake soft directional visibility, sky access and sheltered joints onto
 * the original Heavy Iron Sword. Use export_jian.py to make the input.
 * node client/scripts/arena-jian.mjs source.json 128 [test.glb.gz]
 */
import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Quaternion, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { writeCastings } from "./forge-pack.mjs";

const [source, count="128", target] = process.argv.slice(2);
const samples=Number(count);
if (!source || !Number.isSafeInteger(samples) || samples<4) throw Error("Pass source and ray count");
const {objects,origin,spin}=JSON.parse(readFileSync(source));
const {light}=JSON.parse(readFileSync(new URL("../public/sect/full/live/arena/index.json",import.meta.url)));
const orientation=new Quaternion(...spin), inverse=orientation.clone().invert();
const slots=["spine","flank","rim","molten","props_iron_heavy","iron","blued","bronze",
  "aged","brass","gilt","jade","celadon","light","cord","leather","cloth_black","props_rope"];
const index=[], vertices=[], codes=[];
const lookup=new Map();
function place(p,id){
  const key=[id,...p.map(c=>Math.round(c*30000))].join(",");
  if(lookup.has(key))return lookup.get(key);
  const j=vertices.length;
  vertices.push(p);
  codes.push(id);
  lookup.set(key,j);
  return j;
}
function length(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);}
function refine(a,b,c,id,step) {
  const x=length(a,b), y=length(b,c), z=length(c,a);
  if(Math.max(x,y,z)<=step || Math.max(a[2],b[2],c[2])<-29) {
    index.push(place(a,id),place(b,id),place(c,id));
    return;
  }
  if(y>x && y>=z)[a,b,c]=[b,c,a];
  else if(z>x && z>y)[a,b,c]=[c,a,b];
  const mid=a.map((v,i)=>(b[i]+v)*.5);
  refine(a,mid,c,id,step);
  refine(mid,b,c,id,step);
}
for(const part of objects){
  const first=vertices.length;
  for(const [mat,i,j,k] of part.faces){
    const tag=slots.indexOf(mat);
    if(tag<0)throw Error("No finish for "+mat);
    const step=tag===3?8:tag<=2?.71:part.label==="shoes"?1.62:tag<=6?.755:.827;
    refine(part.vertices[i],part.vertices[j],part.vertices[k],tag,step);
  }
  console.log(part.label,vertices.length-first);
}
const position=vertices.flatMap(p=>p.slice(0,3));
console.log("total",vertices.length,index.length/3);
if(vertices.length>=65536) throw Error("Outside ushort");
const geo=new BufferGeometry().setAttribute("position",new BufferAttribute(Float32Array.from(position),3));
geo.setIndex(index);
const bvh=new MeshBVH(geo,{indirect:true});
const helper=new Vector3(), bitangent=new Vector3(), front=new Vector3(0,0,1), side=new Vector3(1,0,0);
const ray=new Ray(),normal=new Vector3(), up=new Vector3(0,1,0).applyQuaternion(inverse);
function basis(n) {
  helper.crossVectors(Math.abs(n.z)<.922?front:side,n).normalize();
  bitangent.crossVectors(n,helper);
}
function disk(n) {
  return Array.from({length:n},(_,i)=>{
    const r=(i+.5)/n, phi=2.39996323*i;
    return [Math.cos(phi)*Math.sqrt(r),Math.sin(phi)*Math.sqrt(r),Math.sqrt(1-r)];
  });
}
const sky=disk(samples);
const lamps=[light.sun,light.key].map(({dir,angleDeg})=>{
  const axis=new Vector3(...dir).applyQuaternion(inverse).normalize();
  basis(axis);
  const scale=Math.tan(angleDeg*Math.PI/360);
  return disk(Math.ceil(samples/4)).map(([x,y])=>axis.clone().addScaledVector(helper,x*scale)
    .addScaledVector(bitangent,y*scale).normalize());
});
const byte=n=>Math.round(Math.max(0,Math.min(255,n*255)));
const record=[],info=[];
function visibility(set){
  let hit=0;
  for(const v of set) {
    if(v.dot(normal)<-.21) continue;
    ray.direction.copy(v);
    if(!bvh.raycastFirst(ray,DoubleSide,.002,24))hit++;
  }
  return byte(hit/set.length);
}
for(const [i,p] of vertices.entries()) {
  normal.fromArray(p,3).normalize();
  record.push(...normal.toArray().map(x=>byte(.5+.5*x)),codes[i]);
  if(codes[i]===3 || p[2]<-30) {info.push(0,0,208,255);continue;}
  basis(normal);
  ray.origin.fromArray(p).addScaledVector(normal,.0043);
  let light=0, weight=0, clear=0;
  for(const [a,b,c] of sky) {
    ray.direction.copy(normal).multiplyScalar(c).addScaledVector(helper,a).addScaledVector(bitangent,b);
    const d=bvh.raycastFirst(ray,DoubleSide,.002,6)?.distance??100;
    const w=.61+.39*ray.direction.dot(up);
    weight+=w;
    light+=w*(1-.7*Math.exp(-1.9*d)-.3*Math.exp(-.41*d));
    clear+=1-Math.exp(-16*d);
  }
  info.push(visibility(lamps[0]),visibility(lamps[1]),byte(light/weight),byte(clear/samples));
}
await writeCastings(target||new URL("../public/sect/fx/arena-jian.glb.gz",import.meta.url),[{
  name:"hotspotarena_1", extra:{hotspot:"arena"}, scale:40.25, spin,
  origin:new Vector3(0,0,-26).applyQuaternion(orientation).add(new Vector3(...origin)).toArray(),
  position:position.map((x,i)=>i%3===2?x+26:x), index, record, info, labelsName:"_ALLOY", infoName:"_LIGHT",
}]);
