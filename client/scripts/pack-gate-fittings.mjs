/**
 * Reduce the fitted surfaces from bake_gate_transport.py in scene-linear
 * space. Run with Node 24+ and the "out-4096" folder from a --fitted export.
 *
 * node client/scripts/pack-gate-fittings.mjs path/to/out-4096 path/to/review
 *
 * Keep the sky and silk together, indirect diffuse on its own, and each
 * source of direct light separate. These lights have different penumbrae.
 * Storing the per-channel ratio to the source preserves the colour of light
 * crossing the silk, including where the key and the sun overlap.
 */
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import { GATE_PANEL_WIDTH, GATE_PANEL_HEIGHT } from "../src/app/sect/experience/gate-panel-chart.ts";
import { GATE_MEMBERS, GATE_ROWS, GATE_SITES } from "../src/app/sect/experience/gate-member-layout.ts";
const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve("next/package.json"))("sharp");
const src=resolve(process.argv[2]);
const dest=resolve(process.argv[3]??fileURLToPath(new URL("../public/sect/fx/",import.meta.url)));
mkdirSync(dest,{recursive:true});
const meta=JSON.parse(readFileSync(resolve(src,"../scene.json")));
if(meta.version!==2||meta.revision!==GATE_MEMBERS.revision)throw Error("Recheck the joinery order and chart against this packet");
const targets=process.argv.slice(4);
const requested=name=>!targets.length||targets.includes(name);
const columns=GATE_MEMBERS.width,sites=GATE_SITES;
const banks=["sky","indirect","sun","key"];
const radii=[[4,4,4],[1.5,1.5,1.5],...["sun","key"].map(k=>{
  const {color,strength}=meta.lights[k];
  return color.map(x=>strength*x/Math.PI);
})];
const sha=b=>createHash("sha256").update(b).digest("hex").slice(0,12);

function read(group,kind,count) {
  const raw=readFileSync(resolve(src,group+"-"+kind+".f16"));
  if(raw.length!==count*8)throw Error("Unexpected size "+group+" "+kind+" "+raw.length);
  return new Float16Array(raw.buffer,raw.byteOffset,4*count);
}

function decode(group,layer,count) {
  const a=read(group,banks[layer],count),b=layer===0?read(group,"silk",count):null;
  const rgb=new Float32Array(count*4);
  for(let k=0;k<rgb.length;k+=4) {
    for(let i=k;i<k+3;i++){
      const x=a[i]+(b?b[i]:0);
      if(!(x>=0&&x<40))throw Error("Bad incident energy at "+i+" in "+group+"-"+banks[layer]);
      rgb[i]=x;
    }
    rgb[k+3]=a[k+3];
    if(b&&a[k+3]!==b[k+3])throw Error("Coverage mismatch");
  }
  return rgb;
}

function plate(group,w,rows) {
  const bytes=Buffer.alloc(w*rows*3*4);
  const saturated=[0,0,0,0];
  return {
    pixel(layer,pos,r,g,b){
      const off=(w*rows*layer+pos)*3;
      const scale=radii[layer];
      r/=scale[0];g/=scale[1];b/=scale[2];
      if(!(r>=0&&g>=0&&b>=0))throw Error("Invalid light sample "+pos);
      if(Math.max(r,g,b)>1.001)saturated[layer]++;
      bytes[off]=Math.min(255,Math.round(255*Math.sqrt(r)));
      bytes[off+1]=Math.min(255,Math.round(255*Math.sqrt(g)));
      bytes[off+2]=Math.min(255,Math.round(255*Math.sqrt(b)));
    },
    async save(options) {
      const h=rows*4;
      const packed=await sharp(bytes,{raw:{width:w,height:h,channels:3}}).webp({effort:5,...options}).toBuffer();
      const roundtrip=await sharp(packed).removeAlpha().raw().toBuffer();
      if(options.lossless&&!roundtrip.equals(bytes))throw Error("Vertex colours must round-trip exactly");
      const err=[];
      for(let layer=0;layer<4;layer++) {
        let sum=0,peak=0;
        for(let i=w*rows*layer*3;i<w*rows*(layer+1)*3;i++){
          const d=radii[layer][i%3]*Math.abs(roundtrip[i]**2-bytes[i]**2)/(255*255);
          sum+=d;peak=Math.max(peak,d);
        }
        err.push({mean:+(sum/(w*rows*3)).toFixed(6),peak:+peak.toFixed(5)});
      }
      const file=resolve(dest,"gate-"+group+".webp");
      writeFileSync(file,packed);
      console.log(file,w,h,packed.length,sha(packed),{saturated,err});
    },
  };
}

// Vertex IDs do not have a spatial neighbourhood. In particular a bright
// gilded edge can sit next to a buried mortise in the stream. No YUV here.
async function members() {
  const result=plate("members",columns,GATE_ROWS);
  for(let layer=0;layer<4;layer++) {
    const rgb=decode("members",layer,sites);
    for(let i=0;i<sites;i++) result.pixel(layer,i,rgb[i*4],rgb[i*4+1],rgb[i*4+2]);
  }
  await result.save({lossless:true});
}

