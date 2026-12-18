import { BufferAttribute, type BufferGeometry } from "three";

// Extra windings and chased borders share the original quantised metal
// primitive. The index prefix, glyph contours, UVs and selection stay put.
// Local axes are right, up, out from each weapon. All measures in metres.
type V = [number,number,number];
type Curve = (t: number) => V;
const c = Math.cos(Math.PI/15), s = Math.sin(Math.PI/15), tau = Math.PI*2;
const quant = 18.873859405517578/32767;
const section = [4,5,6].map(n=>Array.from({length:n},(_,k)=>[Math.cos(k*tau/n),Math.sin(k*tau/n)]));
const extraVertices=11462, extraTriangles=22014;
const gilded = 1, bronze = 2, blue = 3, scarlet = 4, tassel = 5, obsidian = 6;

function unit(x: number,y: number,z: number): V {
  const n = 1/Math.sqrt(x*x+y*y+z*z);
  return [x*n,y*n,z*n];
}

function arc(a: V,b: V,d: V): Curve {
  return t=>{
    const l=1-t;
    return [
      l*l*a[0]+2*l*t*b[0]+t*t*d[0],
      l*l*a[1]+2*l*t*b[1]+t*t*d[1],
      l*l*a[2]+2*l*t*b[2]+t*t*d[2],
    ];
  };
}

