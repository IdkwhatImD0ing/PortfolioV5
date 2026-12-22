/**
 * The seven jade tablet faces, at 80 texels per metre plus a 20 cm
 * gutter. Run node client/scripts/mission-jade.mjs [output.webp].
 *
 * Use the same world-space silhouettes as the visible screen. Measure
 * cosine visibility on the stone and the direction of each chased edge
 * under light from the open side of the yard. No fonts or GPU required.
 * R is mineral density, G visibility, B the rolled edges of the lettering.
 */
import { createHash } from "node:crypto";
import { readFileSync,writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { Shop } from "./architectural-timber.mjs";
import { mounting,slots } from "./mission-mount.mjs";

const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve("next/package.json"))("sharp");
const base=new URL("../public/sect/",import.meta.url);
const W=448,H=208,rate=80,scale=2*rate;
const width=28*scale,height=11*scale;
const field=new Float32Array(width*height), strokes=new Uint8Array(width*height);
const point=(x,y,z)=>[(14+x)*scale,z*scale,-30-y];

// Orthographic depth towards the front of the assembly. Keep the
// inscription and metal mask separate from the wood in front of it.
function triangle(a,b,c,role) {
  const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),
        x1=Math.min(width-1,Math.floor(Math.max(a[0],b[0],c[0]))),
        z0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),
        z1=Math.min(height-1,Math.floor(Math.max(a[1],b[1],c[1])));
  if (x1<x0 || z1<z0 || Math.max(a[2],b[2],c[2])<.374 || Math.min(a[2],b[2],c[2])>3.4) return;
  const abx=b[0]-a[0],abz=b[1]-a[1],acx=c[0]-a[0],acz=c[1]-a[1];
  const det=abx*acz-abz*acx;
  if (Math.abs(det)<1e-9) return;
  for(let y=z0;y<=z1;y++) for(let x=x0;x<=x1;x++){
    const u=((x-a[0])*acz-(y-a[1])*acx)/det;
    const v=((y-a[1])*abx-(x-a[0])*abz)/det;
    if(u<0||v<0||u+v>1) continue;
    const d=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
    const index=y*width+x;
    if(d>field[index])field[index]=d;
    if(role&&d>.401) strokes[index]=1;
  }
}

async function wall() {
  const file=gunzipSync(readFileSync(new URL("full/mission.glb.gz",base)));
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(({json})=>{
    for(const m of json.meshes)for(const p of m.primitives)delete p.material;
    return {name:"shadow"};
  });
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),"");
  scene.updateMatrixWorld(true);
  const yaw=Math.atan2(115,140),c=Math.cos(yaw),s=Math.sin(yaw);
  const p=new Vector3();
  let pieces=0;
  scene.traverse(n=>{
    if(!n.isMesh||!n.geometry.index) return;
    const role=/^hotspotrole[0-6]_[123]$/.test(n.name);
    if(role) pieces++;
    const {attributes:{position},index}=n.geometry;
    const pts=Array.from({length:position.count},(_,i)=>{
      p.fromBufferAttribute(position,i).applyMatrix4(n.matrixWorld);
      const x=p.x+150,z=p.z+625;
      return point(x*c-z*s,-x*s-z*c,p.y-140);
    });
    const ix=index.array;
    for(let i=0;i<ix.length;i+=3)triangle(pts[ix[i]],pts[ix[i+1]],pts[ix[i+2]],role);
  });
  if(pieces!==21) throw Error("Unexpected mission inscription count "+pieces);
  const mounts=new Shop("accounts");
  mounting(mounts);
  const points=mounts.positions.map(p=>point(...p));
  for (const [,a,b,c] of mounts.faces) triangle(points[a],points[b],points[c],false);
}