// A short bilateral kernel reduces the variance in shaded timber. The
// direct-light banks keep the true penumbra. Never cross a strip edge.
function filter(input,w,h,layer,wrap) {
  if(layer>=2)return input;
  const out=input.slice(),lum=new Float32Array(w*h);
  const sigma=layer===0 ? .021 : .034;
  for(let i=0;i<lum.length;i++)lum[i]=Math.sqrt(.25*input[4*i]+.6*input[4*i+1]+.15*input[4*i+2]);
  const weights=[];
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(x*x+y*y<=5)
    weights.push([x,y,Math.exp(-.55*(x*x+y*y))]);
  for(let i=0;i<w*h;i++) {
    if(!input[i*4+3])continue;
    const x=i%w,y=Math.floor(i/w);
    let r=0,g=0,b=0,s=0;
    for(let j=0;j<weights.length;j++) {
      const [dx,dy,t]=weights[j];
      const u=wrap?(x+w+dx)%w:x+dx,v=y+dy;
      if(v<0||v>=h||u<0||u>=w)continue;
      const k=v*w+u;
      if(!input[k*4+3])continue;
      const d=(lum[i]-lum[k])/sigma;
      const weight=t/(1+d*d);
      r+=weight*input[k*4];g+=weight*input[k*4+1];b+=weight*input[k*4+2];
      s+=weight;
    }
    out[4*i]=r/s;out[4*i+1]=g/s;out[4*i+2]=b/s;
  }
  return out;
}

// The triangles end on the first and last texel centres. Count only
// covered subpixels and pull colour into the three-pixel gutter after
// filtering. No empty texel contributes to the colour of a painted edge.
async function panels() {
  const w=GATE_PANEL_WIDTH,h=GATE_PANEL_HEIGHT;
  const result=plate("panels",w,h);
  for(let layer=0;layer<4;layer++) {
    const input=decode("panels",layer,w*h*4);
    const grid=new Float32Array(w*h*4);
    let count=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=4*(y*w+x);
      let s=0;
      for(let v=0;v<2;v++)for(let u=0;u<2;u++){
        const j=4*((2*y+v)*2*w+2*x+u);
        if(input[j+3]<.5)continue;
        s++;
        for(let c=0;c<3;c++)grid[k+c]+=input[j+c];
      }
      if(!s)continue;
      for(let c=0;c<3;c++)grid[k+c]/=s;
      grid[k+3]=1;count++;
    }
    if(count!==1066112)throw Error("Check the 25 packed boards, covered "+count);
    const rgb=filter(grid,w,h,layer,false);
    for(let d=1;d<=3;d++)for(let i=0;i<w*h;i++) {
      if(rgb[4*i+3])continue;
      let near=-1;
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
        const n=i+dx+dy*w;
        if(n<0||n>=w*h||Math.abs(n%w-i%w)>1)continue;
        if(!rgb[4*n+3]||rgb[4*n+3]>d)continue;
        if(near<0||!dx||!dy)near=n;
      }
      if(near>=0) {
        for(let c=0;c<3;c++)rgb[4*i+c]=rgb[4*near+c];
        rgb[4*i+3]=d+1;
      }
    }
    for(let i=0;i<w*h;i++)result.pixel(layer,i,rgb[4*i],rgb[4*i+1],rgb[4*i+2]);
  }
  await result.save({quality:96,smartSubsample:true});
}

// 288 samples around each column, with independent eight-pixel wrap.
// The source strips are 576 × 2304, reduced with an exact area integral
// in Y to fit all four layers below 4096 pixels, even on a small GPU.
async function posts() {
  const w=288,h=960,srcW=576,srcH=2304;
  const stride=w+16,width=6*stride;
  const result=plate("lacquer",width,h);
  for(let layer=0;layer<4;layer++) {
    const input=decode("posts",layer,6*srcW*srcH);
    for(let id=0;id<6;id++) {
      const grid=new Float32Array(w*h*4);
      for(let y=0;y<h;y++){
        const a=y*srcH/h,b=(y+1)*srcH/h;
        for(let x=0;x<w;x++){
          const k=4*(y*w+x);
          for(let row=Math.floor(a);row<Math.ceil(b);row++){
            const weight=(Math.min(row+1,b)-Math.max(row,a))/(2*(b-a));
            const j=4*((row*6+id)*srcW+2*x);
            if(input[j+3]<.5||input[j+7]<.5)throw Error("Invalid post coverage");
            for(let c=0;c<3;c++)grid[k+c]+=(input[j+c]+input[j+4+c])*weight;
          }
          grid[k+3]=1;
        }
      }
      const rgb=filter(grid,w,h,layer,true);
      for(let y=0;y<h;y++)for(let x=-8;x<w+8;x++){
        const j=4*(y*w+(x+w)%w);
        result.pixel(layer,y*width+stride*id+x+8,rgb[j],rgb[j+1],rgb[j+2]);
      }
    }
  }
  await result.save({quality:96,smartSubsample:true});
}

if(requested("members"))await members();
if(requested("panels"))await panels();
if(requested("posts"))await posts();
