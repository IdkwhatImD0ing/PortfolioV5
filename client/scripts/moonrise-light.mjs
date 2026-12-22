/**
 * Area shadows on the Moon-Gazing Summit. Run from client under Node
 * 24+ on one CPU. Project the actual packed terrace, lanterns, pavilion
 * and rails onto each of the four walkable levels. Each visible texel
 * records visibility to the broad moon, open sky and lit silk. RGB
 * intensity is evaluated in the renderer, including angle of view.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
sharp.concurrency(1);
const full = new URL("../public/sect/full/",import.meta.url);
const start = Date.now();
const elapsed = ()=>((Date.now()-start)/1000).toFixed(1)+"s";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json})=>{
  for (const obj of json.meshes) for (const p of obj.primitives) {
    p.attributes = {POSITION:p.attributes.POSITION};
    delete p.material;
  }
  return {name:"positions"};
});
const raw = gunzipSync(readFileSync(new URL("summit.glb.gz",full)));
const { scene } = await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),"");
scene.updateMatrixWorld(true);
const yaw = Math.atan2(185,165), step = Math.PI/4;
const cos = Math.cos(yaw), sin = Math.sin(yaw);
const origin = new Vector3(0,320,-1500);
const { moon } = JSON.parse(readFileSync(new URL("meta.json",full)));
const key = new Vector3(...moon.position).sub(origin);
const radius = moon.radius/key.length();
key.normalize();
const tangent = new Vector3(key.z,0,-key.x).normalize();
const vertical = tangent.clone().cross(key).normalize();
const levels = [0,1,2.2,2.9];
const width = 768;
const span = 80;
const half = width/2-.5;
const px = width/span;
const area = width*width;
const covered = new Uint8Array(area);
const layer = new Uint8Array(area);
const direct = new Float32Array(area), hemi = new Float32Array(area);
const amber = new Float32Array(area), incident = new Float32Array(area);
const pos = (x,z)=>[cos*x+sin*z,cos*z-sin*x];
const lamps = [];
for (const x of [-1,1]) {
  for (const [u,h,v,falloff,power] of [[15.6,1.83,33.2,5.1,1],[6.4,1.5695,26.4,4.8,1],[4.4,3.7695,-11.8,4.8,1]]) {
    const [a,b] = pos(u*x,v);
    lamps.push([a,h,b,falloff,power,.151]);
  }
}
for (let k=0;k<8;k++) {
  const angle = yaw+(k+.5)*step;
  lamps.push([9.03*Math.sin(angle),8.69,9.03*Math.cos(angle),8.2,1.26,.371]);
}
lamps.push([1.742,4.385,5.076,4.3,.84,.139]);

// Pick the marble tread under each sample. The last, octagonal plinth
// has exactly 7.82 metres of run from its centre to the middle of a bay.
for (let j=0;j<width;j++) for (let i=0;i<width;i++) {
  const x = (i-half)/px, z=(j-half)/px, r=Math.hypot(x,z);
  const a = Math.atan2(x,z)-yaw;
  const face = r*Math.cos(a-step*Math.round(a/step));
  layer[j*width+i] = r>24 ? 0:r>14 ? 1:face>7.821 ? 2:3;
}

// A world-space buffer per level. Skip the receiver itself, thin script
// and glowing paper. Light passes through the silk, the ribbing and caps
// remain in the casting mesh.
const pieces = [];
scene.traverse(mesh=>{
  if (!mesh.isMesh || /glow|detailrock|detailground|bakedcraftsummitrock|cranes/.test(mesh.name)) return;
  if (!/^summitbaked|^hotspotsummit|^bakedcraftsummit$/.test(mesh.name)) return;
  const {position:p} = mesh.geometry.attributes;
  const I = mesh.geometry.index.array;
  const data = new Float64Array(p.count*3);
  const point = new Vector3();
  for (let i=0;i<p.count;i++) point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(origin).toArray(data,i*3);
  const faces = [];
  for (let j=0;j<I.length;j+=3) {
    const a = I[j]*3,b=I[j+1]*3,c=I[j+2]*3;
    if (Math.max(data[a+1],data[b+1],data[c+1])<.016) continue;
    const x = (data[a]+data[b]+data[c])/3;
    const y = (data[a+1]+data[b+1]+data[c+1])/3;
    const z = (data[a+2]+data[b+2]+data[c+2])/3;
    const r = Math.hypot(x,z);
    if (r>40.35 || y>26) continue;
    if (mesh.name==="bakedcraftsummit" && y>8.1 && y<9.26) {
      const len = Math.hypot(data[a]-data[b],data[a+1]-data[b+1],data[a+2]-data[b+2]);
      const len2 = Math.hypot(data[b]-data[c],data[b+1]-data[c+1],data[b+2]-data[c+2]);
      const len3 = Math.hypot(data[c]-data[a],data[c+1]-data[a+1],data[c+2]-data[a+2]);
      if (Math.min(len,len2,len3)>.061) continue;
    }
    faces.push(a,b,c);
  }
  if (faces.length) pieces.push({data,faces:Uint32Array.from(faces)});
});
console.log(elapsed(),"casters",pieces.reduce((n,p)=>n+p.faces.length/3,0));

// Conservative near-plane clipping in double precision, including the
// vertical faces of the two stepping tiers. The visible receivers are
// assigned after each projection, so only four separate planes are needed.
const soup = new Float32Array(pieces.reduce((n,p)=>n+3*p.faces.length,0));
let count;
function prepare(h,lamp) {
  count = 0;
  const max = lamp ? lamp[1]-.028:Infinity;
  for (const {data:d,faces} of pieces) for (let i=0;i<faces.length;i+=3) {
    const a = faces[i], b=faces[i+1], c=faces[i+2];
    const ya = d[a+1], yb=d[b+1], yc=d[c+1];
    if (Math.max(ya,yb,yc)<=h+.019 || Math.min(ya,yb,yc)>=max) continue;
    if (lamp) {
      const x=lamp[0], z=lamp[2], reach=lamp[3]+.78;
      if (Math.min(d[a],d[b],d[c])>x+reach || Math.max(d[a],d[b],d[c])<x-reach ||
          Math.min(d[a+2],d[b+2],d[c+2])>z+reach || Math.max(d[a+2],d[b+2],d[c+2])<z-reach) continue;
      // Open panes in the stone lanterns and the reading lamp. The opaque
      // pedestal still casts its short contact shadow beneath the light.
      const dx = (d[a]+d[b]+d[c])/3-x, dz = (d[a+2]+d[b+2]+d[c+2])/3-z;
      if (lamp[5]<.2 && dx*dx+dz*dz<.172 && (ya+yb+yc)/3>lamp[1]-.472) continue;
    }
    for (let j=i;j<i+3;j++) {
      const f = faces[j];
      soup[count++] = d[f]; soup[count++] = Math.max(h,Math.min(max,d[f+1]))-h; soup[count++] = d[f+2];
    }
  }
}

function raster(ax,az,bx,bz,cx,cz) {
  if (Math.min(ax,bx,cx)>=width || Math.max(ax,bx,cx)<0 ||
      Math.min(az,bz,cz)>=width || Math.max(az,bz,cz)<0) return;
  let v;
  if (az>bz) {v=az;az=bz;bz=v;v=ax;ax=bx;bx=v;}
  if (bz>cz) {v=bz;bz=cz;cz=v;v=bx;bx=cx;cx=v;}
  if (az>bz) {v=az;az=bz;bz=v;v=ax;ax=bx;bx=v;}
  const start=Math.max(0,Math.ceil(az)), end=Math.min(width,Math.ceil(cz));
  if (start>=end) return;
  const u=(cx-ax)/(cz-az);
  const low=bz>az ? (bx-ax)/(bz-az):0;
  const high=cz>bz ? (cx-bx)/(cz-bz):0;
  for (let z=start;z<end;z++) {
    const a=ax+(z-az)*u, b=z<bz ? ax+(z-az)*low:bx+(z-bz)*high;
    const x0=Math.max(0,Math.ceil(Math.min(a,b))), x1=Math.min(width,Math.ceil(Math.max(a,b)));
    for (let j=z*width+x0;j<z*width+x1;j++) covered[j]=1;
  }
}

const tau = Math.PI*2;
const turn = tau*.38196601125;
const sunCount = 31, skyCount = 31;
for (let tier=0;tier<4;tier++) {
  const h = levels[tier];
  prepare(h,null);
  for (let k=0;k<sunCount+skyCount;k++) {
    const az = k*turn;
    const l = k<sunCount ? key.clone()
      .addScaledVector(tangent,radius*Math.cos(az)*Math.sqrt((k+.27)/sunCount))
      .addScaledVector(vertical,radius*Math.sin(az)*Math.sqrt((k+.27)/sunCount)):
      new Vector3(Math.cos(az),0,Math.sin(az));
    if (k>=sunCount) {
      const y = (k-sunCount+.5)/skyCount;
      l.multiplyScalar(Math.sqrt(1-y)); l.y=Math.sqrt(y);
    }
    const dx=l.x/l.y, dz=l.z/l.y;
    covered.fill(0);
    for (let i=0;i<count;i+=9) {
      raster((soup[i]-dx*soup[i+1])*px+half,(soup[i+2]-dz*soup[i+1])*px+half,
        (soup[i+3]-dx*soup[i+4])*px+half,(soup[i+5]-dz*soup[i+4])*px+half,
        (soup[i+6]-dx*soup[i+7])*px+half,(soup[i+8]-dz*soup[i+7])*px+half);
    }
    const array=k<sunCount ? direct:hemi;
    const inc=k<sunCount ? 1/sunCount:1/skyCount;
    for (let i=0;i<area;i++) if (layer[i]===tier && !covered[i]) array[i]+=inc;
  }
  for (const lamp of lamps) {
    const [x,y,z,reach,power,size]=lamp;
    const dh=y-h;
    if (dh<.07 || dh>reach+.5) continue;
    prepare(h,lamp);
    for (let k=0;k<13;k++) {
      const t=k*turn;
      const r=size*Math.sqrt(k/12);
      const sx=x+Math.cos(t)*r, sz=z+Math.sin(t)*r;
      const sy=dh+size*.61*Math.sin(1.94*k);
      covered.fill(0);
      for (let i=0;i<count;i+=9) {
        const a=sy/Math.max(.024,sy-soup[i+1]);
        const b=sy/Math.max(.024,sy-soup[i+4]);
        const c=sy/Math.max(.024,sy-soup[i+7]);
        raster((sx+(soup[i]-sx)*a)*px+half,(sz+(soup[i+2]-sz)*a)*px+half,
          (sx+(soup[i+3]-sx)*b)*px+half,(sz+(soup[i+5]-sz)*b)*px+half,
          (sx+(soup[i+6]-sx)*c)*px+half,(sz+(soup[i+8]-sz)*c)*px+half);
      }
      const j0=Math.max(0,Math.floor((z-reach)*px+half)), j1=Math.min(width,(z+reach)*px+half);
      const i0=Math.max(0,Math.floor((x-reach)*px+half)), i1=Math.min(width,(x+reach)*px+half);
      for (let j=j0;j<j1;j++) for (let i=i0;i<i1;i++) {
        const index=j*width+i;
        if (layer[index]!==tier) continue;
        const a=(i-half)/px-x,b=(j-half)/px-z;
        const off=a*a+b*b, sq=off+dh*dh;
        const falloff=Math.max(0,1-off/(reach*reach));
        const energy=power*falloff*falloff*dh/((sq+.182)*Math.sqrt(sq));
        incident[index]+=energy;
        if (!covered[index]) amber[index]+=energy;
      }
    }
  }
  console.log(elapsed(),"receiver",tier);
}

// Keep the shadow data independent of lighting intensity and the
// analytic falloff. At a distant LOD use the mean of the small texels.
const pixels=Buffer.alloc(area*3);
for (let i=0;i<area;i++) {
  pixels[3*i]=Math.round(255*direct[i]);
  pixels[3*i+1]=Math.round(255*hemi[i]);
  const value = incident[i]>.0001 ? amber[i]/incident[i]:1;
  pixels[3*i+2]=Math.round(value*15)*17;
}
const size=512;
const smooth=await sharp(pixels,{raw:{width,height:width,channels:3}}).resize(size,size).raw().toBuffer();
for (let i=0;i<smooth.length;i++) {
  const q=i%3===1 ? 7:10;
  smooth[i]=Math.round(Math.round(smooth[i]*q/255)*255/q);
}
const bytes=await sharp(smooth,{raw:{width:size,height:size,channels:3}}).webp({lossless:true,effort:5}).toBuffer();
writeFileSync(process.argv[2]??new URL("../public/sect/fx/summit-pools.webp",import.meta.url),bytes);
console.log(elapsed(),"Summit transfer",bytes.length,createHash("sha256").update(bytes).digest("hex").slice(0,12));