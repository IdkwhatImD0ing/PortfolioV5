/**
 * Bent wire and cut enamel on a single scallop of the column mounts.
 * node client/scripts/gate-enamel.mjs [output.webp]
 *
 * Work in millimetres at the neck ring. A chased slope changes the
 * reflected ray, a thin dark margin follows the wire on the glass.
 * The design is original. There are no sampled photographs or fonts.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const output = process.argv[2] || fileURLToPath(new URL("../public/sect/fx/gate-enamel.webp",import.meta.url));
const W = 320, H = 160, X = 360, Y = 180;
const pitch = X/W, n = W*H;
const wire = new Float32Array(n).fill(100);
const tint = new Float32Array(n).fill(.27);
const height = new Float32Array(n);
const sat = t=>Math.min(1,Math.max(0,t));
const smooth = t=>sat(t)**2*(3-2*sat(t));
const square = t=>t*t;
const segment = (ax,ay,bx,by,width) => {
  const x0=Math.max(0,Math.floor((Math.min(ax,bx)-width-10+X/2)/pitch));
  const x1=Math.min(W,Math.ceil((Math.max(ax,bx)+width+10+X/2)/pitch));
  const y0=Math.max(0,Math.floor((Math.min(ay,by)-width-10)/pitch));
  const y1=Math.min(H,Math.ceil((Math.max(ay,by)+width+10)/pitch));
  const dx=bx-ax,dy=by-ay, r=1/Math.max(1e-9, dx*dx+dy*dy);
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const px=(x+.5)*pitch-X/2-ax,py=(y+.5)*pitch-ay;
    const t=sat((px*dx+py*dy)*r);
    const d=Math.sqrt(square(px-dx*t)+square(py-dy*t));
    const k=y*W+x;
    wire[k]=Math.min(wire[k],d-width);
  }
};
function path(sign,width,points,colour) {
  const poly=[];
  let [x,y]=points;
  poly.push([sign*x,y]);
  for(let i=2;i<points.length;i+=6) {
    const [u,v,w,h,b,c]=points.slice(i,i+6);
    for(let j=1;j<=28;j++){
      const t=j/28,s=1-t;
      const p=[sign*(s**3*x+3*s*t*(s*u+t*w)+t**3*b),s**3*y+3*s*t*(s*v+t*h)+t**3*c];
      segment(...poly.at(-1),...p,width);
      poly.push(p);
    }
    x=b;y=c;
  }
  if(colour===undefined)return;
  // Flood only the interior of the curved cell.
  for(let i=0;i<H;i++){
    const y=(i+.5)*pitch, xs=[];
    for(let j=0;j<poly.length;j++){
      const [a,b]=poly[j],[p,q]=poly[(j+1)%poly.length];
      if((y>b)!==(y>q))xs.push(a+(p-a)*(y-b)/(q-b));
    }
    xs.sort((a,b)=>a-b);
    for(let j=1;j<xs.length;j+=2){
      for(let k=Math.ceil((xs[j-1]+X/2)/pitch-.5);k<(xs[j]+X/2)/pitch-.5;k++){
        if(k>=0&&k<W)tint[i*W+k]=colour;
      }
    }
  }
}
// A raised lotus with a three-lobed bud. The lower tendril connects to
// its neighbour at both edges, and the two border wires turn outwards.
for(const sign of [-1,1]) {
  path(sign,3,[0,34,47,1,103,66,113,91,124,119,97,141,80,113,73,100,82,79,98,84],.43);
  path(sign,2.2,[180,81,145,81,142,124,116,141,88,159,42,136,0,40]);
  path(sign,2.45,[0,36,54,42,59,80,71,125,38,129,11,98,0,36],.8);
  path(sign,2.35,[0,39,21,57,49,93,0,144],.55);
  path(sign,1.65,[26,65,53,78,39,95,57,106]);
  path(sign,2.4,[180,81,134,81,170,139,147,148,174,147,167,111,180,110],.63);
  path(sign,2.05,[180,42,157,28,128,38,123,69,143,70,147,51,180,42],.85);
  path(sign,2.3,[0,57,11,73,15,90,0,109],.13);
}
for(const y of [15,165])segment(-180,y,180,y,3.65);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=y*W+x,u=(x+.5)*pitch-X/2,v=(y+.5)*pitch;
  const bud=Math.hypot(u,v-82);
  const bead=Math.hypot(Math.abs(u)-85.5,v-46.5);
  const edge=Math.min(v,Y-v);
  wire[k]=Math.min(wire[k],bud-6.4,Math.abs(bead-6.2)-2.35);
  const d=wire[k];
  // A rolled ridge of metal above the softer shoulder of the enamel.
  const ridge=2.12*Math.sqrt(sat(1-square(Math.max(0,d+3)*.266)));
  const cut=.71*Math.exp(-square((d-2.12)*.56));
  const lip=1.11*smooth(1-edge/9);
  const glint=.096*Math.cos(.21*u+.22*Math.sin(.17*v))*Math.sin(.12*v);
  height[k]=ridge-cut+lip+glint+1.8*Math.exp(-square(bud/5));
  const t=tint[k]*(.97+.056*Math.cos(.076*u+.057*v));
  tint[k]=.12+.80*t*(1-.88*cut)*(.52+.48*smooth(edge/9));
}
// The red/green pair is a surface gradient, blue the wire coverage, and
// alpha the tone of the enamel. Leave headroom for unassociated alpha.
const rgba=Buffer.alloc(n*4);
const at=(x,y)=>height[((y+H)%H)*W+(x+W)%W];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=y*W+x;
  const dx=(at(x-1,y)-at(x+1,y))/(2*pitch);
  const dy=(at(x,y-1)-at(x,y+1))/(2*pitch);
  rgba[k*4]=Math.round(255*sat(.5+.46*dx));
  rgba[k*4+1]=Math.round(255*sat(.5+.46*dy));
  rgba[k*4+2]=Math.round(255*smooth(.55-.77*wire[k]));
  rgba[k*4+3]=Math.round(255*sat(tint[k]));
}
const bytes=await sharp(rgba,{raw:{width:W,height:H,channels:4}}).webp({lossless:true,effort:6}).toBuffer();
if(!(await sharp(bytes).raw().toBuffer()).equals(rgba))throw Error("Enamel gradients must round-trip");
writeFileSync(output,bytes);
console.log(output,W,H,bytes.length,createHash("sha256").update(bytes).digest("hex").slice(0,12));