const azimuths=32;
const rays=Array.from({length:azimuths},(_,k)=>{
  const a=2*Math.PI*(k+.414)/azimuths;
  const x=Math.cos(a),z=Math.sin(a);
  const offsets=[],slope=[];
  for(let radius=1;radius<4.62*scale;radius=radius*1.28+.68) {
    const u=Math.round(x*radius),v=Math.round(z*radius);
    offsets.push([u,v]);
    slope.push(scale/Math.hypot(u,v));
  }
  // A sheltered, backlit face. Cool sky to the upper left, weaker
  // bounce from the paving beneath. No direct solar term on this face.
  return {offsets,slope,weight:(1+.52*z-.296*x)/azimuths};
});

function visibility(x,z) {
  let sum=0;
  for (const {offsets,slope,weight} of rays) {
    let horizon=0;
    for(let j=0;j<offsets.length;j++){
      const u=x+offsets[j][0],v=z+offsets[j][1];
      if(u<0||u>=width||v<0||v>=height)break;
      const tan=(field[v*width+u]-.371)*slope[j];
      if(tan>horizon)horizon=tan;
    }
    // Integral of cos(theta) over the unoccluded sector up to its horizon.
    sum+=weight/(1+horizon*horizon);
  }
  return sum;
}

// Bevel light is signed. Opposing facets of the same letter return
// very different values. The 12 mm rolling radius also rounds the moon.
function bevel(i){
  let u=0,v=0;
  for(let j=-2;j<=2;j++){
    u+=strokes[i+j*width+2]-strokes[i+j*width-2];
    v+=strokes[i+j+2*width]-strokes[i+j-2*width];
  }
  return .5+.064*u-.079*v;
}

const stone=new ImprovedNoise();
const noise=(x,y,z)=>stone.noise(x,y,z);
function mineral(x,y,k) {
  // Distinct cuts through fibrous stone. Warp the large inclusions,
  // then carry a few finer, pale partings across their boundaries.
  const s=8.317*k+.34;
  const u=x+.38*noise(.77*x,.48*y,s)+.084*noise(x*3.48,y*1.33,s+.71);
  const v=y+(.381-.104*(k%4))*x+.176*noise(x*1.38,y*1.23,s-.34);
  const bed=noise(u*.762,v*.911,s+5.61);
  const tuft=noise(.83*u,.921*v,s)+.55*noise(1.76*u,2.29*v,s-1.62);
  const moss=noise(u*2.72,v*3.18,s+3.61)+.44*noise(u*6.17,v*9.27,s-.091);
  const thread=noise(u*4.23,v*17.76,s+7.124);
  const grain=noise(u*24.3,v*35.7,s+91);
  const parting=Math.abs(noise(u*.873,v*1.824,s+.862)+.096*moss+.025*thread);
  return .47+.274*bed+.282*tuft+.187*moss+.09*thread+.078*grain+
    .221*Math.exp(-19*parting)*(.6+bed);
}

await wall();
const atlas=Buffer.alloc(4*W*2*H*3);
const byte=x=>Math.round(255*Math.max(0,Math.min(1,x)));
for(const [k,slot] of slots.entries()){
  let letters=0;
  for(let v=0;v<H;v++) for(let u=0;u<W;u++){
    const x=(u-W/2+.5)/rate, z=(H/2-v-.5)/rate;
    const a=Math.round(scale*(14+slot.x+x)),b=Math.round(scale*(slot.z+z));
    const i=b*width+a;
    const j=((Math.floor(k/4)*H+v)*4*W+(k%4)*W+u)*3;
    const glow=visibility(a,b);
    const frost=mineral(x,z,k);
    atlas[j]=byte(frost);
    atlas[j+1]=byte(glow);
    atlas[j+2]=byte(bevel(i));
    if(strokes[i]&&Math.abs(x)<2.15&&Math.abs(z)<.7)letters++;
  }
  if(letters<5500) throw Error("Missing lettering for role "+k);
  console.log("Plate",k,letters,"texels of relief");
}
const output=await sharp(atlas,{raw:{width:4*W,height:2*H,channels:3}})
  .webp({quality:94,smartSubsample:true,effort:6}).toBuffer();
writeFileSync(process.argv[2]||new URL("fx/mission-jade.webp",base),output);
console.log(output.length,"bytes",createHash("sha256").update(output).digest("hex").slice(0,12));
