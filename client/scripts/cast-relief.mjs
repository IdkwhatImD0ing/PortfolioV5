/**
 * Supplemental per-corner light and cut normals for tightly folded
 * meshopt pieces, in their exported index order. Bake offline with Node.
 * The WebGL shader reads two records with gl_VertexID, before the rasterizer
 * interpolates them. This works across the disconnected atlas UV seams.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const root = new URL("../public/sect/full/",import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({json}) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) delete p.material;
  return {name:"carving"};
});
async function source(path,name,size,faces) {
  const bytes = gunzipSync(readFileSync(path));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  scene.updateMatrixWorld(true);
  const mesh = scene.getObjectByName(name);
  const p = mesh.geometry.attributes.position, index = mesh.geometry.index;
  if (p.count !== size || index.count !== 3*faces) throw Error("The packed geometry changed");
  const world = [];
  for (let i=0; i<p.count; i++) world.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld));
  return {world,index};
}


export async function traceRelief({samples, model, name, floor, size, faces, file, fire}) {
  if (!Number.isSafeInteger(samples) || samples < 16) throw Error("Set the ray count");
  const {world,index} = await source(new URL(model,root),name,size,faces);
  const sum = new Map();
  const refs = [];
  // Area-weighted smooth vertices alone lose the creases of the brow to
  // the big triangles on the forehead. Weight by each corner's real angle.
  // Glue matching positions across atlas seams before measuring occlusion.
  for (const p of world) {
    const id = p.toArray().map(x=>Math.round(x*2000)).join(",");
    if (!sum.has(id)) sum.set(id,{p,n:new Vector3(),id:sum.size});
    refs.push(sum.get(id));
  }
  // The scan is double sided. Several hundred little patches oppose the
  // neighbouring faces even after merging atlas seams. Orient each connected
  // component by its shared edges before using it for the ray origins.
  const neighbours = Array.from({length:index.count/3},()=>[]);
  const edges = new Map();
  for (let i=0; i<index.count; i+=3) {
    for (let j=0; j<3; j++) {
      const a=refs[index.getX(i+j)].id, b=refs[index.getX(i+(j+1)%3)].id;
      if (a===b) continue;
      const key=Math.min(a,b)*sum.size+Math.max(a,b);
      const previous=edges.get(key);
      if (!previous) edges.set(key,[i/3,a]);
      else {
        const [f,p]=previous, same=p===a;
        neighbours[i/3].push([f,same]);
        neighbours[f].push([i/3,same]);
      }
    }
  }
  const signs=new Int8Array(neighbours.length);
  let fixed=0;
  for (let first=0; first<neighbours.length; first++) {
    if (signs[first]) continue;
    const queue=[first];
    let vote=0;
    signs[first]=1;
    for (const i of queue) {
      vote+=signs[i];
      for (const [j,same] of neighbours[i]) {
        const value=signs[i]*(same?-1:1);
        if (signs[j] && signs[j]!==value && !fire) throw Error("Non-orientable scan");
        if (!signs[j]) {
          signs[j]=value;
          queue.push(j);
        }
      }
    }
    if (fire) {
      // Small closed ornaments in this double-sided export include
      // inward-wound studs. Use a local origin so a millimetre opening
      // in one piece cannot overwhelm its oriented volume.
      const centre=new Vector3();
      for (const i of queue) {
        for(let j=0;j<3;j++) centre.add(refs[index.getX(i*3+j)].p);
      }
      centre.multiplyScalar(1/(queue.length*3));
      let volume = 0;
      for (const i of queue) {
        const a=world[index.getX(i*3)].clone().sub(centre);
        const b=world[index.getX(i*3+1)].clone().sub(centre);
        const c=world[index.getX(i*3+2)].clone().sub(centre);
        volume+=signs[i]*a.dot(b.cross(c));
      }
      if (queue.length>10 && Math.abs(volume)>1.e-6) vote=volume;
    }
    for (const i of queue) {
      if (vote<0) signs[i]*=-1;
      if (signs[i]<0) fixed++;
    }
  }
  console.log("Reoriented",fixed,"of",signs.length,"triangles");
  for (let i=0; i<index.count; i+=3) {
    for (let k=0; k<3; k++) {
      const {p,n} = refs[index.getX(i+k)];
      const u = world[index.getX(i+(k+1)%3)].clone().sub(p).normalize();
      const v = world[index.getX(i+(k+2)%3)].clone().sub(p).normalize();
      const weight = Math.acos(Math.min(1,Math.max(-1,u.dot(v))));
      n.addScaledVector(u.cross(v).normalize(),weight*signs[i/3]);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(new Float32Array(world.flatMap(v=>v.toArray())),3));
  g.setIndex(index);
  const tree = new MeshBVH(g,{maxLeafTris:5,indirect:true});
  const hemi = Array.from({length:samples},(_,i) => {
    const t=(i+.5)/samples, r=Math.sqrt(t);
    return [r*Math.cos(i*2.39996323), r*Math.sin(i*2.39996323), Math.sqrt(1-t)];
  });
  const ray = new Ray();
  const u = new Vector3(), v = new Vector3(), y = new Vector3(0,1,0), z = new Vector3(0,0,1);
  const east = new Vector3(-.943968734,.121869836,.306709589).normalize();
  const high = new Vector3(-.847397544,.453988684,.275339202).normalize();
  function disk(dir,radius) {
    const u=new Vector3().crossVectors(dir,y).normalize(), v=new Vector3().crossVectors(dir,u);
    return hemi.filter((_,j)=>j%6===0).map(([a,b])=>dir.clone().addScaledVector(u,a*radius).addScaledVector(v,b*radius).normalize());
  }
  const lamps=[disk(east,fire ? .010472:.021),disk(high,fire ? .05236:.105)];
  function visible(rays,n) {
    let clear=0;
    for (const d of rays) {
      if (d.dot(n)<-.2) continue;
      ray.direction.copy(d);
      if (!tree.raycastFirst(ray,DoubleSide,.003,4.6)) clear++;
    }
    return clear/rays.length;
  }
  let count = 0;
  for (const q of sum.values()) {
    const {n,p} = q;
    n.normalize();
    if (n.lengthSq()<.5) n.copy(y);
    u.crossVectors(Math.abs(n.y)<.91?y:z,n).normalize();
    v.crossVectors(n,u);
    let sky=0, clean=0, upper=0;
    ray.origin.copy(p).addScaledVector(n,.003);
    for (const [a,b,c] of hemi) {
      ray.direction.copy(u).multiplyScalar(a).addScaledVector(v,b).addScaledVector(n,c);
      const hit = tree.raycastFirst(ray,DoubleSide,.002,2.2);
      const d = hit?.distance ?? 12;
      // Rain reaches exposed convexities first. Near-field soot and algae
      // favour the cuts a few centimetres deep, diffuse the entire form.
      clean += 1/(1+.0016/(d*d));
      const escape = 1-.81*Math.exp(-2.9*d)-.19*Math.exp(-.9*d);
      sky += escape * (ray.direction.y<0 ? .49+.51*Math.min(1,Math.max(0,(ray.origin.y-floor)/(-1.1*ray.direction.y))) : 1);
      if (ray.direction.y>0) upper+=escape;
    }
    q.sky = sky/samples;
    q.clean = clean/samples;
    q.above = upper/samples;
    q.sun = visible(lamps[0],n);
    q.key = visible(lamps[1],n);
    // The fire above the bath lights the handles and inside edge. Sample
    // the solid angle of its actual crown, occulted by the bronze itself.
    if (fire) {
      const light=new Vector3();
      let radiance=0;
      for(let j=0;j<samples;j+=3) {
        const t=(j+.5)/samples;
        const r=2.51*Math.sqrt(t);
        const a=2.39996323*j;
        light.set(fire[0]+r*Math.cos(a),fire[1]+.14+(1.86-.85*t)*((j*.75487766)%1),fire[2]+r*Math.sin(a));
        ray.direction.subVectors(light,ray.origin);
        const distance=ray.direction.length();
        ray.direction.normalize();
        const gain=ray.direction.dot(n);
        if(gain>0 && !tree.raycastFirst(ray,DoubleSide,.002,distance)) radiance+=gain*3.6/(1+.5*distance*distance);
      }
      q.flux= Math.sqrt(Math.min(1,radiance/Math.ceil(samples/3)));
    }
    count++;
    if (count%5000===0) console.log(count,"of",sum.size,"positions");
  }

  const w=256, h=Math.ceil(refs.length/w);
  const packed = Buffer.alloc(w*h*8,255);
  const byte = x=>Math.max(0,Math.min(255,Math.round(x*255)));
  refs.forEach(({n,sky,clean,above,sun,key,flux},i)=>{
    const k = Math.abs(n.x)+Math.abs(n.y)+Math.abs(n.z);
    let x = n.x/k, y = n.y/k;
    if (n.z<0) [x,y] = [(1-Math.abs(y))*(x<0?-1:1),(1-Math.abs(x))*(y<0?-1:1)];
    packed[4*i] = byte(.5+x*.5);
    packed[4*i+1] = byte(.5+y*.5);
    packed[4*i+2] = byte(sky);
    packed[4*i+3] = 1+Math.round(254*clean);
    const offset=4*(i+w*h);
    packed[offset]=byte(sun);
    packed[offset+1]=byte(key);
    packed[offset+2]=byte(above);
    if(fire)packed[offset+3]=1+Math.round(254*flux);
  });
  const data=await sharp(packed,{raw:{width:w,height:h*2,channels:4}}).webp({lossless:true,effort:6}).toBuffer();
  writeFileSync(file,data);
  console.log(name,sum.size,samples,w,h*2,data.length,createHash("sha256").update(data).digest("hex").slice(0,12));
}
