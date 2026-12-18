/**
 * node client/scripts/pack-gate-posts.mjs path/to/out-4096 [pixels per post] [file]
 * Requires the separate direct bake. Export in chart space with angular wrap.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const directory = resolve(process.argv[2]);
const target = Number(process.argv[3] ?? 192);
const path = resolve(process.argv[4] || fileURLToPath(new URL("../public/sect/fx/gate-posts.webp", import.meta.url)));
const side = target + 16, h = target*4;
const width = side*6, height = h*3;
const out = Buffer.alloc(width*height*3);
const data = ["sky","silk","indirect","direct"].map(name=>{
  const raw = readFileSync(resolve(directory,"posts-"+name+".f16"));
  return new Float16Array(raw.buffer,raw.byteOffset,raw.length/2);
});
const src = Math.sqrt(data[0].length/96), scale=src/target;
if(data.some(d=>d.length!==data[0].length) || !Number.isInteger(scale) || target<64 || target%16)
  throw Error("Expected six equal strips, each with height = 4 * width, integer downsample");
function fill(layer, post) {
  const tile = new Float32Array(target*h*3);
  const a = data[layer ? layer+1 : 0], b = layer===0 ? data[1] : null;
  const range = layer===2 ? 4 : 1;
  for(let y=0;y<h;y++) for(let x=0;x<target;x++) {
    const k=(y*target+x)*3;
    for(let j=0;j<scale;j++) for(let i=0;i<scale;i++) {
      const s=4*((y*scale+j)*src*6+post*src+x*scale+i);
      if (!(a[s+3]>.99)) throw Error("UV hole in post "+post);
      for(let c=0;c<3;c++) {
        const value=a[s+c]+(b ? b[s+c] : 0);
        if(!(value>=0 && value<10))throw Error("Out of range at "+s);
        tile[k+c]+=value/(scale*scale);
      }
    }
  }
  // Edge-stopping filter in perceptual luminance. Never mix the two
  // adjacent posts or take the shadow of one of them across the seam.
  const radius=layer===2 ? 1 : 3;
  const sigma=layer===2 ? .046 : src<192 ? .14 : .066;
  const taps=[];
  for(let y=-radius;y<=radius;y++) for(let x=-radius;x<=radius;x++)
    taps.push([x,y,Math.exp(-(x*x+y*y)/(layer===2 ? 1.33 : 4.4))]);
  const lum=new Float32Array(target*h);
  for(let i=0;i<lum.length;i++) lum[i]=Math.sqrt(.3*tile[3*i]+.55*tile[3*i+1]+.15*tile[3*i+2]);
  for(let y=0;y<h;y++) for(let x=-8;x<target+8;x++) {
    const p=(x+target)%target, l=lum[y*target+p];
    let sum=0,r=0,g=0,b=0;
    for (const [dx,dy,w] of taps) {
      const row=y+dy;
      if (row>=h || row<0) continue;
      const i=row*target+(p+dx+target)%target;
      const d=(l-lum[i])/sigma;
      const wt=w/(1+d*d);
      r+=tile[3*i]*wt; g+=tile[3*i+1]*wt; b+=tile[3*i+2]*wt;
      sum+=wt;
    }
    const dst=3*((layer*h+y)*width+post*side+x+8);
    out[dst]=Math.min(255,Math.round(255*Math.sqrt(r/(sum*range))));
    out[dst+1]=Math.min(255,Math.round(255*Math.sqrt(g/(sum*range))));
    out[dst+2]=Math.min(255,Math.round(255*Math.sqrt(b/(sum*range))));
  }
}
for(let layer=0;layer<3;layer++) for (let i=0;i<6;i++) fill(layer,i);
const compressed = await sharp(out,{raw:{width,height,channels:3}})
  .webp({quality:96,smartSubsample:true,effort:5}).toBuffer();
writeFileSync(path,compressed);
console.log(path,width,height,compressed.length,createHash("sha256").update(compressed).digest("hex").slice(0,12));
