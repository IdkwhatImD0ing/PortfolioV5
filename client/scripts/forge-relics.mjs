/**
 * Small mobiles need to turn through the light. We keep accessibility
 * and transmission paths in the object's frame, and evaluate the direct
 * terms and reflected radiance at draw time. One draw per project.
 *
 * Run after export_relics.py with node client/scripts/forge-relics.mjs source.json 128.
 */
import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Quaternion, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { writeCastings } from "./forge-pack.mjs";

const [source, count="96", dest] = process.argv.slice(2);
const samples=Number(count);
if (!source || !Number.isSafeInteger(samples) || samples<4) throw Error("Pass the temporary source and ray count");
const models=JSON.parse(readFileSync(source));
const labels=[
  "bronze","gold","lacquer_red","lacquer_black","cloth_red","cloth_gold",
  "ink","banner_7","props_bamboo_slip","props_flame","jade","jade_glow",
  "ceramic_celadon","props_jade_white","props_paper_gold","props_paper_red",
  "paper_aged","props_peach","props_peach_leaf","props_rice","rune_cyan","rune_gold",
  "silver","wood","iron","gilt","bone","teal",
];
const decoration=[
  "none","wheel.band","disc.body","bell.body","bowl.basin","peach.plate","peach.fruit",
  "slips.bamboo","cranes.paper","brush.paper","wheel.flame","lotus.flame","lotus.pad",
  "lotus.outer","flag.cloth","bowl.cash","beads.wood","wheel.gold","bowl.gold","cranes.bowl",
  "brush.seal","cranes.rice",
];
const x=new Vector3(1,0,0), y=new Vector3(0,1,0), z=new Vector3(0,0,1);
const turn=new Quaternion().setFromAxisAngle(y,Math.atan2(-210,150))
  .multiply(new Quaternion().setFromAxisAngle(x,-Math.PI/2+12*Math.PI/180));
const anchor=new Vector3(107.6764,104.5,-329.76886);
const hem=Array.from({length:samples},(_,i)=>{
  const u=(i+.5)/samples, a=i*2.39996323;
  return [Math.cos(a)*Math.sqrt(u), Math.sin(a)*Math.sqrt(u), Math.sqrt(1-u)];
});
const byte=n=>Math.round(Math.max(0,Math.min(255,n*255)));
function shape(parts) {
  const index=[], position=[], record=[], info=[], authors=[];
  for(const part of parts) {
    const table=new Map();
    const seat=Math.max(0,decoration.indexOf(part.label.split("art.").pop()));
    for (const [material,...ids] of part.faces) {
      const slot=labels.indexOf(material);
      if(slot<0) throw Error("Unknown "+material);
      for (const j of ids) {
        const key=j*32+slot;
        if(!table.has(key)) {
          const [a,b,c,d,e,f]=part.vertices[j];
          const normal=new Vector3(d,e,f).normalize();
          table.set(key,position.length/3);
          position.push(a,b,c);
          record.push(byte(.5+.5*d),byte(.5+.5*e),byte(.5+.5*f),slot);
          authors.push({normal,material,seat});
        }
        index.push(table.get(key));
      }
    }
  }
  const g=new BufferGeometry().setAttribute("position",new BufferAttribute(Float32Array.from(position),3));
  g.setIndex(index);
  const bvh=new MeshBVH(g,{indirect:true});
  const ray=new Ray(),u=new Vector3(),v=new Vector3(),p=new Vector3();
  for(let i=0;i<authors.length;i++) {
    const {normal:n,material,seat}=authors[i];
    if (/^(ink|rune_|cloth_)|banner/.test(material)) {info.push(244,248,59,seat); continue;}
    p.fromArray(position,i*3);
    u.crossVectors(Math.abs(n.z)<.93?z:x,n).normalize();
    v.crossVectors(n,u);
    function measure(side) {
      ray.origin.copy(p).addScaledVector(n,.002*side);
      let ao=0,clean=0;
      for(const [a,b,c] of hem) {
        ray.direction.copy(u).multiplyScalar(a).addScaledVector(v,b).addScaledVector(n,c*side);
        const d=bvh.raycastFirst(ray,DoubleSide,.001,1.8)?.distance??8;
        ao+=1-.68*Math.exp(-3.4*d)-.32*Math.exp(-1.4*d);
        clean+=1-Math.exp(-29*d);
      }
      return [ao/samples,clean/samples];
    }
    let [ao,open]=measure(1);
    // A few closed bmesh tubes have inward winding. Measure the exposed
    // side of the shell, leaving the recessed side dark at real joints.
    if (ao<.42) {
      const [a,b]=measure(-1);
      if(a>ao+.14) {ao=a;open=b;n.negate();}
    }
    ray.direction.copy(n).negate();
    ray.origin.copy(p).addScaledVector(n,-.001);
    const d=bvh.raycastFirst(ray,DoubleSide,.001,.91)?.distance??.274;
    info.push(byte(ao),byte(open),byte(Math.sqrt(d)),seat);
  }
  return {position,index,record,info};
}
const parts=[];
for (const [i,[id,objects]] of Object.entries(models).entries()) {
  // Exactly place_artifacts in areas/forge.py, evaluated at frame 352.
  const a=-3*Math.PI/4-2*Math.PI*i/11, t=a+2*Math.PI*351/1499;
  const origin=new Vector3(13*Math.cos(t),13*Math.sin(t),.45*Math.sin(3*a+.7)).applyQuaternion(turn).add(anchor);
  const spin=turn.clone().multiply(new Quaternion().setFromAxisAngle(z,t+Math.PI/2));
  const pack=shape(objects);
  console.log(id,pack.position.length/3,pack.index.length/3);
  parts.push({
    name:"hotspotproject"+id+"_cast", extra:{hotspot:"project:"+id},
    origin:origin.toArray(),spin:spin.toArray(),scale:2.25,
    labelsName:"_ALLOY",infoName:"_LIGHT", ...pack,
  });
}
if (parts.length!==11) throw Error("Expected the full ring");
await writeCastings(dest||new URL("../public/sect/fx/forge-relics.glb.gz",import.meta.url),parts);
