/**
 * Carved timber and inlay at the entrance to the stele court. Local x spans
 * the three bays, y rises from the plinths and +z faces the arriving rider.
 * The tenons go into the original solid architraves. Like the cloud screens
 * at the lower gate, all the finishes share one vertex layout and one draw.
 */
import { Carver, type Paint } from "./gate-screen-geometry";

// Linear pigments. The fifth channel is the roughness of the intact finish.
export const ink: Paint = [4,7,10,0,133];
export const pine: Paint = [5,27,31,0,127];
export const azurite: Paint = [6,23,47,0,120];
export const malachite: Paint = [10,55,50,0,117];
export const verdigris: Paint = [39,94,82,0,118];
export const madder: Paint = [40,6,3,0,158];
export const cinnabar: Paint = [106,13,5,0,112];
export const bole: Paint = [60,23,5,0,145];
export const bronze: Paint = [109,54,13,1,135];
export const brass: Paint = [181,104,28,1,109];
export const leaf: Paint = [224,155,57,1,91];
export const nacre: Paint = [117,163,136,0,88,1];
export const pearl: Paint = [192,176,132,0,101,1];

export type XY = [number,number];
export type Section = [number,number,Paint,number]; // inset or radius, depth, paint, occlusion

export class SteleCarver extends Carver {
  // Small chased dots set flush against opaque petals or trim. Only the
  // crown shows, so there is no need for the back half of a full bead.
  stud(col:Paint,x:number,y:number,z:number,r:number) {
    const n=this.low ? 5 : 8;
    const tip=this.point(x,y,z+.94*r,0,0,1,col,1);
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,u=Math.cos(a),v=Math.sin(a);
      this.point(x+r*u,y+r*v,z-.54*r,u,v,.59,col,.74);
    }
    for(let i=0;i<n;i++) this.tri(tip,tip+1+i,tip+1+(i+1)%n);
  }

  // A narrow, ridged fillet. Share the mitres so oblique views see a single
  // continuous stroke. Its bottom edge is set into the field behind it.
  wire(col: Paint, z: number, r: number, path: XY[]) {
    let tx=0,ty=0,last=0;
    for(let i=0;i<path.length;i++) {
      const [x,y]=path[i], [x1,y1]=path[Math.min(i+1,path.length-1)];
      const length=Math.hypot(x1-x,y1-y);
      const u=length ? (x1-x)/length : tx, v=length ? (y1-y)/length : ty;
      if(!i) { tx=u; ty=v; }
      const k=1/Math.max(.55,1+u*tx+v*ty), dx=-(v+ty)*k, dy=(u+tx)*k;
      // A tight curling end may turn through more than a fillet width in
      // one step. Trim its mitre before the inside edge doubles back.
      const reach=Math.abs(dx*tx+dy*ty);
      const radius=i && length && reach ? Math.min(r,.466*Math.min(length,last)/reach) : r;
      const a=this.point(x-dx*radius,y-dy*radius,z,-dx,-dy,.6,col,.62);
      this.point(x,y,z+.89*radius,0,0,1,col,.99);
      this.point(x+dx*radius,y+dy*radius,z,dx,dy,.6,col,.57);
      if(i) {
        this.quad(a-3,a,a+1,a-2);
        this.quad(a-2,a+1,a+2,a-1);
      }
      tx=u; ty=v; last=length;
    }
  }

  // Round the scrolls without rounding the intentional square turns of a
  // key fret. Preserve the ends so that the branches still meet the stems.
  scroll(col: Paint,z:number,r:number,path:XY[]) {
    if(this.low) return this.wire(col,z,r,path);
    const arc=[path[0]];
    for(let i=1;i<path.length-1;i++) {
      const [x,y]=path[i];
      for(const [u,v] of [path[i-1],path[i+1]]) arc.push([x+.26*(u-x),y+.26*(v-y)]);
    }
    arc.push(path[path.length-1]);
    this.wire(col,z,r,arc);
  }

  // A convex, bowed petal or flight feather. The middle ridge and the two
  // thin shoulders have different normals, catching light through a turn.
  blade(col: Paint, z: number, x: number, y: number, u: number, v: number,
        width: number, bend=0, height=width*.74, rounded=false) {
    const length=Math.hypot(u-x,v-y), dx=(u-x)/length, dy=(v-y)/length;
    const steps=this.low ? 4 : 7;
    const first=this.point(x,y,z,-dx,-dy,.45,col,.62);
    for(let i=1;i<steps;i++) {
      // The primary feathers and plum petals have round tips. Group the
      // final stations near the tip to carry a full radius through the end.
      const t=rounded ? .5-.5*Math.cos(Math.PI*i/steps) : i/steps;
      const f=Math.sin(Math.PI*i/steps), r=width*f*(.62+.76*t);
      const curve=bend*(4*t*(1-t)), slope=4*bend*(1-2*t)/length;
      const cx=x+(u-x)*t-dy*curve,cy=y+(v-y)*t+dx*curve;
      const nx=-dy-dx*slope,ny=dx-dy*slope;
      const a=this.point(cx+dy*r,cy-dx*r,z,-nx,-ny,.32,col,.64);
      const fall=-height*Math.cos(Math.PI*i/steps)*(rounded ? 2/f : Math.PI)/length;
      this.point(cx,cy,z+height*f,dx*fall,dy*fall,1,col,1);
      this.point(cx-dy*r,cy+dx*r,z,nx,ny,.32,col,.54);
      if(i===1) {
        this.tri(first,a,a+1);
        this.tri(first,a+1,a+2);
      } else {
        this.quad(a-3,a,a+1,a-2);
        this.quad(a-2,a+1,a+2,a-1);
      }
    }
    const tip=this.point(u,v,z,dx,dy,.58,col,.81);
    this.tri(tip-3,tip,tip-2);
    this.tri(tip-2,tip,tip-1);
  }

  // A stepped rectangular moulding. Work inward from the outer edge.
  // Offset the eight corners along their bisectors for the clipped fields.
  casing(x: number, y: number, w: number, h: number, profile: Section[], clip=0, fill=false) {
    const edge=(d:number):XY[]=>{
      const a=w-d,b=h-d,q=clip-.586*d;
      return clip ? [[-a+q,-b],[a-q,-b],[a,-b+q],[a,b-q],[a-q,b],[-a+q,b],[-a,b-q],[-a,-b+q]]
        : [[-a,-b],[a,-b],[a,b],[-a,b]];
    };
    let a=edge(profile[0][0]);
    for(let i=1;i<profile.length;i++) {
      const [,z,col,light]=profile[i-1], [d,t,,shade]=profile[i], b=edge(d);
      for(let j=0;j<a.length;j++) {
        const k=(j+1)%a.length;
        const dx=a[k][0]-a[j][0],dy=a[k][1]-a[j][1];
        const nz=dx*(b[j][1]-a[j][1])-dy*(b[j][0]-a[j][0]);
        const vertex=(p:XY,depth:number,ao:number)=>
          this.point(p[0]+x,p[1]+y,depth,dy*(t-z),-dx*(t-z),nz,col,ao);
        this.quad(vertex(a[j],z,light),vertex(a[k],z,light),vertex(b[k],t,shade),vertex(b[j],t,shade));
      }
      a=b;
    }
    if(fill) {
      const [,z,col,light]=profile[profile.length-1];
      const mid=this.point(x,y,z,0,0,1,col,1);
      for(const [u,v] of a) this.point(x+u,y+v,z,0,0,1,col,light);
      for(let j=0;j<a.length;j++) this.tri(mid,mid+1+j,mid+1+(j+1)%a.length);
    }
  }

  // The edges of the recess go dark under the lip, with a softer falloff
  // just inside. The same depth is maintained all the way into the joints.
  ground(col: Paint, x: number, y: number, z: number, w: number, h: number) {
    const inset=Math.min(.23,h*.65);
    this.casing(x,y,w,h,[[0,z,col,.34],[.42*inset,z,col,.74],[inset,z,col,1]]);
    const a=w-inset,b=h-inset;
    const p=(u:number,v:number)=>this.point(x+u,y+v,z,0,0,1,col,1);
    this.quad(p(-a,-b),p(a,-b),p(a,b),p(-a,b));
  }

  // Lathe a stepped metal collar on a post, or turn a boss flat against
  // a board. Posts run bottom to top and bosses from the rim to the heart.
  turn(x:number,y:number,profile:Section[],post=false) {
    const segments=this.low ? 16 : post ? 24 : 32;
    for(let i=1;i<profile.length;i++) {
      const [r,z,col,a]=profile[i-1], [s,t,,b]=profile[i];
      const start=this.v;
      for(let j=0;j<segments;j++) {
        const phi=2*Math.PI*j/segments, u=Math.cos(phi),v=Math.sin(phi), nx=(t-z)*u,ny=(t-z)*v;
        const at=(radius:number,d:number,ao:number)=>post
          ? this.point(x+radius*u,y+d,-radius*v,nx,r-s,-ny,col,ao)
          : this.point(x+radius*u,y+radius*v,d,nx,ny,r-s,col,ao);
        at(r,z,a);
        at(s,t,b);
      }
      for(let j=0;j<segments;j++) {
        const f=start+2*j,g=start+2*((j+1)%segments);
        this.quad(f,g,g+1,f+1);
      }
    }
  }
}
