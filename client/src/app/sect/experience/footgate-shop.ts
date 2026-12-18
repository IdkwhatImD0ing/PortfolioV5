/** Small cut, turned and swept elements of the stair gate. All dimensions
 * are local metres, with the approach at +Z. Colours are linear albedos.
 * The final component selects the optical properties in footgate.ts. */
import { BufferAttribute, BufferGeometry, Sphere } from "three";

export type Pigment = readonly [number, number, number, number];
export type P = [number, number, number];
export type Knot = [number, number, number, number]; // centre and radius
export type Ring = [number, number, number?]; // radius, height, light
export const tau = Math.PI * 2;
export const iron: Pigment = [9, 14, 13, 1], bronze: Pigment = [68, 30, 7, 1];
export const brass: Pigment = [174, 89, 23, 1], gold: Pigment = [232, 152, 54, 1];
export const rosso: Pigment = [92, 10, 4, 0], wood: Pigment = [33, 5, 3, 0];
export const indigo: Pigment = [6, 22, 34, 0], green: Pigment = [7, 48, 36, 0];
export const ink: Pigment = [3, 7, 10, 0];
export const clay: Pigment = [4, 30, 28, 2], celadon: Pigment = [10, 57, 43, 2];

export class Workshop {
  private readonly pos: Float32Array;
  private readonly nrm: Int16Array;
  private readonly tint: Uint8Array;
  private readonly trim: Float32Array;
  private readonly ix: Uint16Array;
  private count = 0;
  private end = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private cos = 1;
  private sin = 0;
  readonly low: boolean;

  constructor(low: boolean, n = low ? 22_000 : 48_000, triangles = low ? 25_000 : 60_000) {
    this.low = low;
    this.pos = new Float32Array(3*n);
    this.nrm = new Int16Array(3*n);
    this.tint = new Uint8Array(3*n);
    this.trim = new Float32Array(4*n);
    this.ix = new Uint16Array(3*triangles);
  }

  /** Fit an existing joinery template into one bay. Transform the
   * normals with inverse scale so the ceramic sheen travels over the
   * resized piece. Dimensions must be positive to preserve winding. */
  fit(position: P, scale: P, build: ()=>void) {
    const start = this.count*3;
    this.place();
    build();
    this.place();
    const [x,y,z] = position, [sx,sy,sz] = scale;
    for (let i=start; i<3*this.count; i+=3) {
      this.pos[i] = x+sx*this.pos[i];
      this.pos[i+1] = y+sy*this.pos[i+1];
      this.pos[i+2] = z+sz*this.pos[i+2];
      const a = this.nrm[i]/sx, b = this.nrm[i+1]/sy, c = this.nrm[i+2]/sz;
      const length = 32766/(Math.sqrt(a*a+b*b+c*c) || 1);
      this.nrm[i] = a*length;
      this.nrm[i+1] = b*length;
      this.nrm[i+2] = c*length;
    }
  }

  private checkCapacity() {
    if (this.count > this.pos.length / 3 || this.end > this.ix.length) {
      throw new Error(`Gate budget exceeded (${this.count} vertices, ${this.end / 3} triangles)`);
    }
  }

  /** Cut one member at the first station and translate duplicates into
   * the same draw. Their light varies in world space on the GPU. */
  repeat(centres: readonly P[], build: (x: number, y: number, z: number)=>void) {
    if (!centres.length) return;
    const start = this.count, first = this.end;
    build(...centres[0]);
    const n = this.count-start, indices = this.end-first;
    const p = 3*start;
    for (let k=1; k<centres.length; k++) {
      const dx = centres[k][0]-centres[0][0];
      const dy = centres[k][1]-centres[0][1];
      const dz = centres[k][2]-centres[0][2];
      this.nrm.copyWithin(this.count*3,p,p+3*n);
      this.tint.copyWithin(this.count*3,p,p+3*n);
      this.trim.copyWithin(this.count*4,4*start,4*(start+n));
      for (let i=p; i<p+3*n; i+=3) {
        const j = i+3*n*k;
        this.pos[j] = this.pos[i]+dx;
        this.pos[j+1] = this.pos[i+1]+dy;
        this.pos[j+2] = this.pos[i+2]+dz;
      }
      for (let i=first; i<first+indices; i++) this.ix[this.end++] = this.ix[i]+n*k;
      this.count += n;
    }
    this.checkCapacity();
  }

