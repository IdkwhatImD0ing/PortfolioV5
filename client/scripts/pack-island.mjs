/**
 * Rebuild the far Ice-Fire rock from the visible library mesh and atlas.
 * Run with Node 24+: node scripts/pack-island.mjs [candidate.ts]
 * All inputs are local scene packs. No GL context or Blender is required.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gunzipSync, gzipSync } from "node:zlib";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { disk, sky } from "./causeway-rays.mjs";
import { packGlacier } from "./glacier.mjs";
import { banksOf } from "./island-magma.mjs";
import { islandStrata, SITE_BYTES } from "../src/app/sect/experience/island-strata.ts";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const pack = new URL("../public/sect/full/", import.meta.url);
const { rev } = JSON.parse(readFileSync(new URL("manifest.json", pack)));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

async function readGeometry(raw) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(({ json }) => {
    for (const m of json.meshes) for (const p of m.primitives) delete p.material;
    return { name: "positions" };
  });
  const { scene } = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset+raw.byteLength), "");
  scene.updateMatrixWorld(true);
  return scene;
}

// The older, reduced glacier and its icicles are still present in
// the backdrop. Use their exact triangles for the second contact test.
async function retainedIce() {
  const scene = await readGeometry(gunzipSync(readFileSync(new URL("backdrop.glb.gz", pack))));
  const mesh = scene.getObjectByName("proxylibraryc0");
  const { position } = mesh.geometry.attributes, index = mesh.geometry.index;
  if (position.count!==12843 || index.count!==55056) throw Error("Resurvey the glacier");
  const points=[], p = new Vector3();
  for (let i=51594; i<53910; i++) {
    p.fromBufferAttribute(position,index.array[i]).applyMatrix4(mesh.matrixWorld);
    if (p.x<281 || p.x>381 || p.y<213 || p.y>303 || p.z<-1042 || p.z>-944) {
      throw Error("Stale glacier boundary");
    }
    points.push(p.x,p.y,p.z);
  }
  return points;
}

async function library() {
  const raw = gunzipSync(readFileSync(new URL("library.glb.gz", pack)));
  const end = 20 + raw.readUInt32LE(12);
  const glb = JSON.parse(raw.toString("utf8", 20, end));
  const view = glb.bufferViews[glb.images.find(x => x.name==="library_A0").bufferView];
  const start = end + 8 + (view.byteOffset ?? 0);
  const { data, info: { width, height } } = await sharp(raw.subarray(start, start+view.byteLength))
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const scene = await readGeometry(raw);
  return {
    body: scene.getObjectByName("librarybakedA0c0"),
    lava: scene.getObjectByName("librarybakedA0glowmolten"),
    sample(u,v) {
      const i = 3*(Math.floor(u*width) + Math.floor(v*height)*width);
      return [data[i],data[i+1],data[i+2]];
    },
  };
}

// Rejoin the UV islands, then collapse vertices at the material boundary in
// pairs. In the backdrop pack the rock and molten glass were reduced apart.
// The two source coordinate grids at the seam differ by less than 7 mm.
function surface(mesh, sample, source, bed, shells, banks) {
  const { position:p, uv } = mesh.geometry.attributes;
  const ix = mesh.geometry.index.array;
  const table = new Map(), pts = [], tris = [];
  const q = new Vector3();
  function point(i) {
    q.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    if (q.x<281 || q.x>381 || q.y<213 || q.y>303 || q.z<-1042 || q.z>-944) return;
    const key = q.toArray().join(",");
    if (!table.has(key)) {
      let at;
      if (source) at = source.find(v => v.p.distanceToSquared(q)<.007**2);
      const j = pts.length;
      table.set(key,j);
      pts.push({ p:at?.p ?? q.clone(), c:[0,0,0], samples:0, parent:j, hot:!!source, bank:banks?.[i] ?? 0 });
    }
    return table.get(key);
  }
  const root = i => i===pts[i].parent ? i : (pts[i].parent=root(pts[i].parent));
  for (let i=0;i<ix.length;i+=3) {
    const a=ix[i], b=ix[i+1], c=ix[i+2];
    const ia=point(a);
    if (ia===undefined) continue;
    const ids=[ia,point(b),point(c)];
    if (ids.includes(undefined)) throw Error("Triangle crosses island bounds");
    const u=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3, v=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3;
    for (let j=0;j<3;j++) {
      const k=ix[i+j], pt=pts[ids[j]];
      const rgb=sample(.72*uv.getX(k)+.28*u, .72*uv.getY(k)+.28*v);
      for (let d=0;d<3;d++) pt.c[d]+=rgb[d];
      pt.samples++;
      pts[root(ids[j])].parent=root(ia);
    }
    tris.push(ids);
  }
  const count=new Map();
  for (const [i] of tris) count.set(root(i),(count.get(root(i))??0)+1);
  const keep = [];
  for (const tri of tris) {
    // The cap and hanging icicles are still present in the backdrop.
    const n=count.get(root(tri[0]));
    const group=source ? "lava" : n===7592 ? "body" : n===1920 ? "cone" : n===4604 ? "glacier" : "icicle";
    for (const i of tri) shells[group].push(...pts[i].p.toArray());
    if (!source && (group==="glacier" || group==="icicle")) continue;
    keep.push(...tri);
  }
  for (const pt of pts) pt.c=pt.c.map(v=>v/pt.samples);
  if (keep.length !== 3*(source ? 1318 : 7592+1920)) throw Error("Resurvey the island");
  const unique = [...new Set(keep)];
  const map = new Map(unique.map((i,j)=>[i,j+bed.length]));
  for (const i of unique) bed.push(pts[i]);
  return keep.map(i=>map.get(i));
}

function verify(pts, indices) {
  const edges = new Map(), table = new Map();
  const key = pts.map(v=>{
    const k=v.p.toArray().join(",");
    if (!table.has(k)) table.set(k,table.size);
    return table.get(k);
  });
  for (let i=0;i<indices.length;i+=3) {
    for (let j=0;j<3;j++) {
      const a=key[indices[i+j]], b=key[indices[i+(j+1)%3]];
      if (a===b) throw Error("Collapsed edge");
      const id=Math.min(a,b)*key.length+Math.max(a,b);
      edges.set(id,(edges.get(id)??0)+1);
    }
  }
  const counts=[...edges.values()];
  console.log("Topological survey",indices.length/3,[...new Set(counts)].map(k=>[k,counts.filter(m=>m===k).length]));
  if (counts.some(n=>n!==2)) throw Error("Unpaired edge on island");
}

function reduce({body,lava,sample}, banks) {
  const pts=[];
  const shells={ body:[], cone:[], glacier:[], lava:[], icicle:[] };
  const solid=surface(body,sample,null,pts,shells);
  const hot=surface(lava,sample,pts.slice(),pts,shells,banks);
  const p=new Float32Array(pts.flatMap(v=>v.p.toArray()));
  const col=new Float32Array(pts.flatMap(v=>[...v.c.map(t=>t/255),+v.hot]));
  const source=new Uint32Array([...solid,...hot]);
  verify(pts,source);
  const [ix]=MeshoptSimplifier.simplifyWithAttributes(source,p,3,col,4,[.034,.025,.03,.4],null,
    2376*3,.042,[]);
  verify(pts,ix);
  const [remap,n]=MeshoptEncoder.reorderMesh(ix,true,true);
  const bytes=Buffer.alloc(n*8);
  const bodyPts=new Array(n);
  for (let j=0;j<remap.length;j++) {
    const i=remap[j];
    if (i>=n) continue;
    const {p,c,hot}=pts[j];
    const xyz=p.toArray().map((q,k)=>Math.round((q-[281,213,-1042][k])*10));
    if (xyz.some(q=>q<0 || q>1023)) throw Error("Position out of range");
    bytes.writeUInt32LE(xyz[0]|(xyz[1]<<10)|(xyz[2]<<20)|(+hot<<30),8*i);
    for (let d=0;d<3;d++) bytes[8*i+4+d]=Math.round(c[d]);
    // The unused last byte carries the same bank as the near corner.
    bytes[8*i+7]=pts[j].bank;
    bodyPts[i]={p:new Vector3(...xyz)};
  }
  verify(bodyPts,ix);
  const pos=MeshoptEncoder.encodeVertexBufferLevel(bytes,n,8,3,1);
  const faces=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ix.buffer,ix.byteOffset,ix.byteLength),ix.length,4);
  console.log("Fitted island",ix.length/3,"triangles,",n,"vertices,",pos.length+faces.length,"bytes");
  shells.proxy=Array.from(ix).flatMap(i=>bodyPts[i].p.toArray().map((q,k)=>[281,213,-1042][k]+q*.1));
  return { shells, distant:{ vertices:n, count:ix.length,
    points:Buffer.from(pos).toString("base64"), faces:Buffer.from(faces).toString("base64") } };
}

// Each row is one cluster, in three.js axes. Bearing in degrees, elevation
// of the root, half width, exposed drop, advance, retreat per metre down.
// Steep drops split direction where a second joint runs into the first.
const banks = [
  // Dark, broken columns under the steam vent. The older close ledges in
  // caldera.ts sit in the recesses between these larger joint families.
  [
    [121,279,6,10,4,.19],[149,278,4,9,3.3,.24],[182,280,5,10,4.6,.23],
    [200,278,6,16,5.2,.31],[221,280,7,12,5.8,.24],[241,278,4,9,4,.12],
    [259,279,7,16,5.4,.27],[291,277,7,11,4,.29],[123,271,3,8,2,.35],
    [151,267,2.8,8,3,.21],[186,267,3.7,9,3.8,.14],[202,269,3,11,3.4,.25],
    [216,265,5.3,18,7.9,.11],[260,267,4.6,16,3.7,.17],[286,263,5.5,11,4,.05],
    [142,259,3.3,10,3.2,.27],[194,258,5,16,6.2,.23],[210,252,6.3,9,5,.37],
    [225,255,3.5,13,5,.26],[265,252,5,12,4.2,.07],[281,249,6.5,9,4,.32],
    [124,244,5,10,4.6,.23],[163,244,4,9,3,.15],[193,246,4.5,14,5.9,.23],
    [228,242,6.3,14,5,.39],[262,238,6,10,5,.37],[136,233,3.6,9,3.7,.14],
    [196,232,3.4,12,3,.21],[238,228,3.8,7,2.1,.27],[150,225,2,7.4,2.6,.19],
    [262,224,2.3,6,1.6,.25],
  ],
  // Hanging flutes below the glacier. Leave the meltwater channel open.
  [
    [-54,278,7,10,4,.13],[-29,276,6,17,5,.24],[31,277,6,17,6,.27],
    [52,276,7,14,5.6,.14],[75,279,7,11,4.3,.12],[97,277,7,16,5,.27],
    [104,269,4,12,4,.3],[-51,266,6,17,4.6,.28],[-25,262,5,15,4,.29],
    [23,266,5,14,5.9,.18],[47,264,6,17,4.3,.4],[72,270,5,17,3.7,.28],
    [83,263,5.7,18,5.8,.22],[6,254,4,14,4.1,.24],[34,253,5.2,15,5,.19],
    [67,249,6,12,5,.36],[101,251,5,11,3,.4],[-24,249,4,10,4,.16],
    [-58,245,5,14,5,.26],[17,241,5,12,4.2,.29],[40,238,4,10,4.7,.26],
    [82,237,4.5,13,4.3,.16],[-25,234,4,10,4,.32],[14,230,3.4,9,4,.16],
    [60,226,2.7,8,3.1,.22],[12,224,2,6,1.7,.2],
  ],
  // Jagged snow skyline, narrow tongues at the icefall and broad centre.
  [
    [-48,284,7,7,2.9,.27],[-32,284,6,8,4.8,.18],[-21,284,4,7,3,.28],
    [-10,285,3.6,4,1.6,.2],[12,284,3.7,6,1.5,.17],[27,284,5,8,3.6,.18],
    [39,284,5.4,7,3.3,.18],[53,285,6.7,12,4.6,.09],[65,284,6,9,3.8,.19],
    [77,283,7,8,3,.24],[92,284,7,10,4,.2],[100,284,4.3,8,3.5,.15],
  ],
  // Old lava channels continue through the side of the caldera.
  [
    [179,286,2,5,1.8,-.15],[208,285,3.8,5,3,-.15],[256,285,4.8,4,2.6,-.1],
    [280,286,2.9,5,3,-.2],[75,286,3,5,2.4,-.1],[97,287,2,6,2,-.12],
    [192,292,2.3,7,1.9,-.22],[238,291,3,6,1.6,-.22],[287,293,3,6,2.1,-.2],
    [95,295,1.7,5,1.7,-.13],[182,297,1.3,5,1.4,-.2],[234,298,2,6,1.8,-.22],
  ],
];

function tree(points) {
  const g=new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(Float32Array.from(points),3));
  return new MeshBVH(g);
}

function sockets(shells) {
  const body = tree(shells.body);
  const hulls = [body,body,tree(shells.glacier),tree(shells.cone)];
  const proxy = tree(shells.proxy), molten = tree(shells.lava);
  const bytes = [], ray=new Ray();
  let seed=87266;
  const dice = () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  for (const [kind,rows] of banks.entries()) for (const [azimuth,level,span,height,advance,retreat] of rows) {
    const ice=kind===1 || kind===2, cone=kind===3;
    const siblings=cone ? 3 : span>5.5?6:4;
    const root=kind===2 ? 2.4+1.1*dice() : Math.min(3.1,height*.23);
    for (let j=0;j<siblings;j++) {
      const u=2*(j+.5+(dice()-.5)*.25)/siblings-1;
      const y=level+(dice()-.5)*Math.min(2.7,root);
      const t=(282-y)/64;
      const cx=cone?313.09:330.08-3.48*t, cz=cone?-992.68:-992.67+.87*t;
      const radius=cone?Math.max(4,10.8-(y-281)*.41):Math.max(4,34-31*t);
      const a=azimuth*Math.PI/180+u*span/radius;
      const dx=Math.cos(a), dz=Math.sin(a);
      ray.origin.set(cx+dx*53,y,cz+dz*53);
      ray.direction.set(-dx,0,-dz);
      const hit=hulls[kind].raycastFirst(ray,DoubleSide,.01,53);
      const skip=dice();
      if (!hit) continue;
      const {x,z}=hit.point;
      const gap=molten.closestPointToPoint(hit.point).distance;
      if (gap<(cone ? 1.12 : 1.92)) continue;
      const support = proxy.raycastFirst(ray,DoubleSide,.01,53);
      const rear=kind!==2 && support ? support.distance-hit.distance : 0;
      if (Math.abs(rear)>3.5) continue;
      const w=Math.min(gap*.45,span/siblings*(.61+dice()*.89));
      const fall=Math.min((y-214)*.83,height*(.45+dice()*.66)*(1-.17*Math.abs(u)));
      const edge=ice ? (azimuth>=24&&azimuth<=57 || azimuth<-26) : azimuth>180&&azimuth<244;
      const outer=advance*(.46+.57*dice())*(1-.27*Math.abs(u))*(edge?1:.61);
      if (skip<(kind===2 ? .14 : edge ? .13 : .29)) continue;
      const back=Math.max(.65,Math.max(0,rear)+.7,w*.92,outer*.46);
      const tilt=retreat+(dice()-.5)*.34;
      const up=root*(.51+.96*dice())*(1-.23*Math.abs(u));
      const dir=a+(dice()-.5)*(ice ? .81:.61);
      const quant=(v,top=255)=> {
        const n=Math.round(v);
        if(n<0||n>top)throw Error("Out of range "+v);
        return n;
      };
      const xyz=quant((x-267)*8,1023)|(quant((z+1055)*8,1023)<<10)|(quant((y-206)*5,511)<<20)|(kind<<29);
      const record=[xyz&255,(xyz>>8)&255,(xyz>>16)&255,xyz>>>24,Math.round(dir*128/Math.PI)&255,
        quant(w*24),quant(fall*6),quant(outer*12),quant((tilt+.4)*150),quant(up*16),quant(back*16)];
      if (record.length!==SITE_BYTES) throw Error("Site layout");
      bytes.push(...record);
    }
  }
  console.log("Island fissures",bytes.length/SITE_BYTES);
  return Buffer.from(bytes);
}

function makeStrata(sites, low=false) {
  const steps=islandStrata(sites.toString("binary"),low);
  let step;
  do step=steps.next(); while (!step.done);
  return step.value;
}

// Keep only sockets that join the pack at either tier, including when
// the stand-in takes over, and that leave the original water and lava open.
function attach(sites, shells, ice) {
  const cold=[...shells.body,...shells.cone,...shells.glacier];
  const full=tree(cold), far=tree([...shells.proxy,...ice]), hot=tree(shells.lava);
  const keep=Buffer.alloc(sites.length/SITE_BYTES,1);
  const channel=new Box3(new Vector3(356,212,-1000),new Vector3(377,282,-979));
  const m=new Matrix4();
  for (const low of [false,true]) {
    const { position, index } = makeStrata(sites,low);
    const stride=low?16:36, n=(stride-2)*6;
    for (let i=0;i<keep.length;i++) {
      const g=new BufferGeometry();
      g.setAttribute("position",new BufferAttribute(position.subarray(i*stride*3,(i+1)*stride*3),3));
      g.setIndex(new BufferAttribute(index.slice(i*n,(i+1)*n).map(x=>x-i*stride),1));
      g.computeBoundingBox();
      if (g.boundingBox.intersectsBox(channel) ||
          !full.intersectsGeometry(g,m) || !far.intersectsGeometry(g,m) || hot.intersectsGeometry(g,m)) keep[i]=0;
    }
  }
  const result=sites.filter((_,i)=>keep[Math.floor(i/SITE_BYTES)]);
  console.log("Rooted in both tiers",result.length/SITE_BYTES);
  return result;
}

// Four bits of ambient accessibility, two of sunlight, two of proximity to
// the molten triangles. The same ground truth illuminates every silhouette.
function bake({ position, index }, shells) {
  const parts=[...shells.body,...shells.cone,...shells.glacier,...shells.icicle,...shells.lava];
  for (const v of index) parts.push(position[v*3],position[v*3+1],position[v*3+2]);
  const whole=tree(parts), flow=tree(shells.lava);
  const geom=new BufferGeometry();
  geom.setAttribute("position",new BufferAttribute(position,3));
  geom.setIndex(new BufferAttribute(index,1));
  geom.computeVertexNormals();
  const bits=Buffer.alloc(position.length/3);
  const ray=new Ray(), normal=new Vector3(), t=new Vector3(), b=new Vector3();
  for (let i=0;i<bits.length;i++) {
    normal.fromBufferAttribute(geom.attributes.normal,i);
    t.set(0,1,0);
    if (Math.abs(normal.y)>.95) t.set(1,0,0);
    t.cross(normal).normalize();
    b.crossVectors(normal,t);
    ray.origin.fromArray(position,3*i).addScaledVector(normal,.036);
    let open=0, sun=0;
    for (const d of sky) {
      const v=ray.direction.copy(normal).multiplyScalar(d.x).addScaledVector(t,d.y).addScaledVector(b,d.z);
      const hit=whole.raycastFirst(ray,DoubleSide,.012,27);
      open+=(.81+.19*v.y)*(hit ? 1-Math.exp(-hit.distance*.27) : 1);
    }
    for (const d of disk) {
      ray.direction.copy(d);
      if (!whole.raycastFirst(ray,DoubleSide,.012,165)) sun++;
    }
    const dist=flow.closestPointToPoint(ray.origin,{},0,8)?.distance ?? 8;
    bits[i]=(Math.round(15*open/sky.length)<<4) | (Math.round(3*sun/disk.length)<<2)
      | Math.round(3*Math.max(0,1.2/(1+.47*dist)-.2));
  }
  return bits;
}

const scene=await library();
const channels=banksOf(scene.lava);
const {distant,shells}=reduce(scene,channels);
const socketsRaw=attach(sockets(shells),shells,await retainedIce());
const relief=makeStrata(socketsRaw);
console.log("Relief",relief.position.length/3,"vertices,",relief.index.length/3,"triangles");
const light=bake(relief,shells);
const data={ backdrop:rev["backdrop.glb.gz"], library:rev["library.glb.gz"], distant, glacier:packGlacier(shells,tree),
  sockets:socketsRaw.toString("base64"), light:light.toString("base64"), banks:channels.toString("base64") };
const out="// Generated by scripts/pack-island.mjs.\nexport const island = "+JSON.stringify(data)+";\n";
writeFileSync(process.argv[2] ?? new URL("../src/app/sect/experience/island-data.ts",import.meta.url),out);
console.log(gzipSync(out,{level:9}).length,"gzip bytes");
