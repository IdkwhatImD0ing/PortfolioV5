/**
 * The wind-shaped pines and broadleaf scrub on the shrine ridge, rendered
 * in two perpendicular views. Original branching geometry, no image inputs.
 * Node 22.18+ with Next's sharp. Optional argument sets the preview output.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

const tile = 128, oversample = 4;
const size = 4 * tile, pixels = Buffer.alloc(size * size * 4);
const TAU = 2 * Math.PI;
const mix = (a, b, t) => a + t * (b - a);
const lerp = (p, q, t) => p.map((x, i) => mix(x, q[i], t));
const add = (p, q) => p.map((x, i) => x + q[i]);
const offset = (p, turn, run, h) => add(p, [Math.cos(turn) * run, h, Math.sin(turn) * run]);
const scale = (v, gain) => v.map(x => x * gain);
const unit = v => scale(v, 1 / Math.hypot(...v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([x,y,z], [u,v,w]) => [y*w-z*v, z*u-x*w, x*v-y*u];
const clamp = u => Math.max(0, Math.min(1, u));

function grow(variant) {
  let seed = 71918621 + 5561 * variant;
  const rand = (min = 0, max = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return mix(min, max, seed / 4294967296);
  };
  const sprig = [];
  const phase = rand(0, TAU);
  const brush = variant >= 5;
  const bark = [.18, .121, .089];
  const foliage = [
    [.185,.278,.104], [.221,.29,.12], [.182,.251,.125], [.17,.259,.103], [.184,.243,.109],
    [.217,.29,.105], [.19,.268,.135], [.23,.308,.122],
  ][variant];
  function rod(p, q, r, tip = r * .74, rgb = bark, leaf = false) {
    sprig.push({ p, q, r, tip, leaf, rgb: scale(rgb, rand(.69,1.21)) });
  }
  function limb(path, base, tip) {
    for (let i = 0; i + 1 < path.length; i++) {
      const taper = k => mix(base, tip, k / (path.length - 1));
      rod(path[i], path[i + 1], taper(i), taper(i + 1));
    }
    return path.at(-1);
  }

  // A pad grows from the elbows of a branch. The tips curve upright and
  // the undersides are interrupted by bare twig tips and spent needles.
  function pad(base, turn, width, depth, rise, density) {
    const c = Math.cos(turn), s = Math.sin(turn);
    const tip = offset(base, turn, .48 * width, rise * .56);
    rod(base, tip, .0037, .0019);
    const count = Math.ceil(density * width * depth * (brush ? 2580 : 3480));
    for (let j = 0; j < count; j++) {
      const t = rand(0,TAU), r = Math.sqrt(rand());
      const dx = r * Math.cos(t) * width;
      const dz = r * Math.sin(t) * depth;
      const dy = rise * (Math.sqrt(1 - r*r) + rand(-.35,.23) + .14 * Math.sin(t*3.3));
      const socket = add(tip, [c*dx-s*dz, dy, s*dx+c*dz]);
      if (j % 3 === 0) {
        const elbow = offset(lerp(base, socket, .54), turn, .011, -.017);
        rod(base, elbow, .0021, .0014);
        rod(elbow, socket, .0014, .00082);
      }
      const light = rand(.64,1.26) * (1 - .24 * r);
      const az = turn + t * .61 + rand(-.37,.52);
      const length = rand(.012,.034);
      const n = brush ? 7 : 12;
      const colour = scale(foliage, light);
      for (let k = 0; k < n; k++) {
        const angle = az + k * 2.4 + rand(-.2,.2);
        const u = length * rand(.32,1.23);
        const end = offset(socket, angle, u, length * rand(brush ? -.58 : -.2, 1.29));
        if (brush) {
          const mid = lerp(socket, end, .54);
          rod(socket, mid, .0013, .0057, colour, true);
          rod(mid, end, .0057, .0016, colour, true);
        } else {
          rod(socket, end, .0021, .00081, colour, true);
        }
      }
    }
  }

  if (brush) {
    const h = variant === 5 ? .58 : variant === 6 ? .87 : .43;
    for (let j = 0; j < 13; j++) {
      const turn = phase + j * 2.39996 + rand(-.41,.42);
      const t = j / 13, span = Math.sqrt(1 - t*t) * rand(.18,.48);
      const tilt = variant === 7 ? .13 + .28 * t : variant === 6 ? -.052 * t : .11 * t;
      const high = t * (.65 + .46 * rand() + .19 * Math.sin(1.83 * turn));
      const foot = offset([0,0,0],turn,.06,0);
      const fork = limb([
        foot, offset(foot,turn+.21,span*.28,h*.071),
        offset(add(foot,[.68*tilt,0,.36*tilt]),turn-.12,span*.64,h*(.083+high*.26)),
        offset(add(foot,[tilt,0,.67*tilt]),turn,span*.93,h*(.079+high*.61)),
      ], .011, .005);
      for (let k = 0; k < 5; k++) {
        const a = turn + (k-2) * .73 + rand(-.38,.37);
        const reach = rand(.064,.162);
        const end = offset(fork, a, reach, rand(.021,.135));
        rod(fork, end, .005, .0025);
        pad(end, a, rand(.068,.138),rand(.056,.136),rand(.052,.136),1.26);
      }
    }
  } else {
    const whorls = [4, 6, 3, 7, 5][variant];
    const lean = [.28,.061,.44,.144,.119][variant];
    const start = [0,0,0], trunk = [start];
    for (let j = 1; j <= 11; j++) {
      const t = j / 11;
      const sway = Math.sin(t * 8.4 + phase) * .047;
      trunk.push(offset(start, phase + sway*6, t * lean + sway + rand(-.019,.019), .91*t));
    }
    limb(trunk, .027, .0075);
    for (let j = 0; j < whorls; j++) {
      const t = j / whorls;
      const foot = trunk[(variant === 2 ? 4 : 2) + Math.round((variant === 2 ? 6.3 : 8.1) * t)];
      const run = (variant === 2 ? .51 : .39 - t * .097) * rand(.72,1.2);
      const turn = phase + (j ? j * 2.39996 + rand(-.31,.31) : variant === 2 ? .3 : 0);
      const droop = rand(-.122,.068);
      const path = [
        foot, offset(foot,turn+.11,run*.15,.016),
        offset(foot,turn-.08,run*.48,droop*.23),
        offset(foot,turn+.02,run*.76,droop),
        offset(foot,turn,run,droop+.039),
      ];
      limb(path, .013 - t*.005, .0038);
      for (let i = 0; i < 8; i++) {
        const fork = path[2+i%3];
        const a = turn + rand(-1.78,1.78);
        const r = rand(.054,.142);
        const end = limb([
          fork, offset(fork,a+rand(-.24,.23),r*.69,-.004),
          offset(fork,a,r,rand(.016,.074)),
        ], .0044, .0019);
        pad(end,a,rand(.072,.126),rand(.056,.121),rand(.038,.072),1.07);
      }
      if (j < whorls - 1 && rand() > .46) {
        const side = turn + rand(2.7,3.64);
        const stub = offset(foot,side,rand(.061,.22),rand(-.096,.024));
        rod(foot, stub, .0071, .0031);
        rod(stub, offset(stub,side+.38,.04,.032), .0033, .0011);
        if (rand() < .56) pad(stub,side,.098,.071,.043,.92);
      }
    }
    for (let j = 0; j < 12; j++) {
      const a = phase + j*2.4;
      const root = trunk[9 + j%3];
      const end = offset(root,a,rand(.042,.205),rand(-.022,.029));
      rod(root,end,.0074,.0033);
      pad(end,a,rand(.083,.156),rand(.081,.147),rand(.046,.081),1.24);
    }
  }
  // Use one scale for both side elevations. A lean must not pull the
  // trunk out of the centre of the cell, as that would separate the roots.
  let width = 0, top = 0;
  for (const { p, q } of sprig) {
    width = Math.max(width, Math.abs(p[0]), Math.abs(p[2]), Math.abs(q[0]), Math.abs(q[2]));
    top = Math.max(top,p[1],q[1]);
  }
  const fit = p => [.5 + .45*p[0]/width, .052 + .895*p[1]/top, .5 + .45*p[2]/width];
  // Screen-space width and centre-line slopes let both cards be sheared
  // through the same trunk. The first eleven pine segments form the leader.
  if (!brush) {
    const [x, y, z] = sprig[10].q;
    console.log("span and lean", [2*width/top,x/y,z/y].map(x => +x.toFixed(2)));
  } else console.log("shrub span", +(2*width/top).toFixed(2));
  for (const segment of sprig) {
    segment.p = fit(segment.p);
    segment.q = fit(segment.q);
  }
  return sprig;
}

function axes(eye) {
  const d = unit(eye), right = unit(cross([0,1,0],d));
  const up = cross(d,right);
  return [right,up,d];
}

// Orthographic tapered capsule rasterizer. Each segment carries the same
// location through all sky probes and both profile cameras.
function project(sprig, eye, n, cover) {
  const [right, up, toEye] = axes(eye);
  const zoom = n * cover;
  const shift = v => n*.5 - (v[0]+v[1]+v[2])*.5*zoom;
  const ox = shift(right), oy = shift(up);
  const depth = new Float32Array(n*n).fill(-Infinity);
  const screen = new Int32Array(n*n).fill(-1);
  const gloss = new Float32Array(n*n);
  for (let i=0;i<sprig.length;i++) {
    const {p,q,r,tip} = sprig[i];
    const x = ox + dot(p,right) * zoom, y = oy + dot(p,up) * zoom, z = dot(p,toEye);
    const dx = ox + dot(q,right)*zoom - x, dy = oy + dot(q,up)*zoom - y;
    const dz = dot(q,toEye) - z;
    const a = Math.max(.48,r*zoom), b = Math.max(.44,tip*zoom), pad = Math.max(a,b);
    const x0 = Math.max(0,Math.floor(Math.min(x,x+dx)-pad)), x1 = Math.min(n,Math.ceil(Math.max(x,x+dx)+pad));
    const y0 = Math.max(0,Math.floor(Math.min(y,y+dy)-pad)), y1 = Math.min(n,Math.ceil(Math.max(y,y+dy)+pad));
    const den = Math.max(.00001,dx*dx + dy*dy);
    for (let sy=y0;sy<y1;sy++) for (let sx=x0;sx<x1;sx++) {
      const t = clamp(((sx+.5-x)*dx+(sy+.5-y)*dy)/den);
      const u = sx+.5-x-dx*t, v = sy+.5-y-dy*t, w = mix(a,b,t);
      const h = w*w-u*u-v*v;
      if (h < 0) continue;
      const k = sy*n+sx, lens = Math.sqrt(h);
      const front = z + t*dz + lens/zoom;
      if (front <= depth[k]) continue;
      depth[k] = front;
      screen[k] = i;
      gloss[k] = (.22*v - .12*u + .15*lens)/w;
    }
  }
  return { screen, depth, gloss, right, up, toEye, ox, oy, zoom };
}

function illuminate(sprig) {
  const n = 256;
  const sky = [[-.7,.73,.46],[.12,.71,-.83],[.91,.43,.22],[-.73,.43,-.3],[.34,.36,.83],[.04,1,.02]];
  for (let i = 0; i < sky.length; i++) {
    const {depth,right,up,toEye,ox,oy,zoom} = project(sprig,sky[i],n,.66);
    for (const s of sprig) {
      const p = s.q;
      const x = Math.floor(ox+dot(p,right)*zoom), y = Math.floor(oy+dot(p,up)*zoom);
      const t = dot(p,toEye) + .022;
      let rays = 0;
      for (let j=-1;j<=1;j++) for(let k=-1;k<=1;k++) if (depth[(y+j)*n+x+k] < t) rays++;
      if (i === 0) s.key = rays/9;
      else s.sky = (s.sky || 0) + rays/45;
    }
  }
  for (const s of sprig) {
    const level = s.leaf ? .17 : .105;
    const sky = level + .69*s.sky;
    s.rgb = s.rgb.map((channel,j) => channel * (sky * [.91,1,1.13][j] + s.key * [1.28,.95,.46][j]));
  }
}

function tileView(sprig, turn, cell) {
  const n = tile*oversample;
  const {screen,gloss} = project(sprig,turn,n,1);
  const x0 = (cell % 4)*tile, y0 = Math.floor(cell/4)*tile;
  const srgb = x => Math.round(255 * clamp(x < .00313 ? 12.92*x : 1.055*x**(1/2.4)-.055));
  for (let y=0;y<tile;y++) for (let x=0;x<tile;x++) {
    let r=0,g=0,b=0,hits=0;
    for (let j=0;j<oversample;j++) for (let i=0;i<oversample;i++) {
      const k=(y*oversample+j)*n+x*oversample+i;
      if (screen[k]<0) continue;
      const rgb = sprig[screen[k]].rgb, gain = .91+gloss[k];
      r += rgb[0]*gain;
      g += rgb[1]*gain;
      b += rgb[2]*gain;
      hits++;
    }
    if (!hits) continue;
    const index=4*((y0+tile-1-y)*size+x0+x);
    pixels[index]=srgb(r/hits);
    pixels[index+1]=srgb(g/hits);
    pixels[index+2]=srgb(b/hits);
    pixels[index+3]=Math.round(255*(hits/(oversample**2))**.69);
  }
}

for (let i=0;i<8;i++) {
  const tree = grow(i);
  console.log("profile",i,tree.length,"segments");
  illuminate(tree);
  tileView(tree,[0,0,1],2*i);
  tileView(tree,[-1,0,0],2*i+1);
}

// Carry colour through transparent texels so a distant mip keeps the tip
// brightness. An alpha of one byte retains WebP's RGB in the guard band.
for (let i=0;i<4;i++) {
  const next = Buffer.from(pixels);
  for (let y=1;y<size-1;y++) for (let x=1;x<size-1;x++) {
    const k=4*(y*size+x);
    if (pixels[k+3]) continue;
    for (const j of [k+4,k-4,k+4*size,k-4*size]) {
      if (!pixels[j+3]) continue;
      next[k]=pixels[j];
      next[k+1]=pixels[j+1];
      next[k+2]=pixels[j+2];
      next[k+3]=1;
      break;
    }
  }
  next.copy(pixels);
}
const out = await sharp(pixels,{raw:{width:size,height:size,channels:4}})
  .webp({quality:86,alphaQuality:91,smartSubsample:true,effort:5}).toBuffer();
const path = process.argv[2] ?? new URL("../public/sect/fx/causeway-crowns.webp",import.meta.url);
writeFileSync(path,out);
console.log(out.length,"bytes","v="+createHash("sha256").update(out).digest("hex").slice(0,12));
