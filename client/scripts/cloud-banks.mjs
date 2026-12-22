/**
 * Author the mist once from the site's exported Blender volumes. This
 * is a three-dimensional field in the valley, not an image from a camera.
 * At each occupied voxel, integrate the low sun through the other banks,
 * test the mountain silhouette and integrate the upward sky separately.
 * The ray in the browser can enter the bank from any angle or altitude.
 *
 * node client/scripts/cloud-banks.mjs [output]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { cloudTerrain } from "./cloud-terrain.mjs";

const root=new URL("../public/sect/",import.meta.url);
const file=process.argv[2]??new URL("fx/cloud-banks.bin.gz",root);
const json=name=>JSON.parse(readFileSync(new URL("full/"+name+".json",root),"utf8"));
const data=json("clouds"),{areas,sun}=json("meta"),path=json("camera").frames;
const [sx,sy,sz]=sun.direction;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const mix=(a,b,f)=>a+(b-a)*f;
const W=192,H=96,D=320,P=W*H,N=W*H*D;
const L=-683,B=-81,F=-1940,dx=7.5,dy=4.5,dz=7.5;
const output=Buffer.alloc(4*N);
const field=new Float32Array(N);

const { shade } = await cloudTerrain(root, sun.direction);

// Unify the wind field as in flattenPuff. Most of the original vertical
// depth stays this time. Keep the opening and the paired steam loop.
const span=(a,x,y,z)=>Math.hypot(...a.map(t=>x*t[0]+y*t[1]+z*t[2]));
let used=0;
for(const {a,c:[x,y,z],d,k} of data.puffs){
  const hero=path.slice(0,60).some(f=>Math.hypot(f.p[0]-x,f.p[1]-y,f.p[2]-z)<60);
  const maxR=Math.max(...a.map(v=>Math.hypot(...v)));
  if(!k && Math.hypot(x-330.08,z+992.67)<60 && y>270 && maxR<=8) continue;
  if(x<L+42||x>L+W*dx-42||z<F+48||z>F+D*dz-48||y>B+H*dy-15)continue;
  const toArea=Math.min(...areas.map(({anchor:p})=>Math.hypot(p[0]-x,p[1]-y,p[2]-z)));
  const density=mix(.65,1,smooth((toArea-240)/120))*d;
  // Broader, thinner banks take the shape of the valleys. Keep the gorge
  // and face volumes just above the canopy and below the flying line.
  const u=hero?1:.871312,v=hero?0:.490729;
  const rx=Math.max(10,span(a,u,0,v)*(hero?1:k?1.33:1.28));
  const ry=Math.max(6.5,span(a,0,1,0)*(hero?1:k?.89:.82));
  const rz=Math.max(10,span(a,-v,0,u)*(hero?1:k?.97:.984));
  const extinction=.202*Math.pow(density,.831)*(k?.927:1);
  const box=(a,r,n,spacing)=>[Math.max(1,Math.floor((a-r)/spacing)),Math.min(n-2,Math.ceil((a+r)/spacing))];
  const [x1,x2]=box(x-L,Math.hypot(rx*u,rz*v),W,dx);
  const [y1,y2]=box(y-B,ry,H,dy);
  const [z1,z2]=box(z-F,Math.hypot(rx*v,rz*u),D,dz);
  for(let i=z1;i<=z2;i++)for(let j=y1;j<=y2;j++)for(let l=x1;l<=x2;l++){
    const tx=L+dx*(l+.5)-x,ty=(B+dy*(j+.5)-y)/ry,tz=F+dz*(i+.5)-z;
    const a=(u*tx+v*tz)/rx,b=(u*tz-v*tx)/rz;
    const rad=a*a+b*b+ty*ty;
    if(rad>=1)continue;
    const s=1-rad;
    field[i*P+j*W+l]+=extinction*s*(1.64-.64*s);
  }
  used++;
}
console.log("Integrated",used,"out of",data.puffs.length);

function density(x,y,z) {
  if(x<0||x>=W-1||y<0||y>=H-1||z<0||z>=D-1)return 0;
  const i=x|0,j=y|0,k=z|0,o=k*P+j*W+i;
  const a=x-i,b=y-j,c=z-k;
  const one=mix(mix(field[o],field[o+1],a),mix(field[o+W],field[o+W+1],a),b);
  const two=mix(mix(field[o+P],field[o+P+1],a),mix(field[o+P+W],field[o+P+W+1],a),b);
  return mix(one,two,c);
}
function sunlight(i,j,k) {
  let e=0;
  for(let l=0;l<34;l++){
    const t=l*6.25+3.125;
    e+=6.25*density(i+t*sx/dx,j+t*sy/dy,k+t*sz/dz);
  }
  return Math.exp(-.71*e);
}
function sky(i,j,k) {
  let e=0;
  for(let l=1;l<16;l++){
    const y=j+l;
    if(y>=H)break;
    const r=l*dy*.64;
    const a=l*2.39996323;
    e+=dy*(.5*density(i+r*Math.cos(a)/dx,y,k+r*Math.sin(a)/dz)+.5*field[i+W*y+P*k]);
  }
  return Math.exp(-.47*e);
}

const q=n=>Math.round(255*clamp(n));
let n=0;
for(let k=0;k<D;k++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const o=i+j*W+k*P;
  if(field[o]<.0007) continue;
  const x=L+(i+.5)*dx,y=B+(j+.5)*dy,z=F+(k+.5)*dz;
  const direct=sunlight(i,j,k),skyFilm=sky(i,j,k),light=shade(x,y,z);
  // Linear optical density. Pre-multiply the lighting channels for
  // interpolation through the last occupied cell.
  const alpha=clamp(field[o]/.273);
  output[4*o]=q(alpha);
  output[4*o+1]=q(alpha*direct*(.068+.932*light));
  output[4*o+2]=q(alpha*(skyFilm*.75+.25*direct));
  n++;
}
console.log("Cells",n,"of",N);
// Distances to occupied 2x2x2 bricks. A forward and backward wave
// in a 26-neighbourhood gives chessboard distance, which never exceeds
// the Euclidean distance in units of the shortest side. Deduct enough
// for trilinear filtering, detail motion and the brick diagonal.
const U=W/2,V=H/2,T=D/2,block=U*V;
const dist=new Uint8Array(N/8).fill(20);
for(let k=0;k<D;k++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  if(output[4*(i+j*W+k*P)])dist[(i>>1)+U*(j>>1)+block*(k>>1)]=0;
}
const taps=[];
for(let k=-1;k<=0;k++)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
  const a=i+j*U+k*block;
  if(a<0)taps.push(a);
}
for(const way of [1,-1]){
  for(let i=way===1?block+U+1:dist.length-block-U-2;i>=block+U+1&&i<dist.length-block-U-1;i+=way){
    let m=dist[i];
    for(const d of taps)m=Math.min(m,1+dist[i+way*d]);
    dist[i]=m;
  }
}
for(let k=0;k<D;k++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const n=dist[(i>>1)+U*(j>>1)+block*(k>>1)];
  output[4*(i+j*W+k*P)+3]=Math.max(0,(n-2)*9-7);
}

// Tileable cellular noise. The first octave cuts high puffs into lobes
// and the second breaks up their edges. A little smooth periodic
// value noise warps both so the parent lattice isn't visible.
function tile(size) {
  const out=Buffer.alloc(size**3);
  let seed=15973;
  function random() {seed=Math.imul(1664525,seed)+1013904223>>>0;return seed/4294967296}
  function lattice(n) {
    const grid=Array.from({length:n**3},()=>[random(),random(),random(),random()]);
    const value=(i,j,k)=>grid[(i+n)%n+n*((j+n)%n)+n*n*((k+n)%n)];
    return {
      warp(x,y,z) {
        const a=x*n,b=y*n,c=z*n,i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
        const xf=smooth(a-i),yf=smooth(b-j);
        const uv=t=>mix(
          mix(value(i,j,t)[3],value(i+1,j,t)[3],xf),
          mix(value(i,j+1,t)[3],value(i+1,j+1,t)[3],xf),yf
        );
        return mix(uv(k),uv(k+1),smooth(c-k))-.5;
      },
      cell(x,y,z) {
        const a=x*n,b=y*n,c=z*n,I=Math.floor(a),J=Math.floor(b),K=Math.floor(c);
        let d=4;
        for(let k=K-1;k<=K+1;k++)for(let j=J-1;j<=J+1;j++)for(let i=I-1;i<=I+1;i++){
          const p=value(i,j,k);
          const u=i+p[0]-a,v=j+p[1]-b,w=k+p[2]-c;
          d=Math.min(d,u*u+v*v+w*w);
        }
        return .522-Math.sqrt(d);
      }
    };
  }
  const small=lattice(14),large=lattice(6),w=lattice(9),body=lattice(4);
  let o=0;
  for(let k=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const x=(i+.5)/size,y=(j+.5)/size,z=(k+.5)/size;
    const a=x+.083*w.warp(x,y,z),b=y+.079*w.warp(z,y,x+.254),c=z+.082*w.warp(y,x,z+.23);
    out[o++]=q(.5+.741*large.cell(a,b,c)+.362*small.cell(c,a,b)+.536*body.warp(a,b,c));
  }
  return out;
}

const bytes=gzipSync(Buffer.concat([output,tile(64)]),{level:9});
writeFileSync(file,bytes);
console.log(bytes.length,"bytes",createHash("sha256").update(bytes).digest("hex").slice(0,12));
