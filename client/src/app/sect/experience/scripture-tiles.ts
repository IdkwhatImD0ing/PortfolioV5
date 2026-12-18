import { type Knot, type P, tau } from "./footgate-shop";
import {
  bark, bronze, cedar, cover, earth, enamel, lip, patina, shoulder, type Storey,
} from "./scripture-plan";
import type { Timber } from "./scripture-timber";

// Continuous octagonal roof. The tiles follow the radial fan and narrow
// as they approach the centre. The hip has the same lift from either
// adjacent facet. The return at the top of a skirt hides in the neck
// underneath the next balcony.
function ring(s: Storey, t: number, u: number, h = 0): P {
  const a = u*u, wing = a*a*(1-t);
  const near = s.top ? .163 : s.z-.683;
  const z = s.eave-t*(s.eave-near)+.41*wing;
  const y = s.low + (s.crown-s.low)*(s.top ? .24*t+.76*t*t : t*t)
    + (.476*wing+.074*a*(1-t))*(1-t) - .038*Math.sin(t*Math.PI);
  return [z*shoulder*u,y+h,z];
}

// Course from the trough, over the convex cover tile and back. The
// oblique normals give a curved, view-dependent strip of reflected sky.
const high = [[0,0],[.231,.011],[.29,.043],[.371,.081],[.5,.091],
  [.629,.081],[.71,.043],[.769,.011],[1,0]];
const coarse = [high[0],high[2],high[4],high[6],high[8]];

function tiles(w: Timber, s: Storey, n: number, run: number) {
  const cuts = w.low ? coarse:high;
  const m = cuts.length;
  for (let i=0; i<n; i++) {
    const tone = .955+.082*Math.sin(i*74.65-s.k*12.33);
    const len = (s.crown-s.low)*.46+s.eave-(s.top ? .163:s.z-.683);
    for (let j=0; j<=run; j++) {
      const v = j/run;
      for (let k=0; k<m; k++) {
        const [f,h] = cuts[k];
        const u = 2*(i+f)/n-1;
        const p = ring(s,v,u);
        const r = p[2]/s.eave;
        const a = ring(s,v,u-.005), b = ring(s,v,u+.005);
        const l = ring(s,Math.max(0,v-.006),u), q = ring(s,Math.min(1,v+.006),u);
        const before = cuts[k-1] ?? cuts[k], after = cuts[k+1] ?? cuts[k];
        const drop = (k && k<m-1) ? n*(after[1]-before[1])/(2*(after[0]-before[0])):0;
        const dx = b[0]-a[0], dy = b[1]-a[1]+drop*.01*r, dz = b[2]-a[2];
        const tx = q[0]-l[0], ty = q[1]-l[1], tz = q[2]-l[2];
        const jx = dy*tz-dz*ty, jy = dz*tx-dx*tz, jz = dx*ty-dy*tx;
        const age = tone*(.797+2.4*h);
        const id = w.point(p[0],p[1]+h*r,p[2],jx,jy,jz,cover,age,f,v*len/.428+.034*Math.sin(i*1.88));
        if (j && k) w.quad(id-m-1,id-m,id,id-1);
      }
    }
    const u = (i+.5)*2/n-1, [x,y,z] = ring(s,0,u);
    const rad = Math.min(.091,.886*s.eave*shoulder/n);
    const steps = w.low ? 5:8;
    const center = w.point(x,y,z+.069,0,0,1,lip,tone,.5,.5);
    for (let i=0; i<steps; i++) {
      const a = Math.cos(tau*i/steps), b = Math.sin(tau*i/steps);
      const px = x+rad*a, py = y+rad*b;
      const j = w.point(px,py,z-.043,a,b,0,lip,.63,.5+.5*a,.5+.5*b);
      w.point(px,py,z+.064,.29*a,.29*b,1,lip,tone,.5+.48*a,.5+.48*b);
      const k = center+1+2*((i+1)%steps);
      w.quad(j,k,k+1,j+1);
      w.tri(center,j+1,k+1);
    }
    if (!w.low) {
      const l = ring(s,0,u-.795/n,-.097), r = ring(s,0,u+.795/n,-.097);
      const j = w.point(l[0],l[1],l[2]+.018,0,0,1,enamel,.91);
      w.point(r[0],r[1],r[2]+.018,0,0,1,enamel,.91);
      w.point(x,y-.188,z+.006,0,-.31,1,enamel,.82);
      w.tri(j,j+2,j+1);
    }
  }
}

