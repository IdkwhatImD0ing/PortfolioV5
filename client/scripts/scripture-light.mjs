/**
 * CPU bake of the scripture tower. Run with Node 24+ from client.
 *   node scripts/scripture-light.mjs [output.webp] [--low]
 * The upper half of the lossless WebP holds diffuse sky, reflected light
 * and lamplight. The lower half holds three visibility masks. Each bit
 * in each mask corresponds to one rotated sector, in instance order.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
sharp.concurrency(1);
const input = new URL("../public/sect/full/",import.meta.url);
const low = process.argv.includes("--low");
const name = low ? "scripture-low.webp" : "scripture.webp";
const out = process.argv.slice(2).find(a=>a!=="--low") ?? new URL("../public/sect/fx/"+name,import.meta.url);
const { light } = JSON.parse(readFileSync(new URL("live/library/index.json",input)));
const { moon } = JSON.parse(readFileSync(new URL("meta.json",input)));
const hook = registerHooks({
  resolve(spec,ctx,next) {
    return next(/^\.\/(?:footgate|scripture)-\w+$/.test(spec) ? spec+".ts":spec,ctx);
  },
});
const { pavilionGeometry } = await import("../src/app/sect/experience/scripture-geometry.ts");
const { centre, step, storeys } = await import("../src/app/sect/experience/scripture-plan.ts");
hook.deregister();
const plan = pavilionGeometry(low);
let result = plan.next();
while (!result.done) result = plan.next();
const { pieces, texels } = result.value;
const width = 512, height = Math.ceil(texels/width);
const data = Buffer.alloc(width*height*6);
const start = Date.now();
const clock = ()=>((Date.now()-start)*.001).toFixed(1)+"s";

// Build the complete tower in the coordinate system of one prototype.
// All rotations see the same diffuse transfer. Test the directional
// sources separately, rotating them into this local coordinate frame.
const inverse = pieces[0].matrices[0].clone().invert();
const vertices = 8+pieces.reduce((n,{geometry:g,matrices:m})=>n+m.length*g.attributes.position.count,0);
const indices = 18+pieces.reduce((n,{geometry:g,matrices:m})=>n+m.length*g.index.count,0);
const position = new Float32Array(3*vertices), albedo = new Uint8Array(4*vertices);
const ix = new Uint32Array(indices);
let first = 0, next = 0;
for (const { geometry:g,matrices } of pieces) {
  const {position:p,color:c,inlay:t} = g.attributes;
  const v = new Vector3();
  for (const matrix of matrices) {
    const m = new Matrix4().multiplyMatrices(inverse,matrix);
    for (let i=0; i<p.count; i++) {
      v.fromBufferAttribute(p,i).applyMatrix4(m).toArray(position,3*(first+i));
      const j = 4*(first+i);
      albedo[j] = c.array[3*i];
      albedo[j+1] = c.array[3*i+1];
      albedo[j+2] = c.array[3*i+2];
      albedo[j+3] = t.getZ(i);
    }
    for (const v of g.index.array) ix[next++] = v+first;
    first += p.count;
  }
}
// Reflectance and location of the marble platform beneath the tower.
for (let i=0; i<8; i++) {
  const a = step*(i-.5);
  position.set([8.78*Math.sin(a),0,8.78*Math.cos(a)],3*(first+i));
  albedo.set([147,138,114,8],4*(first+i));
  if (i>=2) { ix[next++] = first; ix[next++] = first+i-1; ix[next++] = first+i; }
}
const complete = new BufferGeometry();
complete.setAttribute("position",new BufferAttribute(position,3));
complete.setIndex(new BufferAttribute(ix,1));
const bvh = new MeshBVH(complete);
const ray = new Ray();
const cast = (p,d,length)=>{
  ray.origin.copy(p); ray.direction.copy(d);
  return bvh.raycastFirst(ray,DoubleSide,.00049,length);
};
console.log(clock(),texels+" samples",vertices+" vertices",indices/3+" triangles");

const tau = Math.PI*2;
const count = 68;
const hemisphere = Array.from({length:count},(_,i)=>{
  const y = 1-2*(i+.5)/count, r = Math.sqrt(1-y*y), a = i*tau*.38196601125;
  return new Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
});
const sources = [
  new Vector3(...light.sun.dir), new Vector3(...light.key.dir), new Vector3(...moon.position).sub(centre),
];
const directions = sources.map(d=>pieces[0].matrices.map(m=>d.clone().transformDirection(m.clone().invert())));
const lamps = [];
for (const s of storeys.filter(s=>s.open)) {
  const sign = s.k===3 ? 1:-1;
  const a = new Vector3(sign>0 ? .284:-.239,s.floor+s.window-.561,s.z-1.056);
  const b = new Vector3(-sign*(s.width+.271),s.floor+s.head-.712,s.z+.527);
  for (const angle of [-step,0,step]) {
    const m = new Matrix4().makeRotationY(angle);
    lamps.push([a.clone().applyMatrix4(m),.182],[b.clone().applyMatrix4(m),.169]);
  }
}
const lobe = [new Vector3(),new Vector3(.133,-.045,0),new Vector3(-.133,.045,0),
  new Vector3(0,.077,.119),new Vector3(0,-.077,-.119)];
const n = new Vector3(), p = new Vector3(), d = new Vector3();
const secondary = new Vector3(), bounceNormal = new Vector3();
const tone = (x,steps) => Math.round(Math.round(Math.sqrt(Math.min(1,Math.max(0,x)))*steps)*255/steps);
function probe(id,sectorCount) {
  p.addScaledVector(n,.0046);
  let weight = 0, sky = 0, bounce = 0, warmth = 0;
  for (let j=0; j<count; j++) {
    const v = hemisphere[j];
    const f = n.dot(v);
    if (f<=0) continue;
    weight += f;
    const energy = .71+.29*v.y;
    const hit = cast(p,v,29);
    if (!hit) {
      sky += f*energy;
      // Warm light returned by terrain below the horizon.
      bounce += f*.073*(1-v.y);
      continue;
    }
    const k = hit.face.a*4;
    const tag = albedo[k+3];
    const rho = (.43*albedo[k]+.46*albedo[k+1]+.11*albedo[k+2])/255;
    if (tag===6 || tag===10 || tag===5) warmth += f*(tag===6 ? 3.7:tag===10 ? .94:.244);
    // A diffuse second segment from the hit point. A small diffuse tail
    // prevents the one-sample estimate from going fully dark in wood.
    bounceNormal.copy(hit.face.normal);
    if (bounceNormal.dot(v)>0) bounceNormal.negate();
    secondary.copy(hit.point).addScaledVector(bounceNormal,.0035);
    d.copy(hemisphere[(j*29+7)%count]);
    if (d.dot(bounceNormal)<0) d.negate();
    const incidence = Math.max(0,d.dot(bounceNormal));
    const blocked = cast(secondary,d,18);
    if (!blocked) bounce += f*rho*(.73+.27*d.y)*1.25*incidence;
    else if (albedo[4*blocked.face.a+3]===6) warmth += 2.2*f*rho*incidence;
    bounce += .095*f*rho;
  }
  warmth /= weight;
  // Soft visibility of both hanging paper lamps on each study floor.
  for (const [c,r] of lamps) {
    if (c.distanceToSquared(p)>11) continue;
    let sum = 0;
    for (const q of lobe) {
      d.copy(c).add(q).sub(p);
      const distance = d.length();
      d.divideScalar(Math.max(distance,.0001));
      const cosine = Math.max(0,d.dot(n));
      if (!cosine || distance<.148) continue;
      if (!cast(p,d,distance-1.43*r)) sum += cosine/(.057+distance*distance);
    }
    warmth += .314*sum/lobe.length;
  }
  const a = 3*id;
  data[a] = tone(sky/weight,62);
  data[a+1] = tone(3.4*bounce/weight,35);
  data[a+2] = tone(warmth*.63,47);
  for (let i=0; i<directions.length; i++) {
    let mask = 0;
    for (let k=0; k<sectorCount; k++) {
      const l = directions[i][k];
      if (n.dot(l)>-.015 && !cast(p,l,59)) mask |= 1<<k;
    }
    data[a+3*width*height+i] = mask;
  }
}

for (const {name,geometry:g,matrices,offset} of pieces) {
  for (let i=0; i<g.attributes.position.count; i++) {
    n.fromBufferAttribute(g.attributes.normal,i).normalize();
    p.fromBufferAttribute(g.attributes.position,i);
    probe(i+offset,matrices.length);
    if ((i+offset+1)%10000===0) console.log(clock(),name,i+offset+1);
  }
}
const image = await sharp(data,{raw:{width,height:2*height,channels:3}}).webp({lossless:true,effort:6}).toBuffer();
const decoded = await sharp(image).raw().toBuffer();
if (!decoded.equals(data)) throw Error("WebP changed the transport data");
writeFileSync(out,image);
console.log(clock(),width,2*height,image.length,createHash("sha256").update(image).digest("hex"));
