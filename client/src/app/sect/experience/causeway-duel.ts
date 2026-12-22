import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, RedFormat, type Object3D,
} from "three";
import data from "@/lib/sect/causeway-duel.json";
import { ARENA_HANGS } from "@/lib/sect/idle";
import { bannerCoordinates, EMBROIDERY_FRAGMENT, EMBROIDERY_VERTEX } from "./banner-cloth";
import type { CausewayBackdrop } from "./causeway-rims";
import { finishScan } from "./finish-maps";
import { prepareBakedMaterial } from "./materials";

const { revision, area, drop, glyphs, blade } = data;
const turn = 2*Math.PI;
type RGB = readonly [number,number,number];

function glyphMap() {
  const { size, runs }=glyphs;
  const pixels=new Uint8Array(size*size);
  const raw=atob(runs);
  let cursor=0, start=0, value=0;
  while (cursor<raw.length) {
    let n=0, shift=0, c;
    do {
      c=raw.charCodeAt(cursor++);
      n|=(c&127)<<shift;
      shift+=7;
    } while (c>=128);
    if (value) pixels.fill(255,start,start+n);
    start+=n;
    value^=1;
  }
  const map=new DataTexture(pixels,size,size,RedFormat);
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}

/** Reuse the original stone and fan embroidery without opening either of
 * the full-resolution arena packs. One draw and a single channel texture
 * belong to this stand-in. The detailed court takes over as a unit. */
function courtyard() {
  const mat=new MeshBasicMaterial({
    name:"sect.causeway.duel", side:DoubleSide, vertexColors:true, map:glyphMap(),
  });
  prepareBakedMaterial(mat);
  const key=mat.customProgramCacheKey(), prior=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>key+"|vista";
  mat.onBeforeCompile=(shader,renderer)=>{
    prior.call(mat,shader,renderer);
    Object.assign(shader.uniforms,finishScan("stone"));
    const vary="varying vec4 vSectBrocade;\nvarying vec3 vCourtLocal;\n";
    shader.vertexShader=vary+"attribute vec4 sectBrocade;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvCourtLocal=position+vec3(35.,-120.,485.);\n"+EMBROIDERY_VERTEX,
    );
    shader.fragmentShader=vary+shader.fragmentShader
      .replace("void main() {",COURT+"\nvoid main() {")
      .replace("#include <map_fragment>","")
      .replace("#include <color_fragment>", "#include <color_fragment>\n"+ACROSS);
  };
  return mat;
}

const COURT=/* glsl */ `
uniform sampler2D tFinishScan;
uniform float uFinishScan;
float paveLine(float d, float halfWidth, float fw) {
  return clamp(.5+(halfWidth-abs(d))/fw,.0,1.)*min(1.,2.*halfWidth/fw);
}
float paveTone(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec3 practiceCircle(vec2 plane) {
  vec2 q=vec2(plane.x-plane.y,-plane.x-plane.y)*.70710678;
  float r=length(q);
  float fw=max(.008,.61*length(fwidth(q)));
  vec3 stone=uFinishScan*(texture2D(tFinishScan,plane*.193).rgb-.5);
  float writing=texture2D(map,plane/56.+.5).r;
  float angle=atan(q.y,q.x+.00001);
  float turn=(angle+3.14159265)*.159154943;
  float ring=floor((r-14.29)/1.065);
  float n=r<13.8?32.:r<26.?64.+8.*floor(max(.0,ring)/3.):96.;
  float t=turn*n+.5*mod(ring,2.);
  float g=(fract((r-14.29)/1.065+.5)-.5)*1.065;
  float p=(fract(t+.5)-.5)*r*6.283185/n;
  float joint=max(paveLine(g,.047,fw),paveLine(p,.031,fw));
  float tone=paveTone(vec2(ring,floor(t)));
  float grain=clamp(.7*stone.g+1.3*stone.r,-.56,.54);
  vec3 color=vec3(.255,.269,.301)*(.84+.24*tone+grain);
  color*=1.-.53*joint;
  if (r<7.42) {
    float h=q.y>=0.?1.:-1.;
    float arc=length(q-vec2(.0,3.7*h));
    float fish=q.x*h<.0?h*3.7:h*(3.7-arc);
    float disk=arc-1.184;
    if(disk<.0)fish=-fish;
    if(abs(disk)<fw)fish=h*disk;
    color=mix(vec3(.523,.516,.498),vec3(.017,.021,.024),smoothstep(-fw,fw,fish));
    float rim=min(min(abs(arc-3.7)+(q.x*h<.0?18.:.0),abs(disk)),abs(r-7.37));
    color=mix(color,vec3(.496,.246,.071),paveLine(rim,.061,fw));
    color*=1.+grain*.42;
  } else if (r<13.8) {
    bool plate=r<8.21||r>13.2;
    color=plate?vec3(.137,.081,.052):vec3(.032,.056,.064);
    color*=.93+grain*.71+.18*tone-.57*paveLine(p,.031,fw);
    float edge=min(min(abs(r-8.17),abs(r-7.64)),min(abs(r-13.31),abs(r-13.67)));
    color+=vec3(.271,.14,.053)*paveLine(edge,.036,fw);
    vec2 d=vec2(max(abs(q.x),abs(q.y))-10.601,min(abs(q.x),abs(q.y)));
    float seat=max(abs(d.x)-.97,d.y-1.42);
    color+=vec3(.36,.185,.043)*paveLine(seat,.048,fw);
    color+=writing*(seat<0.?vec3(2.,1.23,.46):vec3(.087,.67,.521));
  } else if (r>26.38&&r<27.85) {
    color=vec3(.041,.034,.027)*(.94+grain);
    color+=writing*vec3(1.97,1.043,.47);
  } else if (r>30.) {
    color*=.45;
    color*=.88+.12*cos(41.*angle)*cos(5.*r);
  } else if (r<14.29||abs(r-26.19)<.205||r>29.48||abs(r-27.98)<.22) {
    color*=vec3(.74,.68,.61);
  }
  return color;
}
`;
const ACROSS=/* glsl */ `
  if (vSectBrocade.w<-.5) {
    diffuseColor.rgb=practiceCircle(vCourtLocal.xz);
  } else {
    diffuseColor.rgb=pow(diffuseColor.rgb,vec3(2.17));
    if(vSectBrocade.w>.5) {
      ${EMBROIDERY_FRAGMENT}
      diffuseColor.rgb*=vec3(.65,.68,.73);
    }
  }
`;

