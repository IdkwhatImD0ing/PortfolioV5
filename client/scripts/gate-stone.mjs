/**
 * Painted stonework is an indexed mesh fitted over the original atlas
 * with no UV coordinates. Reduce the Cycles corner bake to two banks
 * in the original vertex order. A fitted v2 packet includes the stone.
 * node client/scripts/gate-stone.mjs path/to/gate-packet/out-4096 pack [output]
 *
 * A v1 packet needs a separate stone export and bake.
 * node client/scripts/gate-stone.mjs path/to/gate-packet
 * blender -b -t 4 -noaudio --factory-startup --python-exit-code 1 --python \
 *   blender/xianxia-sect/sect/bake_gate_stone.py -- --directory path/to/gate-packet
 * node client/scripts/gate-stone.mjs path/to/gate-packet pack [output]
 */
import { architectureGeometry } from "../src/app/sect/experience/architecture-geometry.ts";
import { GATE_MEMBERS } from "../src/app/sect/experience/gate-member-layout.ts";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const dir=process.argv[2];
const id = b=>createHash("sha256").update(b).digest("hex").slice(0,12);
const w=architectureGeometry("gate",false);
const n=w.pos.length/3;
const tags=Buffer.alloc(n*6*4);
const data=new Float32Array(tags.buffer,tags.byteOffset,n*6);
if (n!==13632 || w.index.length!==74592) throw Error("Recheck stone layout");
for(let i=0;i<n;i++) {
  const [x,y,z]=w.pos.slice(i*3,i*3+3);
  data.set([x,-z,y],i*6);
  // Pale calcite grey. The display colours include the old vertex
  // light, retained to distinguish the darker drip mouldings.
  for(let k=0;k<3;k++) data[i*6+k+3]=.187+.623*w.rgb[3*i+k]/65535;
}
const bytes=Buffer.concat([tags,Buffer.from(new Uint16Array(w.index).buffer)]);
const packet=join(dir,"stone.bin");
function readStone(label,fitted) {
  const raw=readFileSync(join(dir,"stone-"+label+".f16"));
  if(raw.length!==n*8)throw Error("Incomplete stone bake: "+label);
  const values=new Float16Array(raw.buffer,raw.byteOffset,n*4);
  if (!fitted) return values;
  let lit=false;
  for(let k=0;k<values.length;k+=4){
    if(values[k+3]!==1)throw Error("Missing stone corner: "+label+" "+k/4);
    for(let c=k;c<k+3;c++){
      if(!(values[c]>=0 && values[c]<50))throw Error("Invalid stone light: "+label+" "+c);
      if(values[c]>0)lit=true;
    }
  }
  if(!lit)throw Error("Empty stone pass: "+label);
  return new Float32Array(values);
}
if (!process.argv[3]) {
  writeFileSync(packet,bytes);
  console.log("Stone chart",n,w.index.length,id(bytes));
} else if(process.argv[3]==="pack"){
  const scene=join(dir,"..","scene.json");
  const meta=existsSync(scene) ? JSON.parse(readFileSync(scene)) : null;
  const fitted=meta?.version===2;
  if(fitted){
    // The fitted exporter maps every stone vertex before writing faces.
    // Pin the browser's positions, colours and indices to that same order.
    if(meta.revision!==GATE_MEMBERS.revision || !meta.roles?.includes("stone") || id(bytes)!=="d15ed3e7d465")
      throw Error("Recheck the fitted stone layout against the gate packet");
  } else if (!readFileSync(packet).equals(bytes)) throw Error("Stone geometry changed");
  const width=256, rows=Math.ceil(n/width);
  const chart=Buffer.alloc(width*rows*2*3);
  // Several courses sink into the old stone. The corners under the
  // surface have no exposure but interpolation would pull those zeros
  // onto an exposed arris. Extend the measured light along connected
  // edges, independently for each bank, only inside the old geometry.
  const near=Array.from({length:n},()=>new Set());
  for(let i=0;i<w.index.length;i+=3) {
    for(let j=0;j<3;j++) {
      const a=w.index[i+j], b=w.index[i+(j+1)%3];
      near[a].add(b);
      near[b].add(a);
    }
  }
  const stats=[];
  for(const [j,label] of ["sky","indirect"].entries()) {
    const values=readStone(label,fitted);
    // V1 baked the lanterns into sky. V2 measures them independently.
    // Sum in linear space before extending buried corners or encoding.
    if(fitted && label==="sky"){
      const silk=readStone("silk",true);
      for(let k=0;k<values.length;k++)if(k%4!==3)values[k]+=silk[k];
    }
    // Cosine-weighted sky rays at the exposed drum and coping edges
    // show that the full reflected-light weight overfills these shadows.
    const extension=fitted && label==="sky" ? .55 : .71;
    const original=values.slice();
    for(let i=0;i<n;i++) {
      if (original[i*4]+original[i*4+1]+original[i*4+2]>.0001) continue;
      let weight=0;
      for(const k of near[i]) {
        if (original[k*4]+original[k*4+1]+original[k*4+2]<.0001) continue;
        const d=Math.hypot(...[0,1,2].map(t=>data[i*6+t]-data[k*6+t]));
        const wk=Math.max(0,1-d/.39)/(.025+d);
        weight+=wk;
        for(let t=0;t<3;t++)values[i*4+t]+=original[k*4+t]*wk;
      }
      if(weight>0)for(let t=0;t<3;t++)values[i*4+t]*=extension/weight;
    }
    let clipped=0, total=0;
    const sum=[0,0,0], scale=j===0? .64:1.78;
    for(let i=0;i<n;i++)for(let k=0;k<3;k++) {
      let a=values[4*i+k];
      if(!Number.isFinite(a)||a<-.0001)throw Error("Invalid incident energy");
      if(a>scale) clipped++;
      if(a>0) total++;
      sum[k]+=a/n;
      chart[(j*width*rows+i)*3+k]=Math.min(255,Math.round(Math.sqrt(Math.max(0,a)/scale)*255));
    }
    stats.push({label,clipped,total,sum});
  }
  const file=process.argv[4]??fileURLToPath(new URL("../public/sect/fx/gate-plinth.webp",import.meta.url));
  const packed=await sharp(chart,{raw:{width,height:rows*2,channels:3}}).webp({lossless:true,effort:5}).toBuffer();
  if(!(await sharp(packed).raw().toBuffer()).equals(chart))throw Error("Stone vertex colours must round-trip exactly");
  writeFileSync(file,packed);
  console.log(stats, file,packed.length,id(packed));
} else throw Error("Expected an empty argument list to export, or pack [file]");