  finish() {
    this.checkCapacity();
    const g = new BufferGeometry();
    const n = this.count * 3;
    g.setAttribute("position", new BufferAttribute(this.pos.subarray(0,n), 3));
    g.setAttribute("normal", new BufferAttribute(this.nrm.subarray(0,n), 3, true));
    g.setAttribute("color", new BufferAttribute(this.tint.subarray(0,n), 3, true));
    g.setAttribute("inlay", new BufferAttribute(this.trim.subarray(0,4*this.count), 4));
    g.setIndex(new BufferAttribute(this.ix.subarray(0,this.end), 1));
    g.computeBoundingBox();
    g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
    return g;
  }

  // Rotate the entire tool, including the normals. No negative scales or
  // flipped windings are needed to finish the back or either hip.
  place(x = 0, y = 0, z = 0, angle = 0) {
    this.x = x; this.y = y; this.z = z;
    this.cos = Math.cos(angle); this.sin = Math.sin(angle);
  }

  point(x: number, y: number, z: number, nx: number, ny: number, nz: number,
        c: Pigment, light = 1, u = 0, v = 0) {
    const i = this.count*3, j = this.count*4;
    this.pos[i] = this.x + this.cos*x + this.sin*z;
    this.pos[i+1] = this.y + y;
    this.pos[i+2] = this.z + this.cos*z - this.sin*x;
    const l = 32766 / (Math.sqrt(nx*nx + ny*ny + nz*nz) || 1);
    this.nrm[i] = (this.cos*nx + this.sin*nz)*l;
    this.nrm[i+1] = ny*l;
    this.nrm[i+2] = (this.cos*nz - this.sin*nx)*l;
    this.tint[i] = c[0]; this.tint[i+1] = c[1]; this.tint[i+2] = c[2];
    this.trim[j] = u; this.trim[j+1] = v;
    this.trim[j+2] = c[3]; this.trim[j+3] = light;
    return this.count++;
  }

  tri(a: number, b: number, c: number) {
    this.ix[this.end++] = a;
    this.ix[this.end++] = b;
    this.ix[this.end++] = c;
  }

  quad(a: number, b: number, c: number, d: number) {
    this.tri(a,b,c); this.tri(a,c,d);
  }

  // The first two points span the lower edge of a wall or a tile.
  face(a: P, b: P, c: P, d: P, colour: Pigment, light = 1, top = light) {
    const u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
    const p = d[0]-a[0], q = d[1]-a[1], r = d[2]-a[2];
    const x = v*r-w*q, y = w*p-u*r, z = u*q-v*p;
    const i = this.point(a[0],a[1],a[2],x,y,z,colour,light,0,0);
    this.point(b[0],b[1],b[2],x,y,z,colour,light,1,0);
    this.point(c[0],c[1],c[2],x,y,z,colour,top,1,1);
    this.point(d[0],d[1],d[2],x,y,z,colour,top,0,1);
    this.quad(i,i+1,i+2,i+3);
  }

