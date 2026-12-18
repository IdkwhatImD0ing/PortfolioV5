/**
 * Sample the two area lights, sky aperture and light leaking out of the
 * existing rune channels. All visibility is projected from the actual
 * arena geometry. No UV transfer is needed on the re-cut stonework.
 *
 * node client/scripts/arena-light.mjs [resolution] [samples] [output]
 */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ARENA_HANGS, inHang } from "../src/lib/sect/idle.ts";

const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve("next/package.json"))("sharp");
const root=new URL("../public/sect/full/",import.meta.url);
const bytes=gunzipSync(readFileSync(new URL("arena.glb.gz",root)));
const {light}=JSON.parse(readFileSync(new URL("live/arena/index.json",root)));
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json})=>{
  json.materials=json.materials.map(({name})=>({name}));
  return {name:"arenaGeometry"};
});
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
scene.updateMatrixWorld(true);
const center=new Vector3(-35,120,-485);
const n=Number(process.argv[2]||1536),count=Number(process.argv[3]||36);
const size=n*n, scale=n/70, origin=n*.5-.5;
// The banners still close the sky. Their moving direct shadows come from
// banner-shadow.ts, so omit the fabric from both direct-light projections.
// The rods, finials, hooks and poles remain solid.
const emit=[],solids=[],silk=[];
scene.traverse(m=>{
  if(!m.isMesh)return;
  const lit=/glowrune/.test(m.name);
  const g=m.geometry,p=g.attributes.position,idx=g.index;
  const pos=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(center));
  for(let i=0;i<idx.count;i+=3){
    const a=pos[idx.getX(i)],b=pos[idx.getX(i+1)],c=pos[idx.getX(i+2)];
    const hi=Math.max(a.y,b.y,c.y),lo=Math.min(a.y,b.y,c.y);
    if(hi<-.32 || lo>48)continue;
    if(!lit&&hi<.375&&Math.max(a.x*a.x+a.z*a.z,b.x*b.x+b.z*b.z,c.x*c.x+c.z*c.z)<29.98**2) {
      if(hi<.08)continue;
    }
    const fabric=m.material.name==="baked.arena_A0"&&lo>2&&hi<8.9&&ARENA_HANGS.some(h=>
      inHang(h,a.x-35,a.y+120,a.z-485)&&inHang(h,b.x-35,b.y+120,b.z-485)&&inHang(h,c.x-35,c.y+120,c.z-485));
    const t=lit?emit:fabric?silk:solids;
    t.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
  }
});
console.log(n,count,solids.length/9,"occluding faces",silk.length/9,"moving",emit.length/9,"emissive");
const zbuf=new Float32Array(size);
const heights=new Float32Array(size);
for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k++){
  const r=Math.hypot(i-origin,j-origin)/scale;
  heights[k]=r<8.2?.353:r<8.6?.171:r<30?.023:r<30.4?-.155:-.329;
}
// A depth map in the plane normalised to y=0. Offset the lookup for the
// actual receiving height, including the risers beside the fan sockets.
function draw(verts,lx,lz){
  zbuf.fill(-1);
  for(let i=0;i<verts.length;i+=9){
    const y=verts[i+1],v=verts[i+4],w=verts[i+7];
    const ax=(verts[i]-lx*y)*scale+origin,ay=(verts[i+2]-lz*y)*scale+origin;
    const bx=(verts[i+3]-lx*v)*scale+origin,by=(verts[i+5]-lz*v)*scale+origin;
    const cx=(verts[i+6]-lx*w)*scale+origin,cy=(verts[i+8]-lz*w)*scale+origin;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(n-1,Math.floor(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(n-1,Math.floor(Math.max(ay,by,cy)));
    if(x0>x1||y0>y1)continue;
    const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
    const det=ux*vy-uy*vx;
    if(Math.abs(det)<1.e-7)continue;
    const ds=vy/det,dt=-uy/det;
    for(let dy=y0;dy<=y1;dy++){
      let s=((x0-ax)*vy-(dy-ay)*vx)/det,t=((dy-ay)*ux-(x0-ax)*uy)/det;
      let k=dy*n+x0;
      for(let dx=x0;dx<=x1;dx++,s+=ds,t+=dt,k++){
        if(s>=0 && t>=0 && s+t<=1)zbuf[k]=Math.max(zbuf[k],y+(v-y)*s+(w-y)*t);
      }
    }
  }
}
const all=new Float32Array(solids), mark=new Float32Array(emit);
const sky=new Float32Array(all.length+silk.length);
sky.set(all);
sky.set(silk,all.length);
draw(mark,0,0);
const crest=Buffer.from(zbuf.map(v=>v>0?255:0));
const blur=(buffer,r)=>sharp(buffer,{raw:{width:n,height:n,channels:1}})
  .blur(r*scale).greyscale().raw().toBuffer();
const [narrow,wide]=await Promise.all([blur(crest,.119),blur(crest,.32)]);
const records=Buffer.alloc(size*4);
for(let k=0;k<size;k++)records[k*4+3]=3+Math.min(252,Math.round(narrow[k]*.74+wide[k]*.92));
for(const [channel,source] of [light.sun,light.key,null].entries()){
  const weight=new Float32Array(size);
  const lamp=new Vector3(...(source?.dir??[0,1,0])).normalize();
  const u=new Vector3(-lamp.z,0,lamp.x);
  if(!u.lengthSq())u.x=1;
  u.normalize();
  const v=new Vector3().crossVectors(lamp,u);
  const radius=source?Math.tan(Math.PI*source.angleDeg/360):1;
  for(let j=0;j<count;j++){
    const r=Math.sqrt((j+.5)/count),a=2.39996323*j;
    const d=lamp.clone().multiplyScalar(source?1:Math.sqrt(1-r*r))
      .addScaledVector(u,r*radius*Math.cos(a)).addScaledVector(v,r*radius*Math.sin(a));
    const x=d.x/d.y,z=d.z/d.y;
    draw(source?all:sky,x,z);
    for(let iz=0,k=0;iz<n;iz++)for(let ix=0;ix<n;ix++,k++){
      const h=heights[k],i=Math.round(ix-x*scale*h),t=Math.round(iz-z*scale*h);
      if(i<0||i>=n||t<0||t>=n)continue;
      const height=zbuf[t*n+i]-h;
      if(height>.023)weight[k]+=source?1:.38+.62*Math.exp(-height*.55/d.y);
    }
  }
  const values=Buffer.from(weight.map(k=>Math.round(255*(1-k/count))));
  const smooth=await blur(values,channel===0?.072:channel===1?.108:.076);
  for(let k=0;k<size;k++)records[k*4+channel]=smooth[k];
  console.log("Channel",channel,"done");
}
const image=await sharp(records,{raw:{width:n,height:n,channels:4}}).webp({quality:93,alphaQuality:100,effort:6}).toBuffer();
writeFileSync(process.argv[4]??new URL("../public/sect/fx/duel-light.webp",import.meta.url),image);
console.log(image.length,createHash("sha256").update(image).digest("hex").slice(0,12));
