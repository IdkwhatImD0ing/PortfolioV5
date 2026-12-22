/**
 * Fraction of the sun visible from the drifting layer, over all of the
 * valley. Integrate the solid angle here, once. During flight a single
 * trilinear lookup is enough, and filtering the visibility instead of the
 * occluder distance preserves the gaps between islands.
 */
import { BANK_FLOOR, BANK_DEPTH } from "../src/lib/sect/clouds.ts";
import { seededRandom } from "../src/lib/sect/travel.ts";
import { foothills } from "../src/lib/sect/foothills.ts";
import { watershed } from "../src/lib/sect/watershed.ts";
import { cloudSurfaces } from "./cloud-terrain.mjs";

const width=512, rows=128, layers=12;
const count=width*rows*layers;
const pad=544, sw=3072+2*pad, sh=384+2*pad;
const pitch=sw*sh;
const dotDepth=(x,y,z)=>-.94397*x+.12187*y+.30671*z;
const dotRight=(x,z)=>.309017*x+.951057*z;
const dotUp=(x,y,z)=>.115903*x+.992546*y-.037662*z;

/**
 * Rasterize along a tilted solar ray. Shear in light space means we can
 * use the very same depth coordinate for all points across the emitter.
 */
function project(tris,dx,dy,buff) {
  const {grid,shifted,indices}=tris;
  for(let k=0,o=0;k<grid.length;k+=3) {
    const d=grid[k+2];
    shifted[o++]=grid[k]+dx*d;
    shifted[o++]=grid[k+1]+dy*d;
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const x=shifted[2*a],y=shifted[2*a+1];
    const u=shifted[2*b],v=shifted[2*b+1];
    const s=shifted[2*c],t=shifted[2*c+1];
    const xmin=Math.max(0,Math.ceil(Math.min(x,u,s))),xmax=Math.min(sw-1,Math.floor(Math.max(x,u,s)));
    const ymin=Math.max(0,Math.ceil(Math.min(y,v,t))),ymax=Math.min(sh-1,Math.floor(Math.max(y,v,t)));
    if(xmax<xmin||ymax<ymin) continue;
    const det=(u-x)*(t-y)-(v-y)*(s-x);
    if(Math.abs(det)<.00001) continue;
    const d=grid[3*a+2],e=grid[3*b+2]-d,f=grid[3*c+2]-d;
    const a0=(t-y)/det,b0=(s-x)/det,a1=(v-y)/det,b1=(u-x)/det;
    for(let row=ymin;row<=ymax;row++) {
      for(let col=xmin;col<=xmax;col++) {
        const m=(col-x)*a0-(row-y)*b0,n=(row-y)*b1-(col-x)*a1;
        if(m<0||n<0||m+n>1) continue;
        const k=col+row*sw;
        buff[k]=Math.max(buff[k],d+e*m+f*n);
      }
    }
  }
}

function section(n,indices,read) {
  const grid=new Float32Array(n*3);
  for(let a=0;a<n;a++) {
    const {x,y,z}=read(a);
    grid[a*3]=dotRight(x,z)+2262+pad;
    grid[a*3+1]=dotUp(x,y,z)+198+pad;
    grid[a*3+2]=dotDepth(x,y,z);
  }
  // A conservative guard band large enough to include the penumbra.
  const filtered=[];
  for(let a=0;a<indices.length;a+=3) {
    const i=indices[a],j=indices[a+1],k=indices[a+2];
    if(Math.min(grid[3*i+1],grid[3*j+1],grid[3*k+1])>sh ||
       Math.max(grid[3*i+1],grid[3*j+1],grid[3*k+1])<0) continue;
    filtered.push(i,j,k);
  }
  return {grid,shifted:new Float32Array(n*2),indices:Uint32Array.from(filtered)};
}

function accumulate(dest,buffer,dx,dy,weight,sample){
  // Two-dimensional strata within a finite receiver. Index by altitude
  // in the low layer. Most of the variation is perpendicular to the sun,
  // so a tall column along the beam needs only a few slices.
  const ox=((sample*.754877666+.25)%1)*6-.5;
  const oy=((sample*.56984029+.75)%1)*3-.5;
  for(let j=0;j<rows;j++) {
    const up=j*3+oy-198;
    for(let k=0;k<layers;k++) {
      const y=BANK_FLOOR+BANK_DEPTH*(k+.5)/layers;
      const d=(y-.992546*up)/.12187;
      const v=Math.round(198+up+pad+dy*d);
      if(v<0||v>=sh)continue;
      const u=Math.round(ox+pad+dx*d);
      if(u<0||u+6*(width-1)>=sw)continue;
      const start=(k*rows+j)*width;
      for(let i=0;i<width;i++) if(buffer[v*sw+i*6+u] < d+1.1) dest[start+i]+=weight;
    }
  }
}

export async function sunlight(root,sun) {
  if(Math.abs(sun.direction[1]-.12187)>1e-5 || Math.abs(sun.direction[0]+.94397)>1e-5)
    throw Error("Recompute the sun basis for this scene");
  const lists=[];
  await cloudSurfaces(root,(v,index)=>lists.push(section(v.length,index,i=>v[i])));
  for (const {positions,indices} of [watershed(seededRandom), foothills(seededRandom)]) {
    lists.push(section(positions.length/3,indices,i=>({
      x:positions[3*i],y:positions[3*i+1],z:positions[3*i+2],
    })));
  }
  const diameter=sun.angleDeg*Math.PI/180;
  const samples=96;
  const buffer=new Float32Array(pitch);
  const visibility=new Float32Array(count);
  // Direct solar disc plus the narrow aureole of forward scattering.
  for(let i=0;i<samples;i++) {
    const angle=i*2.399963229728653;
    const r=.5*diameter*Math.sqrt((i+.5)/samples);
    const widthFactor=i%4===0 ? 3.8 : 1;
    const dx=Math.cos(angle)*r*widthFactor,dy=Math.sin(angle)*r*widthFactor;
    buffer.fill(-1e5);
    for(const list of lists) project(list,dx,dy,buffer);
    accumulate(visibility,buffer,dx,dy,1/samples,i);
  }
  // The bright part of the sky faces the western horizon. Even where
  // the mountains completely hide the sun the top of a cloud receives
  // the forward lobe reflected and scattered from *above* the skyline.
  // Keep these paths separate from the solar disc and the zenith.
  const sky=new Float32Array(count);
  for(let i=0;i<samples;i++) {
    const angle=i*2.399963229728653;
    const r=(i+.5)/samples;
    const dx=Math.cos(angle)*r*.258,dy=-Math.abs(Math.sin(angle))*r*.245;
    buffer.fill(-1e5);
    for(const list of lists) project(list,dx,dy,buffer);
    accumulate(sky,buffer,dx,dy,1/samples,i);
  }
  const field=Buffer.alloc(2*count);
  for(let i=0;i<count;i++) {
    field[2*i]=Math.round(255*visibility[i]);
    field[2*i+1]=Math.round(255*sky[i]);
  }
  return field;
}