  // Square-cut stem with optional chamfered shoulder. Cut the shoulder
  // in from the four edges, including where it returns around a post.
  block(x: number, y: number, z: number, width: number, height: number, depth: number,
        c: Pigment, light = 1, bevel = 0) {
    const left = x - width/2, right = x + width/2;
    const bottom = y - height/2, top = y + height/2, h = top - bevel;
    const back = z - depth/2, front = z + depth/2;
    const l = left+bevel, r = right-bevel, f = front-bevel, b = back+bevel;
    this.face([left,bottom,front],[right,bottom,front],[right,h,front],[left,h,front],c,.91*light,light);
    this.face([right,bottom,back],[left,bottom,back],[left,h,back],[right,h,back],c,.91*light,light);
    this.face([left,bottom,back],[left,bottom,front],[left,h,front],[left,h,back],c,light);
    this.face([right,bottom,front],[right,bottom,back],[right,h,back],[right,h,front],c,light);
    this.face([left,bottom,back],[right,bottom,back],[right,bottom,front],[left,bottom,front],c,light);
    if (bevel) {
      this.face([left,h,front],[right,h,front],[r,top,f],[l,top,f],c,light);
      this.face([right,h,back],[left,h,back],[l,top,b],[r,top,b],c,light);
      this.face([left,h,back],[left,h,front],[l,top,f],[l,top,b],c,light);
      this.face([right,h,front],[right,h,back],[r,top,b],[r,top,f],c,light);
    }
    this.face([l,top,f],[r,top,f],[r,top,b],[l,top,b],c,light);
  }

  // Rings in profile order, bottom to top on pillars or rear to front
  // on bosses and tile ends. A zero radius closes a face with a fan.
  turn(x: number, y: number, z: number, rows: Ring[], segments: number, c: Pigment, axial = false) {
    let last = 0;
    for (let j=0; j<rows.length; j++) {
      const [r,h,light=1] = rows[j];
      const prev = rows[j ? j-1 : j], next = rows[j+1] ?? rows[j];
      const radial = next[1]-prev[1], rise = prev[0]-next[0];
      const first = this.count;
      if (r === 0) {
        const ny = j ? 1 : -1;
        if (axial) this.point(x,y,z+h,0,0,ny,c,light,.5,.5);
        else this.point(x,y+h,z,0,ny,0,c,light,.5,.5);
      } else for (let k=0; k<segments; k++) {
        const a = k * tau / segments, u = Math.cos(a), v = Math.sin(a);
        if (axial) this.point(x+r*u,y-r*v,z+h,radial*u,-radial*v,rise,c,light,.5+.5*u,.5-.5*v);
        else this.point(x+r*u,y+h,z+r*v,radial*u,rise,radial*v,c,light,.5+.5*u,.5+.5*v);
      }
      if (j) for (let k=0; k<segments; k++) {
        const i = (k+1) % segments;
        if (!r) this.tri(last+k,first,last+i);
        else if (!prev[0]) this.tri(last,first+k,first+i);
        else this.quad(last+k,first+k,first+i,last+i);
      }
      last = first;
    }
  }

  // A tapering carved line. Use an up vector perpendicular to the path
  // plane for a curl, keeping an unbroken highlight through every turn.
  sweep(path: Knot[], segments: number, c: Pigment, light = 1, up: P = [0,0,1]) {
    const [vx,vy,vz] = up;
    for (let j=0; j<path.length; j++) {
      const [x,y,z,r] = path[j];
      const a = path[j ? j-1 : j], b = path[j+1] ?? path[j];
      const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      const norm = 1 / Math.sqrt(dx*dx+dy*dy+dz*dz);
      const tx = dx*norm, ty = dy*norm, tz = dz*norm;
      const ax = vy*tz-vz*ty, ay = vz*tx-vx*tz, az = vx*ty-vy*tx;
      const scale = 1/Math.sqrt(ax*ax+ay*ay+az*az);
      const ux = ax*scale, uy = ay*scale, uz = az*scale;
      const wx = ty*uz-tz*uy, wy = tz*ux-tx*uz, wz = tx*uy-ty*ux;
      const front = this.count;
      for (let k=0; k<segments; k++) {
        const u = Math.cos(k*tau/segments), v = Math.sin(k*tau/segments);
        const nx = ux*u+wx*v, ny = uy*u+wy*v, nz = uz*u+wz*v;
        this.point(x+r*nx,y+r*ny,z+r*nz,nx,ny,nz,c,light);
      }
      if (j) {
        const back = front-segments;
        for (let k=0; k<segments; k++) {
          const i = (k+1) % segments;
          this.quad(back+k,back+i,front+i,front+k);
        }
      }
    }
  }
}
