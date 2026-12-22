import { BufferAttribute } from "three";
import { type Knot, type P, type Pigment, Workshop } from "./footgate-shop";
import {
  band, brass, bronze, course, lacquer, lantern, lintel, oak, slate, sleeve, teal, terrace,
} from "./peak-shrine-beds";
import type { Peak } from "./peak-shrine-sites";

/** A swept roof for a distant terrace. The curve is continuous at
 * every hip. Narrow tile courses are filtered in the material. */
function roof(w: Workshop, n: number, high: number, radius: number, centre: number,
              rise: number, lift: number, tile: Pigment) {
  const eave = radius*Math.cos(Math.PI/n), span = Math.tan(Math.PI/n);
  const count = w.low ? 4:8, steps = (w.low ? 2:3)+(centre<.2 ? 2:0);
  const edge = (a: number, b: number, h = 0): P=>{
    const t = a*a, outer = 1-b;
    const z = outer*eave+b*centre+.19*outer*t*t;
    const height = lift*(.33*t+.67*t*t)*outer*outer + rise*(.189*b+.811*b*b);
    return [span*a*z,high+height+h,z];
  };
  for (let j=0; j<=steps; j++) {
    for (let i=0; i<=count; i++) {
      const u = i/count, a = 2*u-1, b = j/steps;
      const p = edge(a,b), r = edge(a+.004,b), q = edge(a,b+.004);
      const x = r[0]-p[0], y = r[1]-p[1], z = r[2]-p[2];
      const l = q[0]-p[0], m = q[1]-p[1], h = q[2]-p[2];
      const v = w.point(...p,y*h-z*m,z*l-x*h,x*m-y*l,tile,1-.17*b,u,b);
      if (i && j) w.quad(v-count-2,v-count-1,v,v-1);
    }
  }
  for (let i=0; i<count; i++) {
    const a = 2*i/count-1, b = 2*(i+1)/count-1;
    w.face(edge(a,0,-.156),edge(b,0,-.156),edge(b,0),edge(a,0),tile,.77,.96);
    if (!w.low) w.face(edge(a,0,-.208),edge(b,0,-.208),edge(b,0,-.156),edge(a,0,-.156),brass,.84);
    w.face(edge(a,.621,-.24),edge(b,.621,-.24),edge(b,0,-.211),edge(a,0,-.211),oak,.47,.79);
  }
  if (!w.low) {
    const path: Knot[] = [];
    for (let j=steps; j>=0; j--) path.push([...edge(1,j/steps,.071),.106]);
    const [x,y,z] = edge(1,0);
    path.push([x+.128*span,y+.119,z+.128,.093],[x+.252*span,y+.237,z+.252,.071],
      [x+.306*span,y+.369,z+.306,.012]);
    w.sweep(path,5,tile,1.13,[1,0,-span]);
  }
}

function bay(w: Workshop, n: number, r: number, base: number, high: number, open: boolean) {
  const x = r*Math.sin(Math.PI/n), ap = r*Math.cos(Math.PI/n);
  const h = high-base;
  if (!open) {
    const d = ap-.097;
    const y = base-.176, width = d*Math.tan(Math.PI/n);
    const bottom = base+.127*h, top = high-.717;
    w.face([-width,y,d],[width,y,d],[width,high,d],[-width,high,d],lintel,.82,.49);
    const frame = x*.653;
    w.face([-frame,bottom,ap],[frame,bottom,ap],[frame,top,ap],[-frame,top,ap],sleeve,.78,.57);
    if (!w.low) {
      for (const v of [bottom,top]) w.block(0,v,ap,.15+2*frame,.102,.144,oak,.69);
      w.block(0,.5*(bottom+top),ap+.029,.068,top-bottom,.122,oak,.75);
    }
  } else {
    w.block(0,base+.488,ap,x*2,.144,.207,oak,.76);
    if (!w.low) w.block(0,base+.223,ap,x*1.97,.311,.112,lintel,.69);
  }
  const length = high-base;
  const rad = r*.082;
  w.turn(x,base,ap,[[rad,-.041,.74],[rad,.48*length,1.08],[.924*rad,length-.238,.64]],
    w.low ? 5:8,lacquer);
  if (!w.low) w.turn(x,base,ap,[[1.31*rad,0],[1.31*rad,.191],[rad,.253]],7,course);
  band(w,n,ap+.176,high-.599,.331,lintel,.809,.576,true);
  if (!w.low) {
    band(w,n,ap+.219,high-.494,.074,bronze,.88,.167);
    w.block(0,high-.251,ap+.414,.511,.188,.727,oak,.63);
    w.block(x,high-.331,ap+.17,.458,.442,.721,lintel,.69);
    w.block(x,high-.131,ap+.124,.661,.201,.975,oak,.63);
  }
}

