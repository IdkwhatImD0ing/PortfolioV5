import { type P, type Pigment, Workshop } from "./footgate-shop";
import { shoulder } from "./scripture-plan";

/** A sector of the timber tower. Keep the mitres in the geometry,
 * including the underside of each return. When the eight sectors are
 * rotated into place they share the same edge at every station. */
export class Timber extends Workshop {
  band(base: number, front: number, height: number, back: number,
       c: Pigment, light: number, n = 1) {
    const count = this.low ? Math.ceil(n*.5):n;
    for (let i=0; i<count; i++) {
      const l = (2*i/count-1)*shoulder, r = (2*(i+1)/count-1)*shoulder;
      const x = l*front, y = r*front, a = l*back, b = r*back;
      const h = base+height;
      this.face([x,base,front],[y,base,front],[y,h,front],[x,h,front],c,.92*light,light);
      this.face([x,h,front],[y,h,front],[b,h,back],[a,h,back],c,light,.84*light);
      this.face([a,base,back],[b,base,back],[y,base,front],[x,base,front],c,.52*light,.84*light);
      this.face([b,base,back],[a,base,back],[a,h,back],[b,h,back],c,.53*light);
    }
  }

  // Mortised rail with shoulders on both lower and upper edges. Join
  // the planes through the 45-degree cut instead of filleting every box.
  rail(x: number, y: number, z: number, length: number, h: number, depth: number,
       c: Pigment, light: number, bevel: number, closed = true) {
    if (this.low) {
      this.block(x,y,z,length,h,depth,c,light);
      return;
    }
    const a = y-h*.5, b = y+h*.5, l = z-depth*.5, r = z+depth*.5;
    const d = Math.min(bevel,.44*Math.min(depth,h));
    let prev = 0;
    for (const side of [-1,1]) {
      const u = x+side*length*.5;
      const f = this.point(u,a+d,r,0,-.085,1,c,.91*light);
      this.point(u,b-d,r,0,.085,1,c,light);
      this.point(u,b,r-d,0,1,.12,c,1.03*light);
      this.point(u,b,l+d,0,1,-.12,c,.91*light);
      this.point(u,b-d,l,0,.12,-1,c,.76*light);
      this.point(u,a+d,l,0,-.09,-1,c,.66*light);
      this.point(u,a,l+d,0,-1,-.12,c,.59*light);
      this.point(u,a,r-d,0,-1,.12,c,.83*light);
      if (side===1) for (let j=0; j<8; j++) {
        const k = (j+1)%8;
        this.quad(prev+j,f+j,f+k,prev+k);
      }
      if (closed) {
        const i = this.point(u,a+d,r,side,0,0,c,.79*light);
        this.point(u,b-d,r,side,0,0,c,.86*light);
        this.point(u,b,r-d,side,0,0,c,.91*light);
        this.point(u,b,l+d,side,0,0,c,.79*light);
        this.point(u,b-d,l,side,0,0,c,.64*light);
        this.point(u,a+d,l,side,0,0,c,.58*light);
        this.point(u,a,l+d,side,0,0,c,.49*light);
        this.point(u,a,r-d,side,0,0,c,.67*light);
        for (let k=1; k<7; k++) {
          if (side===1) this.tri(i,i+k+1,i+k);
          else this.tri(i,i+k,i+k+1);
        }
      }
      prev = f;
    }
  }

  // Narrow muntins, braces, balusters and the actual seams between two
  // boards. Ends are housed in another member, so do not cap them.
  link(x: number, y: number, a: number, b: number, z: number, width: number, depth: number,
       c: Pigment, light: number) {
    const t = .5*width/Math.hypot(a-x,b-y);
    const dx = (b-y)*t, dy = (x-a)*t, f = z+depth*.5, r = z-depth*.5;
    const lo: P = [x-dx,y-dy,f], hi: P = [x+dx,y+dy,f];
    const u: P = [a+dx,b+dy,f], v: P = [a-dx,b-dy,f];
    const p: P = [lo[0],lo[1],r], q: P = [hi[0],hi[1],r];
    const j: P = [u[0],u[1],r], k: P = [v[0],v[1],r];
    this.face(lo,hi,u,v,c,light,.88*light);
    this.face(hi,q,j,u,c,.93*light);
    this.face(p,lo,v,k,c,.8*light);
    if (!this.low) this.face(q,p,k,j,c,.63*light);
  }

  panel(x: number, y: number, z: number, width: number, h: number,
        c: Pigment, light: number, columns = 1, rows = 1, l = 0, r = 1) {
    const m = this.low ? Math.ceil(columns/2):columns;
    const n = this.low ? Math.ceil(rows/2):rows;
    for (let j=0; j<=n; j++) for (let i=0; i<=m; i++) {
      const u = i/m, v = j/n;
      const a = this.point(x+(u-.5)*width,y+h*v,z,0,0,1,c,
        light*(.89+.1*Math.sin(v*Math.PI)),l+(r-l)*u,v);
      if (i && j) this.quad(a-m-2,a-m-1,a,a-1);
    }
  }
}
