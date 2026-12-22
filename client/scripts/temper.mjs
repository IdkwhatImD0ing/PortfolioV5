/**
 * A file finish in the blade's own coordinates. RG give the two slopes
 * of the steel. B is the open grain, A the heat escaping from the
 * actual broken welds on each face. Input is export_jian.py's JSON.
 */
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const require=createRequire(import.meta.url);
const sharp=createRequire(require.resolve("next/package.json"))("sharp");
const [file,output]=process.argv.slice(2);
const {objects}=JSON.parse(readFileSync(file));
const glow=objects.find(o=>o.label==="sword_glow");
const W=384,H=1536, metres=6.72, scale=W/metres;
const data=Buffer.alloc(W*H*8);
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const clamp=t=>Math.min(1,Math.max(0,t));
const byte=t=>Math.round(255*clamp(t));
let state=971572321;
function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;}
const seed=Float32Array.from({length:512*512},()=>2*rand()-1);
function grain(x,y){
  const i=Math.floor(x), j=Math.floor(y);
  const p=i&511,q=(i+1)&511,a=(j&511)*512,b=((j+1)&511)*512;
  const u=smooth(x-i),v=smooth(y-j);
  return mix(mix(seed[a+p],seed[a+q],u),mix(seed[b+p],seed[b+q],u),v);
}
function draw(side) {
  const dist=new Float32Array(W*H).fill(12);
  const relief=new Float32Array(W*H);
  const tone=new Float32Array(W*H);
  const cuts=new Float32Array(W*H);
  function stroke(x,y,a,b,margin,fn){
    const h=a-x,v=b-y,lo=Math.max(0,Math.floor(Math.min(x,a)-margin));
    const hi=Math.min(W-1,Math.ceil(Math.max(x,a)+margin));
    const bottom=Math.max(0,Math.floor(Math.min(y,b)-margin)),top=Math.min(H-1,Math.ceil(Math.max(y,b)+margin));
    const inv=1/Math.max(.000001,h*h+v*v);
    for(let j=bottom;j<=top;j++)for(let i=lo;i<=hi;i++){
      const t=clamp(((i-x)*h+(j-y)*v)*inv);
      const d=Math.hypot(i-x-t*h,j-y-t*v);
      if(d<=margin)fn(j*W+i,d,t);
    }
  }
  // The top triangles are the only ones whose normals point out of
  // the slab. Recover the ordered left and right banks at each station.
  const rows=new Map();
  for(const [x,y,z,,ny] of glow.vertices){
    if(side*y<0 || side*ny<.9)continue;
    const pair=rows.get(z)??[Infinity,-Infinity];
    rows.set(z,[Math.min(x,pair[0]),Math.max(x,pair[1])]);
  }
  let last;
  for(const [z,[l,r]] of [...rows].sort((a,b)=>b[0]-a[0])){
    const x=.5*(l+r)*scale+.5*(W-1),y=-z*scale-.5,w=.5*(r-l)*scale;
    if(last && y-last.y<.45*scale) stroke(last.x,last.y,x,y,48,(k,d,t)=>{
      dist[k]=Math.min(dist[k],(d-mix(last.w,w,t))/scale);
    });
    last={x,y,w};
  }
  for(let n=0;n<183;n++){
    // Blade impacts tend to arrive at a grazing angle from one edge.
    const sign=rand()<.5?-1:1;
    const x=W*(.5+sign*(.46-.32*rand()**3)), y=H*rand();
    const dx=-sign*(11+94*rand()**3),dy=dx*(rand()-.5)*1.42;
    const strength=.19+.74*rand()**3, width=.42+1.32*rand()**3;
    for(let i=0;i<1+Math.floor(rand()*4);i++) {
      const off=i*rand()*6,len=.43+.68*rand();
      stroke(x,y+off,x+dx*len,y+dy*len+off,5,(k,d,t)=>{
        const v=d/(width*(1-.48*t));
        cuts[k]=Math.max(cuts[k],strength*(1-.3*t)*Math.min(1,t*8,(1-t)*6)*Math.exp(-v*v));
      });
    }
  }
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
    const u=i/scale,v=j/scale;
    const ox=grain(3.7*u,.42*v)+.314*grain(u*8,v*4)+.193*grain(u*23,v*17);
    const wave=grain(1.93*u,1.07*v)+.59*grain(7.58*u,3.44*v);
    const line=u+.19*grain(u,v*.81)+.057*wave+.027*ox;
    const fold=Math.sin(49*line+2.21*grain(3.92*u,v*1.62))*.63+.37*Math.sin(96*line);
    const grit=grain(34*u,34*v), file=grain(u*36,v*5.39)+.33*grain(u*23,v*2);
    const salt=clamp(3.2*(.44*grit+.18*wave+.49*grain(8*u,4*v)-.63));
    const d=dist[k],c=cuts[k];
    const burn=Math.exp(-Math.max(0,d)*6.24);
    const lap=Math.exp(-((d-.014)**2)*1106);
    const groove=Math.exp(-Math.max(0,d)*18);
    relief[k]=.126*fold+.179*file-.77*c-.46*salt+.22*grit+.32*wave+.73*lap-2.33*groove;
    tone[k]=.51+.103*file+.072*grit+.132*fold+.097*wave-.32*salt+.43*c-.23*lap;
    const x=4*(j*2*W+i+(side>0?W:0));
    // Keep alpha above zero so encoders cannot discard the steel.
    data[x+3]=4+Math.round(251*clamp(.65*burn+.35*groove));
  }
  for(let j=0,k=0;j<H;j++)for(let i=0;i<W;i++,k++){
    const off=4*(j*2*W+i+(side>0?W:0));
    data[off]=byte(.5+.27*(relief[i?k-1:k]-relief[i<W-1?k+1:k]));
    data[off+1]=byte(.5+.27*(relief[j<H-1?k+W:k]-relief[j?k-W:k]));
    data[off+2]=byte(tone[k]);
  }
  console.log(side,rows.size,"weld stations");
}
draw(-1); draw(1);
const bytes=await sharp(data,{raw:{width:2*W,height:H,channels:4}})
  .webp({quality:80,alphaQuality:100,effort:5,smartSubsample:true}).toBuffer();
writeFileSync(output??new URL("../public/sect/fx/temper.webp",import.meta.url),bytes);
console.log(bytes.length,createHash("sha256").update(bytes).digest("hex").slice(0,12));
