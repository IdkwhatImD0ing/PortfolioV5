/** Sample the real arena at the scale needed by the backdrop. Regenerate
 * after the corresponding scene and arena-jian packs. No images, GPU or
 * browser, just the three local meshes. Node 22.18+, optional output path. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";

const base = new URL("../public/sect/full/",import.meta.url);
const { rev } = JSON.parse(readFileSync(new URL("manifest.json",base)));
await MeshoptSimplifier.ready;

async function read(id) {
  const file = readFileSync(new URL(id+".glb.gz",base));
  const data = gunzipSync(file);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(({ json }) => {
    for (const m of json.meshes) for (const p of m.primitives) delete p.material;
    return { name:"shapes" };
  });
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),"");
  scene.updateMatrixWorld(true);
  const parts=[];
  scene.traverse(m=>{ if(m.isMesh) parts.push(m); });
  return { parts, hash:createHash("sha256").update(file).digest("hex").slice(0,12) };
}

// Work in the court's frame about its centre. Select complete groups rather
// than the tips of triangles, preserving the foundation below it.
function retire(mesh) {
  const { position:p }=mesh.geometry.attributes, ix=mesh.geometry.index.array;
  const parent=Int32Array.from({length:p.count},(_,i)=>i);
  function root(i) {
    while (parent[i]!==i) {
      parent[i]=parent[parent[i]];
      i=parent[i];
    }
    return i;
  }
  for (let i=0;i<ix.length;i+=3) {
    const j=root(ix[i]);
    parent[root(ix[i+1])]=j;
    parent[root(ix[i+2])]=j;
  }
  const groups=new Map(), v=new Vector3();
  for (let i=0;i<p.count;i++) {
    const j=root(i);
    let box=groups.get(j);
    if (!box) {
      box={ side:0, near:-Infinity, far:Infinity, high:-Infinity, low:Infinity, inner:Infinity, outer:0 };
      groups.set(j,box);
    }
    v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    const x=(v.x-v.z-450)*Math.SQRT1_2, z=(v.x+v.z+520)*Math.SQRT1_2;
    const r=Math.hypot(x,z);
    box.side=Math.max(box.side,Math.abs(x));
    box.near=Math.max(z,box.near);
    box.far=Math.min(z,box.far);
    box.high=Math.max(box.high,v.y-120);
    box.low=Math.min(box.low,v.y-120);
    box.inner=Math.min(box.inner,r);
    box.outer=Math.max(box.outer,r);
  }
  const ranges=[];
  let blade=0, stone=0, cloth=0;
  for (let i=0;i<ix.length;i+=3) {
    const { side,near,far,low,high,inner,outer }=groups.get(root(ix[i]));
    if (side<9 && far>-45 && near<-28 && (high>11 || mesh.name.endsWith("glow") && high>1)) blade++;
    else if (outer<29.9 && low>-.1 && high<.51) stone++;
    else if (inner>29.3 && outer<34.9 && low>-.6 && high>1 && high<10.7) cloth++;
    else continue;
    if (ranges.at(-1)===i) ranges[ranges.length-1]=i+3;
    else ranges.push(i,i+3);
  }
  console.log(mesh.name,blade,"blade",cloth,"silk",stone,"inlay");
  return { mesh:mesh.name, length:ix.length, ranges };
}

// Transfer the gilt and quartz lettering from the source triangles into a
// monochrome occupancy field on the plane of the plate. Empty runs cost one
// or two bytes. Only metric spacing, never colour or a camera, enters here.
function traces(parts) {
  const size=768, mask=new Uint8Array(size*size), v=new Vector3();
  for (const mesh of parts) {
    if (!/glowrune_(gold|cyan)$/.test(mesh.name)) continue;
    const p=mesh.geometry.attributes.position, ix=mesh.geometry.index.array;
    const points=Array.from({ length:p.count },(_,i)=>{
      v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      return [(v.x+35)*size/56+size/2-.5, (v.z+485)*size/56+size/2-.5, v.y];
    });
    for (let i=0;i<ix.length;i+=3) {
      const [x,y,h]=points[ix[i]], [u,w]=points[ix[i+1]], [s,t]=points[ix[i+2]];
      if (h<119.96||h>120.18) continue;
      const a=u-x,b=w-y,c=s-x,d=t-y,area=a*d-b*c;
      if (Math.abs(area)<.00001) continue;
      const xmin=Math.max(0,Math.ceil(Math.min(x,u,s))), xmax=Math.min(size-1,Math.floor(Math.max(x,u,s)));
      const ymin=Math.max(0,Math.ceil(Math.min(y,w,t))), ymax=Math.min(size-1,Math.floor(Math.max(y,w,t)));
      for (let j=ymin;j<=ymax;j++) for (let k=xmin;k<=xmax;k++) {
        const f=((k-x)*d-(j-y)*c)/area, g=((j-y)*a-(k-x)*b)/area;
        if (f>=0 && g>=0 && f+g<=1) mask[j*size+k]=1;
      }
    }
  }
  const counts=[];
  let start=0,value=0;
  for (let i=0;i<=mask.length;i++) {
    if (value===mask[i]) continue;
    let n=i-start;
    while (n>=128) { counts.push((n&127)|128); n>>=7; }
    counts.push(n);
    value=mask[i];
    start=i;
  }
  console.log(mask.reduce((a,b)=>a+b,0),"written cells",counts.length,"runs bytes");
  return { size, runs:Buffer.from(counts).toString("base64") };
}

// Preserve even the narrow metal strips. Reducing each stock separately
// prevents the braid, guard outline and bright cracks from disappearing.
function smith(mesh) {
  const {position:p,_alloy:a,_light:l}=mesh.geometry.attributes;
  const ix=mesh.geometry.index.array;
  const coords=new Float32Array(p.count*3);
  for (let i=0;i<p.count;i++) {
    coords[3*i]=p.getX(i)*40.25;
    coords[3*i+1]=p.getY(i)*40.25;
    coords[3*i+2]=p.getZ(i)*40.25-26;
  }
  const budgets=[73,92,124,214,174,65,212,420,540,620,365,295,148,0,198,130,100,76];
  const colours=[
    [31,36,45],[43,48,56],[122,137,155],[253,81,30],
    [31,28,30],[43,45,56],[29,57,71],[128,79,43],[164,109,63],
    [206,147,69],[245,201,119],[43,107,115],[108,209,216],[149,253,244],
    [117,46,33],[67,34,28],[26,20,22],[97,72,54],
  ];
  const records=[], stream=[];
  let last=0,count=0;
  const normal=new Vector3(),v=new Vector3();
  for (const [slot,target] of budgets.entries()) {
    if (!target) continue;
    const faces=[];
    for (let i=0;i<ix.length;i+=3) {
      if(a.array[ix[i]*4+3]===slot) faces.push(ix[i],ix[i+1],ix[i+2]);
    }
    const opts=slot===5||slot===6 ? ["Permissive","Sparse"] : ["Permissive","Prune"];
    const [indices]=MeshoptSimplifier.simplify(new Uint32Array(faces),coords,3,target*3,.15,opts);
    if (!indices.length) throw Error("Missing detail for stock "+slot);
    const lookup=new Map();
    for (const j of indices) {
      if (!lookup.has(j)) {
        normal.set(a.getX(j)*2-1,a.getY(j)*2-1,a.getZ(j)*2-1).applyQuaternion(mesh.quaternion).normalize();
        v.fromBufferAttribute(p,j);
        // Keep the hot hairline out of the simplified steel as it recedes.
        if (slot===3) {
          v.x*=1.38;
          v.y+=Math.sign(v.y)*.036/40.25;
        }
        v.applyMatrix4(mesh.matrixWorld);
        const sky=l.getZ(j), bright=.66*l.getX(j)+.34*l.getY(j);
        const gold=slot>=7&&slot<=10, blade=slot<=2;
        const k=slot===3?1:blade?.706+.418*bright+.32*Math.max(0.,normal.y)
          : (gold?.319:.53)+.46*sky+.48*bright+.18*normal.y;
        const glint=gold ? 40*Math.max(.0,normal.y) : slot===11 && Math.abs(coords[3*j])<.89 ? 99 : 0;
        const rgb=colours[slot].map((q,c)=>Math.max(1,Math.min(255,Math.round(q*k+glint*(c===0?.55:1)))));
        const xyz=[v.x+35,v.y-120,v.z+485];
        lookup.set(j,records.length);
        records.push([...xyz,...rgb]);
      }
      const id=lookup.get(j), delta=id-last;
      const value=(delta<<1)^(delta>>31);
      if (value>32767) throw Error("Unexpected delta");
      if (value>=128) stream.push((value&127)|128,value>>7); else stream.push(value);
      last=id; count++;
    }
    console.log(slot,indices.length/3,lookup.size);
  }
  const points=Buffer.alloc(records.length*9);
  for (const [i,point] of records.entries()) for (let j=0;j<3;j++) {
    points.writeInt16LE(Math.round(point[j]*512),9*i+j*2);
    points[9*i+6+j]=point[j+3];
  }
  console.log("sword",count/3,"triangles",records.length,"vertices");
  return { points:points.toString("base64"), index:Buffer.from(stream).toString("base64"), count };
}

const proxy=await read("backdrop");
const drop=proxy.parts.filter(m=>m.name.startsWith("proxyarena")).map(retire);
const sword=await read("../fx/arena-jian");
const glyphs=traces((await read("arena")).parts);
const blade=smith(sword.parts[0]);
const json=JSON.stringify({ revision:rev["backdrop.glb.gz"], area:rev["arena.glb.gz"], hash:sword.hash, drop, glyphs, blade })+"\n";
writeFileSync(process.argv[2]??new URL("../src/lib/sect/causeway-duel.json",import.meta.url),json);
console.log(json.length,"bytes");