/** Local geometry is already posed. The emissive cracks are separate
 * inserts in the sword. Preserve them through the atmospheric grade. */
export function* distantArena(root:Object3D, backdrop:CausewayBackdrop) {
  if (backdrop.rev?.["backdrop.glb.gz"]!==revision || backdrop.rev?.["arena.glb.gz"]!==area) return;
  const active=backdrop.proxies.get("arena");
  if (!active) return;
  const source=drop.map(({ mesh })=>active.find(m=>m.name.replaceAll(".","")===mesh)?.geometry.index);
  if(source.some((index,i)=>index?.count!==drop[i].length)) return;
  yield;
  const raw=atob(blade.points), ix=atob(blade.index);
  const n=raw.length/9, capacity=n+6_670;
  const position=new Float32Array(capacity*3), colour=new Uint8Array(capacity*3);
  const indices=new Uint16Array(blade.count+6*(capacity-n)), brocade=new Int16Array(capacity*4);
  const read=(i:number)=>(raw.charCodeAt(i)<<16 | raw.charCodeAt(i+1)<<24)>>16;
  for(let i=0;i<n;i++) {
    if(!(i&1023)) yield;
    position[3*i]=read(9*i)/512-35;
    position[3*i+1]=read(9*i+2)/512+120;
    position[3*i+2]=read(9*i+4)/512-485;
    for(let j=0;j<3;j++) colour[3*i+j]=raw.charCodeAt(9*i+6+j);
  }
  let cursor=0,last=0;
  for (let i=0;i<blade.count;i++) {
    let q=ix.charCodeAt(cursor++);
    if (q>=128) q=(q&127) | ix.charCodeAt(cursor++)<<7;
    last+=(q>>1)^-(q&1);
    indices[i]=last;
  }
  let count=n, k=blade.count;
  function put(x:number,y:number,z:number,color:RGB,light=1) {
    const j=count++;
    position[3*j]=x;
    position[3*j+1]=y;
    position[3*j+2]=z;
    for(let c=0;c<3;c++) colour[3*j+c]=Math.min(255,Math.round(color[c]*light));
    return j;
  }
  function face(a:number,b:number,c:number) {
    indices[k++]=a; indices[k++]=b; indices[k++]=c;
  }
  function strip(a:number,b:number,c:number,d:number) {
    face(a,b,c); face(a,c,d);
  }
  yield;
  // Raised fish, bronze lip and annular paving over the original
  // foundation. The old floor's faceted edge remains below the new rim.
  const sides=144, white:RGB=[255,255,255];
  const centre=put(-35,120.36,-485,white);
  const profile=[[7.42,.36],[8.19,.327],[8.29,.159],[8.64,.081],[13.84,.081],[29.99,.081],[30.35,-.18],[30.44,-.289],[34.03,-.289],[34.03,-.48]];
  for (const [r,h] of profile) {
    const start=count;
    for(let i=0;i<sides;i++) {
      const t=turn*i/sides;
      const a=put(-35+r*Math.cos(t),120+h,-485+r*Math.sin(t),white);
      const b=start+(i+1)%sides;
      if (start===centre+1) face(centre,a,b);
      else strip(a,b,b-sides,a-sides);
    }
  }
  for(let i=centre;i<count;i++) brocade[4*i+3]=-1;

  const red:RGB=[93,39,28], gold:RGB=[189,140,70], dark:RGB=[56,54,60];
  const cloth:RGB=[106,75,52];
  for (const [i,hang] of ARENA_HANGS.entries()) {
    if (i%5===0) yield;
    const { hook:[x,y,z], out:[u,v], width, length, phase=0 }=hang;
    const arm=.75+.6*width;
    const pin=(a:number,h:number,b:number,rgb:RGB,gain=1)=>put(x+u*a-v*b,h,z+v*a+u*b,rgb,gain);
    const ring=(h:number,r:number,rgb:RGB,first=false)=>{
      for(let j=0;j<6;j++) {
        const t=j*turn/6;
        const a=pin(r*Math.cos(t)-arm,h,r*Math.sin(t),rgb,.8+.23*Math.cos(t+phase));
        const b=j===5?a-5:a+1;
        if (!first) strip(a,b,b-6,a-6);
      }
    };
    ring(119.598,.361,dark,true); ring(119.94,.294,dark);
    ring(120.21,.144,gold); ring(120.31,.084,red);
    ring(y+.019,.071,red); ring(y+.081,.13,gold);
    ring(y+.36,.081,gold); ring(y+.711,.006,gold);
    const line=(a:number,h:number,b:number,t:number,r:number)=>{
      const j=pin(a,h-r,0,gold);
      pin(a,h+r,0,gold); pin(b,t+r,0,gold); pin(b,t-r,0,gold);
      strip(j,j+1,j+2,j+3);
      const m=pin(a,h,-r,gold);
      pin(a,h,r,gold);pin(b,t,r,gold);pin(b,t,-r,gold);
      strip(m,m+1,m+2,m+3);
    };
    line(-arm,y,0,y,.047);
    line(-arm,y-.76,-arm+.72,y,.031);
    line(-.782,y-.56,.782,y-.56,.031);

    const start=count, drop=length-.77;
    const clothPoint=(a:number,h:number)=>{
      const t=h/length;
      const depth=t*(.11*Math.sin(t*12+phase)+.068*Math.sin(a*6+.7*phase)+.162*Math.sin(phase));
      return pin(a+.197*t*t,y-h+.01*length*t*t,depth,cloth);
    };
    const top=clothPoint(0,0);
    for(let j=0;j<7;j++) {
      for(let q=0;q<=6;q++) {
        const a=clothPoint((q-3)*width/6,.56+(drop-.56)*j/6);
        if(q) {
          if(!j) face(top,a-1,a);
          else strip(a-8,a-7,a,a-1);
        }
      }
    }
    const tails=count-7;
    for(let j=0;j<3;j++) {
      const a=clothPoint((j-1)*width/3,length-.047);
      face(tails+2*j,tails+2*j+1,a);
      face(tails+2*j+1,tails+2*j+2,a);
    }
    const patch=bannerCoordinates(position.subarray(3*start,3*count),[hang]);
    brocade.set(patch.array,4*start);
  }
  if (count>capacity||k>indices.length) return;
  yield;

  const geo=new BufferGeometry();
  geo.setAttribute("position",new BufferAttribute(position.slice(0,count*3),3));
  geo.setAttribute("color",new BufferAttribute(colour.slice(0,count*3),3,true));
  geo.setAttribute("sectBrocade",new BufferAttribute(brocade.slice(0,count*4),4));
  geo.setIndex(new BufferAttribute(indices.slice(0,k),1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const mesh=new Mesh(geo,courtyard());
  mesh.name="sect.causeway.duel";
  mesh.userData.proxyOf="arena";
  mesh.matrixAutoUpdate=false;
  for(const [i,{ranges}] of drop.entries()) {
    const index=source[i]!;
    for(let j=0;j<ranges.length;j+=2) index.array.fill(0,ranges[j],ranges[j+1]);
    index.needsUpdate=true;
  }
  active.push(mesh);
  root.add(mesh);
}
