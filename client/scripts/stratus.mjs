/**
 * Volumetric lower cloud deck. Run node client/scripts/stratus.mjs [output].
 * A periodic tile holds extinction and incident sunlight/skylight within
 * the water droplets. A separate fixed field holds terrain occlusion.
 * This lets wind carry a cloud through a stationary mountain's shadow.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { BANK_FLOOR, BANK_CEILING } from "../src/lib/sect/clouds.ts";
import { sunlight } from "./cloud-sun.mjs";

const root = new URL("../public/sect/", import.meta.url);
const dest = process.argv[2] ?? new URL("fx/cloud-sea.bin.gz", root);
const { sun, cloudSea } = JSON.parse(readFileSync(new URL("full/meta.json", root)));
const [sx, sy, sz] = sun.direction;
if (cloudSea.y !== BANK_FLOOR) throw Error("Stratus must meet the floor of this valley");
const terrain = await sunlight(root, sun);
const saturate = n => Math.min(1, Math.max(n, 0));
const mix = (x, y, q) => x + (y - x) * q;
const smooth = t => saturate(t) ** 2 * (3 - 2 * saturate(t));
const q = x => Math.round(saturate(x) * 255);

// The same lobes as the free-standing clouds provide coherent erosion
// at several scales. Horizontal periods must close even after shearing.
const data = gunzipSync(readFileSync(new URL("fx/cloud-banks.bin.gz", root))).subarray(-(64 ** 3));
const at = (x, y, z) => data[(x & 63) | ((y & 63) << 6) | ((z & 63) << 12)];
function noise(x, y, z) {
  const a = 64*x, b = 64*y, c = 64*z;
  const i = Math.floor(a), j = Math.floor(b), k = Math.floor(c);
  const u = a-i, v = b-j, w = c-k;
  const layer = m => mix(mix(at(i,j,m),at(i+1,j,m),u),mix(at(i,j+1,m),at(i+1,j+1,m),u),v);
  return mix(layer(k),layer(k+1),w)/255 - .5;
}

const width = 160, height = 24, side = 1600, top = BANK_CEILING, bottom = BANK_FLOOR;
const plane = width*width, cells = height*plane;
const dx = side/width, dy = (top-bottom)/height;
const field = new Float32Array(cells);
const bytes = Buffer.alloc(4*cells + terrain.length);
let low=0, high=0;
for(let k=0; k<width; ++k) for(let i=0; i<width; ++i) {
  const x=(i+.5)/width, z=(k+.5)/width;
  const flow=noise(x,.64,z);
  // Air spilling over the ridges travels in the prevailing wind. The
  // longest structures follow the front, with shorter, oblique waves
  // where the warm flow entrains pockets of colder valley air.
  const shear=noise(z,x,.406);
  const u=x+.11*flow+.067*shear, v=z+.087*shear-.076*flow;
  const fog=noise(u,.716,v);
  const fall=.56*noise(u+v,.42,v-u)+.44*noise(u+2*v,.76,v-u);
  const roll=Math.sin(2*Math.PI*(u+v+.31*flow+.17*shear));
  const cover=smooth(.42+1.64*flow+1.09*fog+.22*roll);
  const belt=.69*noise(x+z,.52,z-x)+.31*noise(x*2,.198,z*2);
  const cloud=smooth(.4+1.19*fog+1.48*fall+.26*roll+.18*cover);
  const ceiling=-59+24*cover+34*cloud+27*belt+17*fall;
  for(let j=0;j<height;++j) {
    const y=bottom+(j+.5)*dy;
    const puff = noise(2*u,y*.0177+.58,2*v);
    const edge = noise(4*u+v,y*.028+1.37,4*v-u);
    const crest = ceiling+(16+17*cloud)*puff+14*edge;
    const body = smooth((crest-y+10)/22) * (1-smooth((y-21)/9));
    const damp = saturate(.44+.61*puff+.5*edge+.48*cover+.13*cloud);
    const dense = body * damp;
    field[i + k*width + j*plane] = dense;
    if(dense>.16) { low++; if(y>-20)high++; }
  }
}
console.log("Cloud cover", (low/cells).toFixed(4), (high/cells).toFixed(4));

// Bilinear in XZ and linear in height, periodic in both horizontal axes.
const densityAt = (i,k,j) => field[((i+width)%width) + width*((k+width)%width) + plane*j];
function read(x,z,y) {
  if(y>=height-1) return 0;
  const i=Math.floor(x), k=Math.floor(z), j=Math.floor(y);
  const a=x-i,b=z-k,c=y-j;
  const layer = m => mix(mix(densityAt(i,k,m),densityAt(i+1,k,m),a),
    mix(densityAt(i,k+1,m),densityAt(i+1,k+1,m),a),b);
  return mix(layer(j),layer(j+1),c);
}

// Powder at the limb receives both direct light and a much wider,
// multiply-scattered component. Encode both orders and the open sky.
// Premultiply for correct filtering over the last occupied cell.
for(let j=0;j<height;++j) for(let k=0;k<width;++k) for(let i=0;i<width;++i) {
  const o=i+k*width+j*plane, a=field[o];
  if (a < .003) continue;
  let sunPath = 0, overhead=0;
  for(let r=0;r<65;++r) {
    const t=4.5+9*r;
    const above=j+t*sy/dy;
    if(above>=height-1 || sunPath>190) break;
    sunPath += 9*read(i+t*sx/dx,k+t*sz/dx,above);
  }
  for (let m=j+1;m<height;++m) {
    const az = m*2.39996323;
    const r=(m-j)*.24;
    overhead += dy*(.45*densityAt(i,k,m)+.55*read(i+r*Math.sin(az),k+r*Math.cos(az),m));
  }
  bytes[4*o]   = q(a);
  bytes[4*o+1] = q(a * Math.exp(-.099*sunPath));
  bytes[4*o+2] = q(a * Math.exp(-.052*overhead));
  bytes[4*o+3] = q(a * Math.exp(-.021*sunPath));
}

// RG8 direct and forward-scattered paths. Neither includes the local
// cloud's own extinction, so a wind-blown crest can enter the sunlight.
terrain.copy(bytes,4*cells);
const packet=gzipSync(bytes,{level:9});
writeFileSync(dest,packet);
console.log(bytes.length, "raw", packet.length, "gzip", createHash("sha256").update(packet).digest("hex"));