function lamp(w: Workshop, n: number, d: number, x: number, y: number, z: number) {
  const u = d*x;
  w.turn(u,y,z,[[.03,-.561],[.03,.228]],4,bronze);
  w.turn(u,y,z,[[.32,-1.383],[.535,-1.237],[.587,-.977],[.52,-.75],[.31,-.584]],n,lantern);
  w.turn(u,y,z,[[0,-1.58],[.24,-1.51],[.38,-1.378]],n,bronze);
  w.turn(u,y,z,[[.348,-.616],[.377,-.536],[.244,-.427],[0,-.391]],n,bronze);
  if (!w.low) w.turn(u,y,z,[[0,-2.48],[.096,-2.48],[.018,-1.856],[.049,-1.515]],6,lacquer);
}

function spire(w: Workshop, z: number, tall: boolean) {
  const h = tall ? 3.32:1.94, n = w.low ? 7:11;
  w.turn(0,z,0,[[.449,-.391],[.563,-.062],[.609,.066],[.314,.27],[.104,h*.83],[.209,h*.87],[0,h]],n,brass);
  const discs = tall ? 5:2;
  for (let i=0; i<discs; i++) {
    const r = .558-i*.058;
    const y = z+.471+.373*i;
    w.turn(0,y,0,[[.17,-.107],[r,-.037],[r,.06],[.163,.169]],n,bronze);
  }
}

export function* buildPeak(peak: Peak, low: boolean) {
  const {sides:n, tiers, green} = peak;
  const pagoda = tiers>2;
  const wall = peak.tall ? 1:0;
  const vertices = low ? 1500+680*tiers+400*wall:3250+3200*tiers+1640*wall;
  const triangles = low ? 1170+505*tiers+180*wall:2520+2480*tiers+1200*wall;
  const w = new Workshop(low,vertices,triangles);
  terrace(w,peak);
  yield;
  const tile = green ? teal:slate;
  let base = pagoda ? .9:.7;
  for (let k=0; k<tiers; k++) {
    const radius = pagoda ? 2.7*(1-.1*k):k ? 2.1:3;
    const high = base+(pagoda ? (k ? 2.4:3):k ? 1:3.75);
    const last = k===tiers-1;
    const eave = pagoda ? (last ? 1.68:1.6)*radius:k ? 3.36:4.65;
    const throat = pagoda ? radius-.27:2.1;
    const rise = last ? (pagoda ? .76:.61)*eave:(eave-throat)*.45;
    const lift = pagoda ? .531:k ? .487:.65;
    for (let j=0; j<n; j++) {
      w.place(0,0,0,j*Math.PI*2/n);
      bay(w,n,radius,base,high,!pagoda && !k);
      roof(w,n,high,eave,last ? .164:throat*Math.cos(Math.PI/n),rise,lift,tile);
    }
    if (!k) {
      w.place();
      const r = eave*.9;
      const y = high+(pagoda ? .2025:.27);
      for (const sign of [-1,1]) lamp(w,low ? 6:10,sign,r*Math.sin(Math.PI/n),y,r*Math.cos(Math.PI/n));
    }
    base = high+rise;
    yield;
  }
  w.place();
  spire(w,base,pagoda);
  const g = w.finish();
  const art = g.attributes.inlay;
  const metric = new Uint8Array(4*art.count);
  for (let i=0; i<art.count; i++) {
    metric[4*i] = Math.round(255*art.getX(i));
    metric[4*i+1] = Math.round(255*art.getY(i));
    metric[4*i+2] = art.getZ(i);
    metric[4*i+3] = Math.round(190*art.getW(i));
  }
  g.setAttribute("inlay",new BufferAttribute(metric,4));
  return g;
}
