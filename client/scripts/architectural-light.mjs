/**
 * Build a local BVH with the same solids used in the browser. Integrate
 * short and long cosine visibility, the authored area lights and the local
 * luminous volume independently. Per-corner results occupy eight bytes.
 * Split large faces before baking. One indexed, quantized mesh per group.
 */
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";

export function lightArchitecture({
  samples, parts, world, light, names, occluders, labelsName,
  divide, group, extra, source, spread, casts=()=>true,
}) {
  const faces = [];
  let longest = 0;
  for(const part of parts) {
    const nodes=part.positions.map(world);
    for(const [name,x,y,z] of part.faces) {
      if (casts(name)) for (const j of [x,y,z]) occluders.push(nodes[j].x,nodes[j].y,nodes[j].z);
      const id = names.indexOf(name);
      if (id<0) throw Error(name);
      const [a,b,d]=[nodes[x],nodes[y],nodes[z]];
      const normal = new Vector3().crossVectors(b.clone().sub(a),d.clone().sub(a));
      if (normal.lengthSq()<=1e-16) continue;
      const area = normal.length()*.5;
      normal.normalize();
      // Light on a broad wall can vary from under an eyebrow to full
      // sun. Split only the long edges, preserving the original planes.
      const span = divide(part);
      const add = (p,q,r,size)=>{
        const l1=p.distanceToSquared(q), l2=q.distanceToSquared(r), l3=r.distanceToSquared(p);
        const l = Math.max(l1,l2,l3);
        if (l>span*span && size>.061) {
          const [u,v,w] = l===l1?[p,q,r]:l===l2?[q,r,p]:[r,p,q];
          const mid=u.clone().lerp(v,.5);
          add(u,mid,w,size*.5);
          add(mid,v,w,size*.5);
        } else {
          longest=Math.max(longest,Math.sqrt(l));
          faces.push({id,normal,vertices:[p,q,r],part:group(part)});
        }
      };
      add(a,b,d,area);
    }
  }
  console.log("Receiving triangles",faces.length,"casting",occluders.length/9,"longest",longest);
  const g = new BufferGeometry().setAttribute("position",new BufferAttribute(Float32Array.from(occluders),3));
  const tree = new MeshBVH(g);
  const ray = new Ray();
  const axis = new Vector3();
  const tangent = new Vector3(), binormal = new Vector3();
  function basis(normal) {
    axis.set(0,Math.abs(normal.y)<.85?1:0,Math.abs(normal.y)<.85?0:1);
    tangent.crossVectors(axis,normal).normalize();
    binormal.crossVectors(normal,tangent);
  }
  const luminaires=[light.sun, light.key].map(({dir,angleDeg})=>{
    const unit = new Vector3(...dir).normalize();
    const radius = Math.tan(angleDeg*Math.PI/360);
    basis(unit);
    return Array.from({length:Math.max(4,samples>>2)},(_,i)=>{
      const a=i*2.39996323, r=radius*Math.sqrt((i+.5)/Math.max(4,samples>>2));
      return unit.clone().addScaledVector(tangent,Math.cos(a)*r).addScaledVector(binormal,Math.sin(a)*r).normalize();
    });
  });
  const toLight = new Vector3();
  function direct(directions,normal) {
    let count = 0;
    for(const dir of directions) {
      if(normal.dot(dir)<=.0) continue;
      ray.direction.copy(dir);
      if(!tree.raycastFirst(ray,DoubleSide,.003,112)) count++;
    }
    return count/directions.length;
  }
  const byte = x=>Math.max(0,Math.min(255,Math.round(x*255)));
  const encoded=[], lights=[], positions=[], index=[], table=new Map();
  function record(p,normal,id,center) {
    const key=[...p.toArray(),...normal.toArray(),id].map(n=>Math.round(n*10000)).join(",");
    if (table.has(key)) return table.get(key);
    const j=positions.length/3;
    table.set(key,j);
    ray.origin.copy(p).lerp(center,.045).addScaledVector(normal,.0025);
    const sun = direct(luminaires[0],normal);
    const keylight = direct(luminaires[1],normal);
    basis(normal);
    let clear=0, sky=0, glow=0;
    const fire = source(p,id);
    for(let i=0;i<samples;i++) {
      const u=(i+.5)/samples, phi=i*2.39996323, x=Math.cos(phi)*Math.sqrt(u), y=Math.sin(phi)*Math.sqrt(u);
      ray.direction.copy(normal).multiplyScalar(Math.sqrt(1-u)).addScaledVector(tangent,x).addScaledVector(binormal,y);
      const hit=tree.raycastFirst(ray,DoubleSide,.002,26)?.distance??1e4;
      clear+=1-Math.exp(-hit*2.5);
      sky+= (1-Math.exp(-hit*.29))*(.64+.36*ray.direction.y);
      if (fire && i%2===0) {
        // Finite source. Both the reveal and the projecting trims cast.
        toLight.copy(fire);
        spread(toLight,id,x,y);
        toLight.sub(ray.origin);
        const dist=toLight.length();
        ray.direction.copy(toLight).normalize();
        const cos=normal.dot(ray.direction);
        if (cos>0 && !tree.raycastFirst(ray,DoubleSide,.002,dist)) glow+=2*cos/(1+.87*dist*dist);
      }
    }
    encoded.push(id,byte(clear/samples),byte(sky/samples),byte(Math.sqrt(glow/samples)));
    lights.push(byte(sun),byte(keylight),0,0);
    positions.push(...p.toArray());
    return j;
  }
  const meshes=[];
  for (const name of new Set(faces.map(f=>f.part))) {
    table.clear();
    index.length=positions.length=encoded.length=lights.length=0;
    for (const {vertices,normal,id,part} of faces) {
      if(name!==part) continue;
      const m=vertices[0].clone().add(vertices[1]).add(vertices[2]).multiplyScalar(1/3);
      for(const p of vertices) index.push(record(p,normal,id,m));
    }
    const bounds=new Box3().setFromArray(positions);
    const center=bounds.getCenter(new Vector3()).toArray();
    const size=bounds.getSize(new Vector3()).toArray();
    console.log(name,positions.length/3,"vertices",index.length/3,"faces");
    meshes.push({
      name,extra:extra(name),scale:Math.max(...size)*.5+.002,origin:center,
      position:positions.map((p,k)=>p-center[k%3]),record:encoded.slice(),info:lights.slice(),index:index.slice(),
      labelsName,infoName:"_BEAM",
    });
  }
  return meshes;
}
