/**
 * Bake visibility for the gate's seated guardian tiles, in vertex order.
 * Run with Node 24+ after changing their geometry. CPU only, no Blender
 * dependency. The samples are not colours or irradiance. R is ambient
 * openness, G and B the visibility of the actual two solar discs.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, MeshBasicMaterial, Ray, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshBVH } from "three-mesh-bvh";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const base = new URL("../public/sect/full/", import.meta.url);
const output = process.argv[2] ?? new URL("../public/sect/fx/ridge-light.webp", import.meta.url);
const { light } = JSON.parse(readFileSync(new URL("live/gate/index.json", base)));
const hook = registerHooks({
  resolve(spec,ctx,next) {
    return next(/^\.\/(?:footgate|ridge)-\w+$/.test(spec) ? spec+".ts":spec,ctx);
  },
});
const { ridgeMoulds } = await import("../src/app/sect/experience/ridge-moulds.ts");
const { separateRidgeFigures } = await import("../src/app/sect/experience/ridge-sites.ts");
hook.deregister();
const { figures, crests, texels } = ridgeMoulds(false);
const width = 256, height = Math.ceil(texels/width);
const map = Buffer.alloc(width*height*3);

// Parse only the geometry needed for visibility. The unmodified exports
// include the old, coarser figures. Remove those before measuring the sky.
const raw = gunzipSync(readFileSync(new URL("gate.glb.gz",base)));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({ json })=>{
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    p.extras = { material:json.materials[p.material].name };
    p.attributes = { POSITION:p.attributes.POSITION };
    delete p.material;
  }
  return { name:"roof-occluders" };
});
const { scene } = await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),"");
scene.traverse(m=>{
  if (m.isMesh) m.material = new MeshBasicMaterial({ name:m.geometry.userData.material });
});
scene.updateMatrixWorld(true);
if (!separateRidgeFigures(scene,[])) throw new Error("The gate roof islands changed");

function triangles(g,m,roof) {
  const p = g.attributes.position, points = new Float32Array(p.count*3), v = new Vector3();
  for (let i=0; i<p.count; i++) v.fromBufferAttribute(p,i).applyMatrix4(m).toArray(points,i*3);
  const ix = g.index.array, filtered = [];
  for (let i=0; i<ix.length; i+=3) {
    const j = ix[i]*3;
    if (roof && (points[j+1]<50 || points[j+2]<6 || points[j+2]>18 || Math.abs(points[j])>19)) continue;
    filtered.push(ix[i],ix[i+1],ix[i+2]);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position",new BufferAttribute(points,3));
  geo.setIndex(filtered);
  return geo;
}
const building = ["hotspotgate_1","hotspotgate_2","hotspotgate_3","hotspotgate_4","bakedcraftgate"]
  .map(name=>{
    const m = scene.getObjectByName(name);
    return triangles(m.geometry,m.matrixWorld,true);
  });
const dressed = [...figures,...crests].flatMap(({g,matrices})=>matrices.map(m=>triangles(g,m,false)));
const roofs = [new MeshBVH(mergeGeometries(building))];
const complete = [new MeshBVH(mergeGeometries([...building,...dressed]))];
const ray = new Ray();
function clear(list,p,d,distance) {
  ray.origin.copy(p);
  ray.direction.copy(d);
  for (const object of list) if (object.raycastFirst(ray,DoubleSide,.001,distance)) return 0;
  return 1;
}

const tau = 2*Math.PI, turn = tau*.38196601125;
function sphere(count,upper = false) {
  return Array.from({ length:count },(_,i)=>{
    const y = 1-(upper ? 1:2)*(i+.5)/count, r = Math.sqrt(1-y*y), a = i*turn;
    return new Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
  });
}
const dome = sphere(256,true), around = sphere(128);
function disc({ dir,angleDeg },count) {
  const axis = new Vector3(...dir).normalize();
  const x = new Vector3(-axis.z,0,axis.x).normalize(), y = x.clone().cross(axis);
  return Array.from({ length:count },(_,i)=>{
    const r = Math.sqrt((i+.5)/count)*Math.tan(angleDeg*tau/720);
    return axis.clone().addScaledVector(x,Math.cos(i*turn)*r).addScaledVector(y,Math.sin(i*turn)*r).normalize();
  });
}
const lamps = [disc(light.sun,7),disc(light.key,8)];
function write(offset,values) {
  // Fewer than 64 distinct tones per channel. Store unpremultiplied
  // linear values in a lossless WebP with no display transform.
  values.forEach((v,k)=>{ map[offset*3+k] = Math.round(255*Math.round(48*v)/48); });
}

// The second roof supplies a middle pitch for the short-range shadows
// of neighbours in a row. Keep this row in world metres, rotate its
// two incident lobes into the other three orientations around Y.
const stand = 4;
const casts = figures.map(({g,matrices})=>new MeshBVH(triangles(g,matrices[stand],false)));
const directions = figures[0].matrices.slice(0,4).map(m=>{
  const t = new Matrix4().multiplyMatrices(figures[0].matrices[stand],m.clone().invert());
  return lamps.map(l=>l.map(d=>d.clone().transformDirection(t)));
});
for (const { g,matrices,first,exposure } of figures) {
  const { position, normal } = g.attributes, p = new Vector3(), n = new Vector3();
  for (let i=0; i<position.count; i++) {
    n.fromBufferAttribute(normal,i).transformDirection(matrices[stand]);
    p.fromBufferAttribute(position,i).applyMatrix4(matrices[stand]).addScaledVector(n,.0028);
    let light = 0, weight = 0;
    for (const d of around) {
      const w = Math.max(0,n.dot(d))*(.81+.19*d.y);
      if (w<=0) continue;
      light += w*clear(casts,p,d,1.21);
      weight += w;
    }
    for (let j=0; j<4; j++) {
      const direct = directions[j].map(list=>{
        if (n.dot(list[0])<-.11) return 0;
        return list.reduce((v,d)=>v+clear(casts,p,d,2.2),0)/list.length;
      });
      write(first+j*position.count+i,[light/weight,...direct]);
    }
  }
  for (const [i,m] of matrices.entries()) for (let h=0; h<2; h++) {
    const y = h ? .79:.25, x = h ? .089:-.023;
    p.set(x,y,0).applyMatrix4(m);
    const sky = dome.reduce((v,d)=>v+clear(roofs,p,d,41),0)/dome.length;
    const direct = lamps.map(list=>{
      let total = 0;
      for (const dx of [-.14,-.04,.058,.155]) for (const z of [-.094,.0,.094]) {
        p.set(x+dx,y,z).applyMatrix4(m);
        for (const d of list) total += clear(roofs,p,d,41);
      }
      return total/(12*list.length);
    });
    write(exposure+2*i+h,[sky,...direct]);
  }
}
// The large moulds have a different skyline at each end of a ridge.
// Include all the new castings as occluders. Accumulate incident light
// over a cosine-weighted sphere and treat a hit on a distant wall as
// dim reflected light. This is also what lights the underside of a bell.
for (const { g,matrices,name } of crests) {
  const { position, normal, stamp } = g.attributes, p = new Vector3(), n = new Vector3();
  for (const [j,m] of matrices.entries()) {
    const first = stamp.getX(j);
    for (let i=0; i<position.count; i++) {
      n.fromBufferAttribute(normal,i).transformDirection(m);
      p.fromBufferAttribute(position,i).applyMatrix4(m).addScaledVector(n,.0034);
      let light = 0, weight = 0;
      for (const d of around) {
        const w = n.dot(d)*(.86+.26*d.y);
        if (w<=0) continue;
        ray.origin.copy(p);
        ray.direction.copy(d);
        const hit = complete[0].raycastFirst(ray,DoubleSide,.001,15);
        light += w*(hit ? .41*hit.distance/(hit.distance+.62) : 1);
        weight += w;
      }
      const direct = lamps.map(list=>{
        if (n.dot(list[0])<-.11) return 0;
        return list.reduce((v,d)=>v+clear(complete,p,d,41),0)/list.length;
      });
      write(first+i,[light/weight,...direct]);
    }
  }
  console.log(name,position.count*matrices.length);
}
const webp = await sharp(map,{raw:{width,height,channels:3}}).webp({ lossless:true, effort:6 }).toBuffer();
writeFileSync(output,webp);
console.log("ridge-light.webp?v="+createHash("sha256").update(webp).digest("hex").slice(0,12),
  {width,height,texels,bytes:webp.byteLength});
