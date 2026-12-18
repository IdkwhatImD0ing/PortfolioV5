import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type Mesh, RedFormat } from "three";

// The dragon is a set of overlapping cyan strips stood 8 mm proud of the
// curved flat in gate._w_dao. Project the real contour, including the iron
// eye, once. Distances are signed, positive inside the inlay, in tenths of
// a pixel. One R8 chart serves the groove in the metal and the stone inset.
const width = 192, height = 576, density = 96;
const left = -.625, bottom = 2.84375;
const c = Math.cos(Math.PI/15), s = Math.sin(Math.PI/15);

// A signed chamfer transform, in place. The top bit never changes, so
// both sweeps locate the same stroke edges without a second mask. The
// chart margin is wider than the 12.7 pixel range on each side.
function distanceMap(d: Uint8Array) {
  const end = d.length-width-1;
  for (let sign=1; sign>=-1; sign-=2) {
    const start=sign>0 ? width+1 : end-1;
    const stop=sign>0 ? end : width;
    const step=sign*width;
    for (let i=start; i!==stop; i+=sign) {
      const a=d[i],b=d[i-sign],c=d[i-step];
      const flip=(a^b)|(a^c)|(a^d[i+step])|(a^d[i+sign]);
      const side=a>=128 ? 1 : -1;
      const distance=(flip&128) ? 5 : Math.min(Math.abs(a-128),
        Math.min(Math.abs(b-128),Math.abs(c-128))+10,
        Math.min(Math.abs(d[i-step-1]-128),Math.abs(d[i-step+1]-128))+14);
      d[i]=128+side*distance;
    }
  }
  return d;
}

/** Call only after validating the quantised gate primitives and frame. */
export function dragonCut(mesh: Mesh) {
  const p = mesh.geometry.attributes.position, index = mesh.geometry.index!.array;
  const m = mesh.matrixWorld.elements;
  const mask = new Uint8Array(width*height).fill(1);
  const points=p.array;
  const ux=c*m[0]*density/32767, uz=s*m[10]*density/32767, uy=m[5]*density/32767;
  const x0=(-16*c-left)*density-.5,y0=(m[13]-40-bottom)*density-.5;
  const xy = new Float32Array(2*p.count);
  for (let i=0; i<p.count; i++) {
    xy[2*i] = x0+ux*points[4*i]+uz*points[4*i+2];
    xy[2*i+1] = y0+uy*points[4*i+1];
  }
  for (let i=0; i<index.length; i+=3) {
    const a = 2*index[i], b = 2*index[i+1], d = 2*index[i+2];
    // The western sword also has a luminous ridge and gems.
    if (xy[a]<0) continue;
    const ax=xy[a], ay=xy[a+1], bx=xy[b], by=xy[b+1], dx=xy[d], dy=xy[d+1];
    if ((bx-ax)*(dy-ay) <= (by-ay)*(dx-ax)) continue;
    const top = Math.max(ay,by,dy);
    for (let y=Math.ceil(Math.min(ay,by,dy)); y<top; y++) {
      const u = (ay>y)!==(by>y) ? ax+(bx-ax)*(y-ay)/(by-ay) : ax+(dx-ax)*(y-ay)/(dy-ay);
      const v = (by>y)!==(dy>y) ? bx+(dx-bx)*(y-by)/(dy-by) : ax+(dx-ax)*(y-ay)/(dy-ay);
      mask.fill(255,y*width+Math.ceil(Math.min(u,v)),y*width+Math.ceil(Math.max(u,v)));
    }
  }
  const tex = new DataTexture(distanceMap(mask),width,height,RedFormat);
  tex.name = "gate.dragon.inlay";
  tex.generateMipmaps = true;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export const INLAY = /* glsl */ `
uniform sampler2D tBladeCut;
vec3 bladeCut(vec2 q, float footprint) {
  vec2 size = vec2(${width}.,${height}.);
  vec2 uv = (q - vec2(${left},${bottom})) * ${density}. / size;
  float lod = clamp(log2(max(1.,footprint*${density}.*.55)),.0,1.65);
  float stepSize = exp2(lod);
  vec2 duv = stepSize/size;
  float edge = textureLod(tBladeCut,uv,lod).r;
  vec2 slope = vec2(
    textureLod(tBladeCut,uv+vec2(duv.x,.0),lod).r - textureLod(tBladeCut,uv-vec2(duv.x,.0),lod).r,
    textureLod(tBladeCut,uv+vec2(.0,duv.y),lod).r - textureLod(tBladeCut,uv-vec2(.0,duv.y),lod).r);
  return vec3(slope * (12.75/stepSize), (edge*255.-128.)/${density*10}.);
}
`;