/** The deep edge is three pieces, not just the ends of the tile runs.
 * The outermost rafter tips stand proud of the red support beneath. */
function soffit(w: Timber, s: Storey, n: number) {
  for (let i=0; i<n; i++) {
    const u = i*2/n-1, v = (i+1)*2/n-1;
    const frieze = (a: number, b: number, t: number, r: number, c: typeof enamel) => {
      w.face(ring(s,t,u,a),ring(s,t,v,a),ring(s,r,v,b),ring(s,r,u,b),c,.88,1);
    };
    frieze(-.144,.028,.003,.002,enamel);
    frieze(-.199,-.144,.006,.003,earth);
    frieze(-.217,-.199,.006,.006,bronze);
    frieze(-.262,-.217,.014,.006,cedar);
    const end = s.top ? .325:.808;
    w.face(ring(s,end,u,-.2),ring(s,end,v,-.2),ring(s,.014,v,-.262),ring(s,.014,u,-.262),bark,.59,.81);
    if (w.low && i%2===0) continue;
    const l = u+.238*(v-u), r = v-.238*(v-u);
    const a = ring(s,.022,l,-.332), b = ring(s,.022,r,-.332);
    const c = ring(s,.022,r,-.211), d = ring(s,.022,l,-.211);
    const e = ring(s,.484*end,l,-.326), f = ring(s,.484*end,r,-.326);
    w.face(a,b,c,d,i%2 ? patina:cedar,.98,.75);
    w.face(e,f,b,a,i%2 ? earth:enamel,.71,.89);
    if (w.low) continue;
    const p = ring(s,.484*end,l,-.168), q = ring(s,.484*end,r,-.168);
    w.face(e,a,d,p,bark,.8,.77);
    w.face(b,f,q,c,bark,.8,.77);
  }
}

function hip(w: Timber, s: Storey) {
  const rib: Knot[] = [], seam: Knot[] = [], trim: Knot[] = [];
  const runs = w.low ? 7:13;
  for (let j=runs; j>=0; j--) {
    const t = j/runs;
    const [x,y,z] = ring(s,t,1);
    const r = s.top ? .117-.039*t:.117;
    rib.push([x,y+.078,z,r]);
    seam.push([x,y+.171,z,.052]);
    trim.push([x,y+.015,z,.14]);
  }
  // The crest curls up beyond the end plate. Its thinnest extremity
  // folds under the cut instead of terminating with an open cap.
  const [x,y,z] = ring(s,0,1);
  for (const [d,h,r] of [[.176,.119,.104],[.342,.271,.081],[.423,.437,.046],[.436,.498,.005]]) {
    rib.push([x+d*shoulder,y+h,z+d,r]);
    seam.push([x+d*shoulder,y+h+.82*r,z+d,.387*r]);
    trim.push([x+d*shoulder,y+h-.56*r,z+d,1.1*r]);
  }
  const up: P = [-1,0,shoulder];
  w.sweep(trim,w.low ? 5:8,enamel,.77,up);
  w.sweep(rib,w.low ? 6:10,cover,1.06,up);
  w.sweep(seam,w.low ? 4:7,lip,1.08,up);
}

export function roofs(w: Timber, s: Storey) {
  w.place(0,s.floor);
  const n = Math.ceil(2*shoulder*s.eave/(w.low ? .26:.205));
  const run = (w.low ? 4:6)+(s.top ? 4:0);
  tiles(w,s,n,run);
  soffit(w,s,n);
  hip(w,s);
}
