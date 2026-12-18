/**
 * Keep the Formation altar complete when the next area is missing or
 * has not arrived yet. Extract just the original chant, inlaid ring and
 * two braziers exported to Abode. Their transform is preserved exactly.
 * The per-face carves also let the renderer put the originals back as
 * soon as Formation is absent, without redrawing the ring over itself.
 *
 * node client/scripts/dial-inlays.mjs <output.glb.gz> [cut-list.json]
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { writeCastings } from "./forge-pack.mjs";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const root = new URL("../public/sect/full/", import.meta.url);
const center = new Vector3(65,220,-1195);
const parts = [], removals = {};
const active = new Map([
  ["abodebakedA0c7",0], ["abodebakedA0glowflame",1],
  ["abodebakedA0glowformation_rune",2], ["abodebakedA0glowmolten",3],
  ["abodebakedA0glowrune_gold",4], ["abodebakedA0surfacemetalc0",5],
  ["abodebakedvcsurfacemetalc0",6], ["abodebakedvcsurfacemetalc1",7],
  ["proxyabodec3",8], ["proxyabodeglow",9],
]);

async function fromPack(key) {
  const data = gunzipSync(readFileSync(new URL(key+".glb.gz",root)));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let image;
  loader.register(({json}) => {
    if (key==="abode") {
      const start=28+data.readUInt32LE(12);
      const b=json.bufferViews[json.images[0].bufferView];
      image=data.subarray(start+b.byteOffset,start+b.byteOffset+b.byteLength);
    }
    for(const material of json.materials) delete material.pbrMetallicRoughness?.baseColorTexture;
    return {name:"inlay"};
  });
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
  const atlas=image?await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true}):null;
  scene.updateMatrixWorld(true);
  scene.traverse(m=>{
    if (!m.isMesh || !active.has(m.name)) return;
    const label=active.get(m.name);
    const {index,attributes:{position:p,color:c,uv}}=m.geometry;
    const pos=new Vector3();
    const near=Array.from({length:p.count},(_,i)=>{
      pos.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center);
      return Math.hypot(pos.x,pos.z)<26 && pos.y>-.16 && pos.y<4;
    });
    const ix=index.array;
    const ranges=[], order=new Map(), faces=[];
    for(let f=0;f<ix.length;f+=3) {
      if (!near[ix[f]] || !near[ix[f+1]] || !near[ix[f+2]]) continue;
      if (ranges.length && ranges.at(-1)===f/3) ranges[ranges.length-1]++;
      else ranges.push(f/3,f/3+1);
      for(let j=0;j<3;j++) {
        const i=ix[f+j];
        if (!order.has(i)) order.set(i,order.size);
        faces.push(order.get(i));
      }
    }
    removals[m.name]=[p.count,ix.length/3,ranges];
    const count=order.size;
    console.log(m.name,{count,faces:faces.length/3,spans:ranges.length/2});
    if (key!=="abode") return;
    const position=new Float32Array(3*count), record=new Uint8Array(4*count), info=new Uint8Array(4*count);
    // Atlas records are sRGB. The last two meshes use the exporter’s
    // linear vertex colours. Quantise in the same box as the source.
    const scale=m.scale.x;
    if (scale!==m.scale.y||scale!==m.scale.z||m.quaternion.w!==1) throw Error("Unrecognized transform "+m.name);
    for(const [i,out] of order) {
      pos.fromBufferAttribute(p,i).multiplyScalar(scale).toArray(position,out*3);
      if(c) record.set([c.getX(i)*255,c.getY(i)*255,c.getZ(i)*255,255].map(Math.round),out*4);
      else {
        const {info:{width:w,height:h},data}=atlas;
        const sample=3*(Math.min(w-1,Math.floor(uv.getX(i)*w))+w*Math.min(h-1,Math.floor(uv.getY(i)*h)));
        record.set([data[sample],data[sample+1],data[sample+2],255],out*4);
      }
    }
    parts.push({name:"dial-part-"+label,position,origin:m.position.toArray(),scale,
      labelsName:"COLOR_0",infoName:"_PAD",record,info,index:faces});
  });
}

await fromPack("abode");
await fromPack("backdrop");
if (parts.length!==8 || Object.keys(removals).length!==10) throw Error("Missing inlay source");
await writeCastings(process.argv[2],parts);
if (process.argv[3]) writeFileSync(process.argv[3],JSON.stringify(removals));
