import type { BufferGeometry } from "three";

const width = 232, height = 254;
const half = width/2;
const clamp = (q: number) => Math.max(0,Math.min(1,q));
const slope = .29;

/** Orthographic depth from the moon. One texel per metre is enough
 * for the hanging shelves. Keep the two hills on different sheets.
 * The retained result is one of the two existing vertex masks. */
export function* highlandShadow(geometry: BufferGeometry) {
  const { position: p, garden: mask } = geometry.attributes;
  const index = geometry.index;
  if (!index || !p || !mask) return;
  const u = new Float32Array(p.count);
  const v = new Float32Array(p.count);
  const d = new Float32Array(p.count);
  const depth = new Float32Array(width*height*2).fill(-127);
  for (let i=0; i<p.count; ++i) {
    if (!(i%2048)) yield;
    const distant = p.getX(i)>115;
    const x = p.getX(i)-(distant ? 195 : 0);
    const z = p.getZ(i)+(distant ? 1649 : 1500);
    const lu = distant ? .3578 : .3827;
    const lv = distant ? .9338 : .9239;
    d[i] = lu*x-lv*z;
    u[i] = half+lv*x+lu*z;
    v[i] = p.getY(i)-190-slope*d[i]+(distant ? height : 0);
  }

  for (let i=0; i<index.count; i+=3) {
    if (!(i%1536)) yield;
    const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2);
    const ax=u[a], ay=v[a], bx=u[b], by=v[b], cx=u[c], cy=v[c];
    const den = (bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    if (Math.abs(den)<1e-5) continue;
    const xl=Math.ceil(Math.min(ax,bx,cx)), xh=Math.floor(Math.max(ax,bx,cx));
    const yl=Math.ceil(Math.min(ay,by,cy)), yh=Math.floor(Math.max(ay,by,cy));
    const du=(cy-ay)/den, dv=(ax-cx)/den, eu=(ay-by)/den, ev=(bx-ax)/den;
    for (let y=yl; y<=yh; ++y) {
      let r=(xl-ax)*du+(y-ay)*dv, s=(xl-ax)*eu+(y-ay)*ev;
      for (let x=xl; x<=xh; ++x, r+=du, s+=eu) {
        if (r<0 || s<0 || r+s>1) continue;
        const k=y*width+x;
        depth[k]=Math.max(depth[k],d[a]+r*(d[b]-d[a])+s*(d[c]-d[a]));
      }
    }
  }

  for (let i=0; i<p.count; ++i) {
    if (!(i%1024)) yield;
    const x = Math.round(u[i]), y = Math.round(v[i]);
    let blocked = 0;
    for (let j=-1; j<=1; ++j) {
      const k = (y+j)*width+x;
      for (let n=-1; n<=1; ++n) {
        const delta = depth[k+n]-d[i]-.92;
        blocked += clamp(.51*delta)*(n===0 ? 2 : 1)*(j===0 ? 2 : 1);
      }
    }
    // The new face ends on the shoulder. A solid core below each
    // pavilion closes the missing back and the holes between ribs.
    const far = v[i]>=height;
    const side = u[i]-half, radius = far ? 9.4 : 38.1;
    const span = radius*radius-side*side;
    const limit = ((far ? 411 : 318.4)-p.getY(i))/slope;
    const reach = Math.sqrt(Math.max(0,span));
    const wall = Math.min(limit,reach-d[i]);
    const solid = clamp(.42*span)*clamp(.48*(limit+reach+d[i]))*clamp(.51*wall);
    mask.setY(i,1-Math.max(solid,blocked/16));
  }
}
