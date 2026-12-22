/**
 * Transfer upper cliff shape and light to the corresponding backdrop rocks.
 * Run with Node 22.18+ after the public scene pack is complete. The only
 * outputs are low resolution samples and face ranges in causeway-fells.json.
 * The optional path writes a candidate without touching the live data.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const pack = new URL("../public/sect/full/",import.meta.url);
const { rev } = JSON.parse(readFileSync(new URL("manifest.json",pack)));
await MeshoptSimplifier.ready;

// Each seed is one triangle on an isolated piece of the original proxy.
// Flood only along shared vertices, leaving the adjacent architectural
// surfaces entirely intact. Bounds below are metres in the Three scene.
const cliffs = {
  abode: {
    seeds: { proxyabodec0:[21815,21917,21993], proxyabodec2:[15667,15833,15855,15914,16130,16230,16382,16432], proxyabodec3:[24003,24095] },
    regions: [
      [154,238,209,344,-1391,-1306,1750],
      [298,370,178,406,-1578,-1473,890],
      [237,325,159,337,-1160,-1088,880],
    ],
  },
  summit: {
    seeds: { proxysummitc0:[4243], proxysummitc1:[19500,19626,19764,19836] },
    regions: [
      [169,236,260,418,-1694,-1616,1300],
      // The two profiles under the western islet and four tall, narrow
      // fissures behind the scroll. Do not simplify these as one body.
      [-124.1,-91.1,245.8,304.2,-1399,-1367.8,770],
      [-91.8,-75.8,210.9,290.4,-1302.8,-1286.6,540],
      [-77.8,-36.6,216.1,317.6,-1320.4,-1265.3,1090],
    ],
  },
};

async function scene(id) {
  const data = gunzipSync(readFileSync(new URL(id+".glb.gz",pack)));
  const end = 20 + data.readUInt32LE(12);
  const doc = JSON.parse(data.toString("utf8",20,end));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // The maps are sampled on CPU. No browser, bitmap or image loader.
  loader.register(({ json })=>{
    for (const mesh of json.meshes) for (const part of mesh.primitives) delete part.material;
    return { name:"positions" };
  });
  const { scene: root } = await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),"");
  root.updateMatrixWorld(true);
  const surfaces = [];
  root.traverse(mesh=>{ if (mesh.isMesh) surfaces.push(mesh); });
  async function atlas(n) {
    const image = doc.images.find(q=>q.name===id+"_A"+n);
    const view = doc.bufferViews[image.bufferView];
    const start = end+8+(view.byteOffset??0);
    const { data:pixels, info:{ width, height } } =
      await sharp(data.subarray(start,start+view.byteLength)).removeAlpha().raw().toBuffer({ resolveWithObject:true });
    return (u,v)=> {
      const x = Math.min(width-1,Math.max(0,Math.floor(width*u)));
      const y = Math.min(height-1,Math.max(0,Math.floor(height*v)));
      const k = 3*(x+y*width);
      return [pixels[k],pixels[k+1],pixels[k+2]];
    };
  }
  return { surfaces, atlas };
}

function removal(mesh, seeds) {
  const geo = mesh.geometry, ix = geo.index.array;
  const link = Int32Array.from({ length:geo.attributes.position.count },(_,i)=>i);
  function root(i) {
    while (link[i]!==i) {
      link[i]=link[link[i]];
      i=link[i];
    }
    return i;
  }
  for (let i=0;i<ix.length;i+=3) {
    const v = root(ix[i]);
    link[root(ix[i+1])]=v;
    link[root(ix[i+2])]=v;
  }
  const marked = seeds.map(i=>root(ix[3*i]));
  const ranges = [];
  for (let i=0;i<ix.length;i+=3) {
    if (!marked.includes(root(ix[i]))) continue;
    if (ranges.at(-1)!==i) ranges.push(i,i+3);
    else ranges[ranges.length-1]=i+3;
  }
  if (ranges.length<2) throw Error("Missing proxy rock "+mesh.name);
  // The original smooth daylight foundation still shows through the
  // bridge-foot joint. Restrict cooling to that connected mass below
  // the lawn and leave the deck's faces and trees alone.
  const high = mesh.name.startsWith("proxysummit");
  const foot = mesh.name==="proxyabodec3" ? 4597 : mesh.name==="proxyabodec2" || high ? 0 : -1;
  const shade = [];
  if (foot>=0) {
    const v = new Vector3(), group = root(ix[3*foot]);
    for (let i=0;i<link.length;i++) {
      if (root(i)!==group) continue;
      v.fromBufferAttribute(geo.attributes.position,i).applyMatrix4(mesh.matrixWorld);
      if (high) {
        if (v.y<212||v.y>317.2||v.x<-66||v.x>66||v.z<-1585||v.z>-1390) continue;
      } else if (v.y<178||v.y>249.8||v.x<107||v.x>265||v.z<-1408||v.z>-1242) continue;
      if (shade.at(-1)!==i) shade.push(i,i+1);
      else shade[shade.length-1]=i+1;
    }
  }
  return { mesh:mesh.name, length:ix.length, ranges, shade };
}

function collect(parts,region) {
  const [l,r,b,t,f,h] = region;
  const v = new Vector3();
  const positions = [], shades = [], indices = [], table = new Map();
  for (const { mesh, sample } of parts) {
    const { attributes:{ position, uv }, index:{ array:ids } } = mesh.geometry;
    const vertices = [];
    for (let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      vertices.push(v.x,v.y,v.z);
    }
    for (let i=0;i<ids.length;i+=3) {
      const a = ids[i], c = ids[i+1], d = ids[i+2];
      const mid = k=>(vertices[3*a+k]+vertices[3*c+k]+vertices[3*d+k])/3;
      if (mid(0)<l||mid(0)>r||mid(1)<b||mid(1)>t||mid(2)<f||mid(2)>h) continue;
      const u = (uv.getX(a)+uv.getX(c)+uv.getX(d))/3, w = (uv.getY(a)+uv.getY(c)+uv.getY(d))/3;
      for (const j of [a,c,d]) {
        const pt = vertices.slice(3*j,3*j+3);
        // Weld the cuts between UV charts before reducing the rock. Take
        // each reading slightly inside the chart to avoid edge dilation.
        const key = pt.map(x=>Math.round(x*17)).join(",");
        if (!table.has(key)) {
          table.set(key,positions.length/3);
          positions.push(...pt);
          shades.push([0,0,0,0]);
        }
        const id = table.get(key);
        const value = sample(.78*uv.getX(j)+.22*u,.78*uv.getY(j)+.22*w);
        for (let k=0;k<3;k++) shades[id][k]+=value[k];
        shades[id][3]++;
        indices.push(id);
      }
    }
  }
  const rgb = shades.flatMap(([r,g,b,n])=>[r/n,g/n,b/n]);
  return { p:new Float32Array(positions), c:new Float32Array(rgb), ix:new Uint32Array(indices) };
}

function reduce({ p,c,ix }, target) {
  const factor = .032/255;
  const [coarse] = MeshoptSimplifier.simplifyWithAttributes(ix,p,3,c,3,[factor,factor,factor],null,target*3,.21,["Permissive","Prune"]);
  const [result] = coarse.length < target*3.63 ? [coarse] :
    MeshoptSimplifier.simplifySloppy(ix,p,3,null,target*3,.25);
  const points = [], indices = [], remap = new Map();
  for (const i of result) {
    if (!remap.has(i)) {
      remap.set(i,points.length);
      points.push([p[3*i],p[3*i+1],p[3*i+2],c[3*i],c[3*i+1],c[3*i+2]]);
    }
    indices.push(remap.get(i));
  }
  if (points.length<4 || indices.length<target) throw Error("Check the cliff cut");
  console.log(ix.length/3,"triangles to",indices.length/3,"with",points.length,"samples");
  return { points, indices };
}

function encode(parts) {
  const points=[],stream=[];
  let prev=0;
  for (const part of parts) {
    for (const k of part.indices) {
      const id = k+points.length;
      const delta = id-prev;
      prev=id;
      const q = (delta<<1) ^ (delta>>31);
      if (q>32767) throw Error("Unexpected index delta");
      if (q>=128) stream.push((q&127)|128,q>>7);
      else stream.push(q);
    }
    points.push(...part.points);
  }
  const xyz = Buffer.alloc(points.length*9);
  for (const [i,v] of points.entries()) {
    for (let k=0;k<3;k++) {
      xyz.writeInt16LE(Math.round(v[k]*16),9*i+k*2);
      xyz[9*i+6+k]=Math.round(v[k+3]);
    }
  }
  return {
    points:xyz.toString("base64"), indices:Buffer.from(stream).toString("base64"),
    count:parts.reduce((n,p)=>n+p.indices.length,0),
  };
}

const proxy = await scene("backdrop");
const result = {};
for (const [id,{ seeds, regions }] of Object.entries(cliffs)) {
  const drop = Object.entries(seeds).map(([name,list])=>removal(proxy.surfaces.find(m=>m.name===name),list));
  const detailed = await scene(id);
  const parts = [], samples = new Map();
  for (const mesh of detailed.surfaces) {
    const n = mesh.name.match(/bakedA(\d+)detailrockc/)?.[1];
    if (!n) continue;
    if (!samples.has(n)) samples.set(n,await detailed.atlas(n));
    parts.push({ mesh, sample:samples.get(n) });
  }
  const packet = encode(regions.map(r=>reduce(collect(parts,r),r.at(-1))));
  result[id]={ revision:rev[id+".glb.gz"], drop, ...packet };
}
const data = JSON.stringify({ revision:rev["backdrop.glb.gz"], cliffs:result })+"\n";
writeFileSync(process.argv[2] ?? new URL("../src/lib/sect/causeway-fells.json",import.meta.url),data);
console.log(data.length,"bytes");
