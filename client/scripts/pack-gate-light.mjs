/**
 * Process bake_gate_transport.py output. One sampler carries the incident
 * sky and pendant, the diffuse interreflection and two small ambient cubes
 * per lattice point. Linear RGB in a square-root encoding preserves very
 * dim values without a half-float transfer. No display transform here.
 *
 * node client/scripts/pack-gate-light.mjs path/to/out-4096 [width] [output]
 * Requires a Node version with Float16Array. Keep the fitted v2 out-*
 * directory beside scene.json. Earlier bakes retain their original codec.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_MEMBERS } from "../src/app/sect/experience/gate-member-layout.ts";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const src = resolve(process.argv[2]);
const scene = resolve(src,"../scene.json");
const meta = existsSync(scene) ? JSON.parse(readFileSync(scene)) : null;
const fitted = meta?.version === 2;
if (fitted && meta.revision !== GATE_MEMBERS.revision) throw Error("Recheck the fitted gate packet");
const width = Number(process.argv[3] || 2048);
const path = resolve(process.argv[4] || fileURLToPath(new URL("../public/sect/fx/gate-transport.webp", import.meta.url)));
const size = Math.sqrt(statSync(resolve(src, "sky.f16")).size / 6);
if (!Number.isSafeInteger(width) || !size || width < 768 || width%16 || size%width) {
  throw Error("Lightmap must downsample by a whole factor and have room for the 768-wide field");
}
const rows = width*3/4;
const height = 2*rows + 192;
const output = Buffer.alloc(width*height*3);
const scale = size / width;
// The fixed atlas has uncovered islands. All three passes must agree on
// which samples belong to a chart. Every direction of the field is valid.
const coverage = fitted ? new Uint8Array(size*size*3/4) : null;
function read(name, field) {
  const raw = readFileSync(resolve(src, name + (field ? "-field.f16" : ".f16")));
  if (raw.length !== 8 * (field ? 6*6*64*32 : size*size*3/4)) throw Error("Unexpected size " + name);
  const out = new Float16Array(raw.buffer,raw.byteOffset,raw.length/2);
  let lit=false;
  for (let i=0; i<out.length; i+=4) {
    for (let c=i; c<i+3; c++) {
      if (!(out[c]>=0 && out[c]<50)) throw Error("Out of range " + name + " at " + c);
      if (out[c]>0) lit=true;
    }
    const alpha=out[i+3];
    if (!(alpha===0 || alpha===1)) throw Error("Invalid coverage in " + name + " at " + i/4);
    if (coverage) {
      if (!field && name==="sky") coverage[i/4]=alpha;
      if (alpha!==(field ? 1 : coverage[i/4])) throw Error("Mismatched coverage in " + name + " at " + i/4);
    }
  }
  if (!lit) throw Error("Empty light pass " + name);
  return out;
}

const stats=[];
// gateIncident samples through LOD 2. A bilinear pair of 4x4 mip
// footprints can reach five source texels away on both axes, including
// at a slanted corner. Extend only into empty space. Each padded texel
// copies the nearest measured RGB in its footprint, never another pad.
function padForMips(plane,covered) {
  const best=new Uint8Array(covered.length).fill(255);
  const radius=5;
  for (let i=0;i<covered.length;i++) {
    if (!covered[i]) continue;
    const x=i%width,y=Math.floor(i/width);
    if (x>0 && x+1<width && covered[i-1] && covered[i+1] && covered[i-width] && covered[i+width]) continue;
    const x0=Math.max(0,x-radius),x1=Math.min(width-1,x+radius);
    const y0=Math.max(0,y-radius),y1=Math.min(rows-1,y+radius);
    for (let v=y0;v<=y1;v++) for (let u=x0;u<=x1;u++) {
      const q=v*width+u;
      const d=(u-x)**2+(v-y)**2;
      if (covered[q] || d>=best[q]) continue;
      best[q]=d;
      plane[q*3]=plane[i*3];
      plane[q*3+1]=plane[i*3+1];
      plane[q*3+2]=plane[i*3+2];
    }
  }
}

function pack(field, indirect) {
  const a = read(indirect ? "indirect" : "sky",field);
  const b = indirect ? null : read("silk",field);
  const stat={bank:(indirect ? "indirect" : "sky+silk")+(field ? "-field" : ""),clipped:0,peak:0};
  stats.push(stat);
  function encode(x,range) {
    if (x>range) stat.clipped++;
    stat.peak=Math.max(stat.peak,x);
    return Math.min(255,Math.round(255*Math.sqrt(x/range)));
  }
  if (field) {
    for (let dir=0;dir<6;dir++) for (let row=0;row<192;row++) for (let x=0;x<64;x++) {
      const i = 4*((dir*192+row)*64+x);
      const at = ((row + 2*rows)*width + (indirect ? 384 : 0) + 64*dir + x)*3;
      for (let j=0;j<3;j++) output[at+j]=encode(a[i+j]+(b?.[i+j]??0), indirect ? 1 : 4);
    }
    return;
  }
  const field4=new Float32Array(width*rows*4);
  // Average covered samples only. Averaging the empty moat into a chart
  // creates a black line along every edge of the unwrapped cylinders.
  for (let y=0;y<rows;y++) for (let x=0;x<width;x++) {
    const at = 4*(y*width+x);
    let count=0;
    for (let sy=0;sy<scale;sy++) for (let sx=0;sx<scale;sx++) {
      const i = 4*((y*scale+sy)*size+x*scale+sx);
      if (!a[i+3]) continue;
      for (let j=0;j<3;j++) field4[at+j]+=a[i+j]+(b?.[i+j]??0);
      count++;
    }
    if (count) {
      for (let j=0;j<3;j++) field4[at+j]/=count;
      field4[at+3]=1;
    }
  }
  // Edge-aware smoothing of sampling noise before extending the borders.
  const offsets = [];
  for (let y=-2;y<=2;y++) for(let x=-2;x<=2;x++) {
    offsets.push([4*(x+width*y), Math.exp(-.38*(x*x+y*y))]);
  }
  const plane = Buffer.alloc(width*rows*3), covered = new Uint8Array(width*rows);
  const sigma = fitted && size>2048 ? (indirect ? .034 : .021) :
    (size <= 2048 ? .10 : .043) * (indirect ? 1 : .69);
  for (let y=0;y<rows;y++) for (let x=0;x<width;x++) {
    const pixel=y*width+x;
    const k=pixel*4;
    if (!field4[k+3]) continue;
    let w=0, r=0,g=0,b=0;
    const lum = Math.sqrt(.3*field4[k]+.54*field4[k+1]+.16*field4[k+2]);
    for (let bin=0;bin<offsets.length;bin++) {
      const q=k+offsets[bin][0];
      if (!field4[q+3] || Math.abs(q/4%width-x)>2) continue;
      const diff=lum-Math.sqrt(.3*field4[q]+.54*field4[q+1]+.16*field4[q+2]);
      const alpha = offsets[bin][1]/(1.+diff*diff/(sigma*sigma));
      w+=alpha;
      r+=alpha*field4[q];
      g+=alpha*field4[q+1];
      b+=alpha*field4[q+2];
    }
    plane[pixel*3]=encode(r/w,1);
    plane[pixel*3+1]=encode(g/w,1);
    plane[pixel*3+2]=encode(b/w,1);
    covered[pixel]=1;
  }
  if (fitted) padForMips(plane,covered);
  else legacyPadding(plane,covered);
  plane.copy(output,indirect ? plane.length : 0);
}
function legacyPadding(plane,covered) {
  const edges = [-1,1,-width,width];
  for (let pass=1;pass<=3;pass++) for (let i=0;i<covered.length;i++) {
    if (covered[i]) continue;
    let n=0,r=0,g=0,b=0;
    for (const edge of edges) {
      const j=i+edge;
      if (!covered[j] || covered[j]>pass || Math.abs(j%width-i%width)>1) continue;
      n++;
      r+=plane[j*3]; g+=plane[j*3+1]; b+=plane[j*3+2];
    }
    if (!n) continue;
    covered[i]=pass+1;
    plane[i*3]=Math.round(r/n); plane[i*3+1]=Math.round(g/n); plane[i*3+2]=Math.round(b/n);
  }
}
for (const indirect of [false,true]) {
  pack(false,indirect);
  pack(true,indirect);
}
// Chroma subsampling bleeds red silk onto blue sky, especially between
// adjoining directional lobes on the 50 cm grid. Preserve each RGB triplet.
const options = fitted ? {lossless:true,effort:5} : {quality:94,smartSubsample:true,effort:5};
const compressed = await sharp(output,{raw:{width,height,channels:3}}).webp(options).toBuffer();
if (fitted) {
  if (!(await sharp(compressed).raw().toBuffer()).equals(output)) throw Error("Gate light must round-trip exactly");
  console.log(stats);
}
writeFileSync(path,compressed);
console.log(path, width, height, compressed.length, createHash("sha256").update(compressed).digest("hex").slice(0,12));