class Fittings {
  side = -1;
  count: number;
  end: number;
  readonly pos: Int16Array;
  readonly finish: Int8Array;
  readonly index: Uint16Array;
  readonly start: number;
  constructor(g: BufferGeometry) {
    const p = g.attributes.position, a = g.index!.array;
    this.count = this.start = p.count;
    this.end = a.length;
    this.pos = new Int16Array((p.count+extraVertices)*3);
    this.finish = new Int8Array((p.count+extraVertices)*4);
    this.index = new Uint16Array(a.length+3*extraTriangles);
    this.index.set(a);
    // Meshopt pads VEC3 to four shorts. Pack the three components
    // unchanged and let Three reclaim the old interleaved buffer.
    this.pack(p.array);
  }
  // The wing guard and cloud collar are pillow extrusions. Their outer
  // walls turn continuously, then break sharply into a 70/50 mm bevel.
  // Reconstruct only the outer rail normals across the UV seams, before
  // appending hardware. A negative finish marks the entire extrusion.
  private pack(positions: ArrayLike<number>) {
    const p=this.pos, f=this.finish, ix=this.index;
    const key=(i:number)=>p[3*i]*4294967296+p[3*i+1]*65536+p[3*i+2];
    const smooth=new Map<number,V>();
    const rails:number[]=[];
    for (let i=0; i<this.start; i++) {
      p[3*i] = positions[4*i];
      p[3*i+1] = positions[4*i+1];
      p[3*i+2] = positions[4*i+2];
      const h=quant*p[i*3+1]+7.79999923706055;
      if (h<10.298 || h>11.901) continue;
      const side=Math.sign(p[3*i]), dao=side===1;
      if (dao ? h>11.301 : h<10.83) continue;
      const z=c*quant*p[3*i+2]-s*side*(quant*p[3*i]-side*16);
      const rail=Math.abs(Math.abs(z)-(dao?.24:.22))<.00061;
      if (!rail && Math.abs(Math.abs(z)-(dao?.29:.30))>.00061) continue;
      f[4*i+3]=-1;
      if (rail) {
        f[4*i+2]=Math.sign(z);
        rails.push(i);
      }
    }
    // Each wall triangle has exactly one edge on a rail. Its winding
    // reverses on the back. Count the edge once at either endpoint.
    for (let j=0; j<this.end; j+=3) {
      if (!(f[4*ix[j]+2] && f[4*ix[j+1]+2] && f[4*ix[j+2]+2])) continue;
      for (let k=0; k<3; k++) {
        const a=ix[j+k], b=ix[j+(k+1)%3], sign=f[4*a+2];
        if (sign!==f[4*b+2]) continue;
        const y=p[3*b+1]-p[3*a+1];
        const x=c*(p[3*b]-p[3*a])+s*Math.sign(p[3*a])*(p[3*b+2]-p[3*a+2]);
        const scale=sign/Math.hypot(x,y);
        for (const i of [a,b]) {
          const id=key(i), n=smooth.get(id) ?? [0,0,0];
          n[0]-=y*scale;
          n[1]+=x*scale;
          smooth.set(id,n);
        }
      }
    }
    for (const i of rails) {
      const [x,y]=smooth.get(key(i))!;
      const r=127/Math.hypot(x,y);
      f[4*i]=Math.round(x*r);
      f[4*i+1]=Math.round(y*r);
      f[4*i+2]=0;
    }
  }
  vertex(x: number,y: number,z: number,nx: number,ny: number,nz: number,material: number) {
    const i = this.count++, side = this.side, k = 1/quant;
    this.pos[i*3] = Math.round(k*(16*side + c*x - side*s*z));
    this.pos[i*3+1] = Math.round(k*(y-7.79999923706055));
    this.pos[i*3+2] = Math.round(k*(s*side*x + c*z));
    this.finish[i*4] = Math.round(nx*127);
    this.finish[i*4+1] = Math.round(ny*127);
    this.finish[i*4+2] = Math.round(nz*127);
    this.finish[i*4+3] = material;
  }
  // Sweep small round wires, with elliptical centre lines on the
  // ferrules. Use the transverse section normal at the joined seam.
  thread(curve: Curve, n: number, r: number, material: number, axis=2, segments: 4|5|6=5, loop=false) {
    const start = this.count;
    const ring=section[segments-4];
    for (let j=0; j<=(loop ? n-1 : n); j++) {
      const t=j/n, end = loop ? 1 : .28+.72*Math.min(1,j,n-j);
      const p = curve(t), a = curve(t-.001), b = curve(t+.001);
      const [x,y,z] = unit(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
      const [u,v,w] = axis===2 ? unit(-y,x,0) : axis===1 ? unit(z,0,-x) : unit(0,-z,y);
      const m = y*w-z*v, o = z*u-x*w, l = x*v-y*u;
      for (let k=0; k<segments; k++) {
        const ca=ring[k][0],sa=ring[k][1];
        const nx=ca*u+sa*m, ny=ca*v+sa*o, nz=ca*w+sa*l;
        const radius = r*end;
        this.vertex(p[0]+radius*nx,p[1]+radius*ny,p[2]+radius*nz,nx,ny,nz,material);
      }
    }
    for (let j=0; j<n; j++) {
      const a = start+j*segments, b = j+1===n && loop ? start : a+segments;
      for (let k=0; k<segments; k++) {
        const l=(k+1)%segments;
        this.index[this.end++]=a+k;
        this.index[this.end++]=a+l;
        this.index[this.end++]=b+l;
        this.index[this.end++]=a+k;
        this.index[this.end++]=b+l;
        this.index[this.end++]=b+k;
      }
    }
  }
  bezel(x: number,y: number,z: number,w: number,h: number,r: number,tone: number,n=22) {
    this.thread(t=>[x+w*Math.cos(tau*t),y+h*Math.sin(tau*t),z],n,r,tone,2,6,true);
  }
  hoop(x: number,y: number,z: number,w: number,h: number,r: number,tone: number,n=24) {
    this.thread(t=>[x+w*Math.sin(tau*t),y,z+h*Math.cos(tau*t)],n,r,tone,1,6,true);
  }
  // Polished black stones. Bury the edge of each ellipsoid under the
  // gilt lip and reverse the azimuth on the rear face of the guard.
  eye(x: number,y: number,z: number,w: number,h: number,depth: number,n: number) {
    const start=this.count, face=Math.sign(z);
    for (let j=0; j<3; j++) {
      const r=Math.cos(j*tau/12), b=face*Math.sin(j*tau/12);
      for (let i=0; i<n; i++) {
        const a=face*i*tau/n, u=r*Math.cos(a), v=r*Math.sin(a);
        const [nx,ny,nz]=unit(u/w,v/h,b/depth);
        this.vertex(x+w*u,y+h*v,z+b*depth,nx,ny,nz,obsidian);
      }
    }
    this.vertex(x,y,z+face*depth,0,0,face,obsidian);
    for (let i=0; i<n; i++) {
      const a=start+i, b=start+(i+1)%n;
      this.index.set([
        a,b,b+n, a,b+n,a+n, a+n,b+n,b+2*n, a+n,b+2*n,a+2*n, a+2*n,b+2*n,start+3*n,
      ],this.end);
      this.end+=15;
    }
  }
  // Inlaid wing feathers sweeping out from the two original cabochons.
  // The raised wire returns into the face of the guard at both ends.
  wings() {
    for (const face of [-1,1]) {
      const z = face*.309;
      this.bezel(0,11.48,z,.206,.202,.032,gilded,28);
      this.bezel(0,11.48,z,.281,.263,.016,bronze,30);
      this.bezel(0,15,face*.352,.149,.151,.022,gilded);
      this.bezel(0,15,face*.332,.225,.225,.025,bronze);
      for (const d of [-1,1]) {
        this.thread(arc([d*.216,11.69,z],[d*.974,11.86,z],[d*1.39,11.09,z]),18,.026,gilded);
        this.thread(arc([d*.773,11.399,z],[d*1.239,11.34,z],[d*1.391,10.964,z]),12,.021,bronze);
        this.thread(arc([d*.274,11.382,z],[d*.495,11.766,z],[d*1.044,11.436,z]),13,.027,gilded);
        this.thread(arc([d*.284,11.367,z],[d*.75,11.294,z],[d*1.044,11.436,z]),10,.018,gilded);
        this.bezel(d*.623,11.436,face*.316,.103,.074,.026,bronze,16);
        this.eye(d*.623,11.436,face*.298,.087,.056,.066,14);
        this.thread(arc([d*.215,15.,face*.328],[d*.391,15.2,face*.313],[d*.439,14.81,face*.171]),13,.026,gilded);
      }
    }
  }
  // Gold cloud collar (吞口). A pair of embossed eyes above a split lip,
  // echoed around the ring pommel. The iron centre band remains visible.
  mask() {
    for (const face of [-1,1]) {
      const z=face*.297;
      for (const d of [-1,1]) {
        this.thread(arc([d*.049,10.926,z],[d*.298,11.229,z],[d*.641,11.057,z]),13,.028,gilded);
        this.thread(arc([d*.068,10.861,z],[d*.343,10.671,z],[d*.486,11.015,z]),14,.033,bronze);
        this.thread(arc([d*.049,10.56,z],[d*.005,10.878,z],[d*.457,11.01,z]),13,.025,gilded);
        this.bezel(d*.292,10.889,face*.305,.106,.072,.024,gilded,16);
        this.eye(d*.292,10.889,face*.289,.091,.056,.063,13);
        this.bezel(d*.566,10.935,face*.30,.072,.074,.023,bronze,14);
      }
      this.bezel(0,11.092,face*.302,.074,.092,.026,gilded,16);
      this.eye(0,11.092,face*.289,.055,.074,.059,13);
      this.thread(arc([-.19,10.7,z],[.0,10.59,z],[.19,10.7,z]),12,.022,bronze);
      this.bezel(0,14.825,face*.139,.46,.50,.023,gilded,40);
    }
    for (const y of [11.29,11.475]) this.thread(t=>{
      const radius = 1.+.07*Math.cos(4*tau*t);
      return [radius*Math.cos(tau*t),y,.66*radius*Math.sin(tau*t)];
    },32,.022,gilded,1,6,true);
  }
  grip() {
    const dao = this.side>0, lo=dao?11.78:12.05, hi=dao?14.02:14;
    const rx=dao ? .318 : .283, ry=rx*(dao ? .80 : .78);
    const thread=dao?scarlet:blue;
    for (const [y,r] of [[lo-.097,dao ? .381 : .311],[hi+.118,dao ? .363 : .305]]) {
      this.hoop(0,y-.038,0,r,r*.786,.024,bronze);
      this.hoop(0,y+.038,0,r,r*.786,.022,gilded);
    }
    // The over-and-under braid crosses each other once per lozenge.
    // Each winding starts and finishes under its metal ferrule.
    for (const k of [-1,1]) {
      for (const half of [0,.5]) {
        this.thread(t=>{
          const a=tau*(k*t*2.5+half), raised=.003+.011*k*Math.cos(tau*5*t);
          return [(rx+raised)*Math.cos(a),lo-.049+(hi-lo+.098)*t,(ry+raised)*Math.sin(a)];
        },68,.035,thread,1);
      }
    }
    // Individual tied strands taper and part at the bottom. Keep the
    // original silk body behind them, so the profile never disappears.
    const x=dao?-.90:.89, y=dao?13.38:13.62;
    this.hoop(x,y+.041,.10,.092,.092,.019,gilded,14);
    for (let i=0; i<21; ++i) {
      const a=tau*i/21, stagger=.5+.5*Math.sin(i*13.96);
      this.thread(t=>{
        const r=.069+.146*Math.pow(Math.max(.0001,t),.71)+.021*t*t*stagger;
        const angle=a+.16*Math.sin(t*3.+i)*t;
        return [x-this.side*.05*t*t+r*Math.cos(angle),y-(1.438+stagger*.128)*t,
          .1+.02*t+r*Math.sin(angle)];
      },6,.016,tassel,0,4);
    }
  }
  apply(g: BufferGeometry) {
    const uv = g.attributes.uv;
    if (this.count*3!==this.pos.length || this.end!==this.index.length) throw Error("Unexpected sword fitting size");
    const coords = new Uint16Array(this.count*2);
    coords.set(uv.array);
    // Use the first metal texel for the live pass on new vertices. The
    // fitted fragment substitutes the measured metal before fog and hover.
    for (let i=this.start; i<this.count; i++) {
      coords[2*i]=coords[0];
      coords[2*i+1]=coords[1];
    }
    g.setAttribute("position",new BufferAttribute(this.pos,3,true));
    g.setAttribute("uv",new BufferAttribute(coords,2,true));
    g.setAttribute("bladeChase",new BufferAttribute(this.finish,4));
    g.setIndex(new BufferAttribute(this.index,1));
  }
}

export function fitSwordHardware(g: BufferGeometry) {
  const work = new Fittings(g);
  work.wings();
  work.grip();
  work.side = 1;
  work.mask();
  work.grip();
  work.apply(g);
}
