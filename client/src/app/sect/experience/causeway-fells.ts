import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial,
  Sphere, SRGBColorSpace, type Object3D,
} from "three";
import samples from "@/lib/sect/causeway-fells.json";
import type { CausewayBackdrop } from "./causeway-rims";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

const { revision, cliffs } = samples;

/** Replace only the identified, connected rock islands in the upper
 * stand-ins. The proxy shader interpreted their daytime vertex colours as
 * amber even in moonlight. This small copy uses the evening atlas itself,
 * sampled at the reduced mesh's vertices in scripts/causeway-fells.mjs. */
export function* upperWalls(root: Object3D, backdrop: CausewayBackdrop, detail?: DetailUniforms | null) {
  if (backdrop.rev?.["backdrop.glb.gz"] !== revision) return;
  for (const [id, wall] of Object.entries(cliffs)) {
    const list = backdrop.proxies.get(id);
    if (!list || backdrop.rev?.[id+".glb.gz"] !== wall.revision) continue;
    const original = wall.drop.map(({ mesh })=>list.find(m=>m.name.replaceAll(".","")===mesh)?.geometry);
    if (original.some((g,i)=>g?.index?.count!==wall.drop[i].length)) continue;
    yield;
    const packed = atob(wall.points), count = packed.length/9;
    const read = (i:number)=>(packed.charCodeAt(i)<<16 | packed.charCodeAt(i+1)<<24)>>16;
    const position=new Float32Array(count*3), color=new Float32Array(count*3);
    const light = new Color();
    for (let i=0;i<count;i++) {
      if ((i&511)===0) yield;
      const p=9*i;
      for (let j=0;j<3;j++) position[3*i+j]=read(p+2*j)/16;
      light.setRGB(packed.charCodeAt(p+6)/255,packed.charCodeAt(p+7)/255,packed.charCodeAt(p+8)/255,SRGBColorSpace);
      light.toArray(color,3*i);
    }
    const stream = atob(wall.indices), indices = new Uint16Array(wall.count);
    let cursor=0, prev=0;
    for (let i=0;i<indices.length;i++) {
      let q=stream.charCodeAt(cursor++);
      if (q>=128) q=(q&127) | (stream.charCodeAt(cursor++)<<7);
      prev+=(q>>1) ^ -(q&1);
      indices[i]=prev;
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position",new BufferAttribute(position,3));
    geo.setAttribute("color",new BufferAttribute(color,3));
    geo.setIndex(new BufferAttribute(indices,1));
    geo.computeBoundingBox();
    geo.boundingSphere=geo.boundingBox!.getBoundingSphere(new Sphere());
    // Keep the blue-hour light in the Abode atlas. The summit receives
    // the same moving moon as the surrounding spires.
    const name = id==="abode" ? "baked.craft.abode.rock" : "baked.craft.fell.rock";
    const material = new MeshBasicMaterial({ name, vertexColors:true, side:DoubleSide });
    if (id==="abode") material.color.setRGB(.49,.65,.91);
    material.userData.detail="rock";
    material.userData.baked=true;
    prepareBakedMaterial(material,detail);
    const mesh=new Mesh(geo,material);
    mesh.matrixAutoUpdate=false;
    mesh.name="sect.causeway.fell."+id;
    mesh.userData.proxyOf=id;
    // Preserve every other triangle's index and its order. Other features
    // of this same proxy, e.g. the temple, have independent refinements.
    wall.drop.forEach(({ ranges, shade },i)=>{
      const g=original[i]!, index=g.index!;
      for (let j=0;j<ranges.length;j+=2) index.array.fill(0,ranges[j],ranges[j+1]);
      index.needsUpdate=true;
      const colors=g.getAttribute("color");
      if (!colors || !shade.length) return;
      for (let j=0;j<shade.length;j+=2) for (let k=shade[j];k<shade[j+1];k++) {
        const bounce=id==="summit" ? .015+.094*Math.sqrt(colors.getX(k)) : .013+.051*Math.sqrt(colors.getX(k));
        colors.setXYZ(k,bounce,bounce*.99,bounce*1.06);
      }
      colors.needsUpdate=true;
    });
    list.push(mesh);
    root.add(mesh);
  }
}
