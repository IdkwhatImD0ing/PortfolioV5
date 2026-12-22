import type { GateStock } from "./gate-bay-geometry";
import { GATE_MEMBERS } from "./gate-member-layout";

type Pair = (a: number, b: number) => void;
const tau = 2*Math.PI;

/**
 * Curve the underside of the two sparrow braces between the actual Cycles
 * stations. Use separate strips across the cove, bead and painted flats.
 * Each rolled strip has a continuous normal along its length. The last
 * edge stays straight where it abuts the original tall section of timber.
 */
export function rollAprons(w: GateStock, pair?: Pair) {
  const { pos, colour, bay } = w;
  const sections=18, strips=6, steps=4;
  for (const { vertex, first, side } of w.apron) {
    for (let j=0;j<strips-1;j++) {
      const firstPoint=vertex+j*4;
      const at=(i:number)=>firstPoint + 4*strips*Math.min(i,sections-1) + (i===sections ? 2 : 0);
      const x=(i:number)=>side*pos[3*at(i)];
      const y=(i:number,k:number)=>pos[3*(at(i)+k)+1];
      const slope=(i:number,k:number)=>{
        const a=Math.max(i-1,0), b=Math.min(i+1,sections);
        const left=y(i,k)-y(a,k), right=y(b,k)-y(i,k);
        if (i>0 && i<sections && left*right<=0) return 0;
        return (left+right)/(x(b)-x(a));
      };
      const paint=[colour[3*firstPoint],colour[3*firstPoint+1],colour[3*firstPoint+2],bay[4*firstPoint+2]] as const;
      const z=pos[firstPoint*3+2], outer=pos[firstPoint*3+5], dz=outer-z;
      let last=-1;
      for (let q=0;q<=sections*steps;q++) {
        const i=Math.min(Math.floor(q/steps),sections-1);
        const t=q/steps-i, s=1-t, span=x(i+1)-x(i);
        const a=at(i), b=at(i+1);
        const position=(k:number)=>{
          const d=y(i+1,k)-y(i,k);
          if (j===strips-2 && k===1) return y(i,k)+t*d;
          return y(i,k)+t*t*(3-2*t)*d +
            span*t*s*(s*slope(i,k)-t*slope(i+1,k));
        };
        const bottom=position(0), top=position(1);
        const tangent=6*s*t*(y(i+1,0)-y(i,0))/span +
          s*(1-3*t)*slope(i,0)+t*(3*t-2)*slope(i+1,0);
        const nx=side*tangent*dz, ny=-dz, nz=top-bottom;
        const norm=1/Math.hypot(nx,ny,nz);
        const point=w.count;
        for(let k=0;k<2;k++) {
          const ao=bay[4*(a+k)+3];
          w.point(side*(x(i)+span*t),(k ? top : bottom)-40,(k ? outer : z)-12,
            nx*norm,ny*norm,nz*norm,paint,ao,t);
          pair?.(a+k,b+k);
        }
        if (last>=0) {
          // Keep the removable sleeve index ranges intact. Replace the
          // first pair of triangles in each interval, then append.
          if (q%steps===1) {
            const end=w.end;
            w.end=first+(i*strips+j)*6;
            w.quad(last,point,point+1,last+1,side<0);
            w.end=end;
          } else w.quad(last,point,point+1,last+1,side<0);
        }
        last=point;
      }
    }
  }
}

/**
 * Keep the heavy silk bundles as the shadow casters and part them into
 * loose threads below each ferrule. Each thin strand reads light from the
 * matching side of the nearest bundle. The fall is slightly asymmetric.
 */
function unbind(w: GateStock,pair: Pair) {
  const { pos, bay }=w;
  function bunch(id:number,thread:number,small:boolean) {
    const count=small ? 9 : 5, step=count+1, end=small ? 2 : 3;
    const centre=(row:number,axis:number)=>{
      let out=0;
      for(let i=0;i<count;i++)out+=pos[3*(id+row*step+i)+axis];
      return out/count;
    };
    const x=centre(0,0),y=centre(0,1),z=centre(0,2);
    const tx=centre(end,0), ty=centre(end,1), tz=centre(end,2);
    const scale=(y-ty)/(bay[(id+end*step)*4+1]-bay[id*4+1]);
    const angle=thread*tau/(small?8:19);
    const phase=x*7.631+thread*1.729;
    const width=scale*(.0078+.0014*Math.cos(phase*3.1))*(small ? .92 : 1);
    const drop=ty-(.051+.053*Math.sin(phase*2.7)+.029*Math.sin(phase*1.915))*scale*(small ? .69 : 1);
    const kick=(small ? .019 : .028)*scale;
    for(let m=0;m<=4;m++) {
      const t=m*.25, s=1-t, height=y+(drop-y)*t;
      const curve=t*t*(1.4-.4*t), curl=t*t*Math.sin(phase+.6*t);
      const length=scale*(small ? .014 : .006)+curve*kick*(small ? 1.59 : 1.);
      const cx=x+(tx-x)*t+Math.cos(angle)*length + kick*(curl+.3*Math.sin(phase+5*t)*t);
      const cz=z+(tz-z)*t+Math.sin(angle)*length + kick*(.73*curl+.31*Math.cos(phase-5*t)*t);
      const radius=width*(.46+.54*Math.sqrt(s));
      const row=Math.min(end,t*end*1.13), k=Math.min(end-1,Math.floor(row));
      const start=w.count;
      for(let j=0;j<3;j++) {
        const theta=angle+j*tau/3+.27*t;
        const nx=Math.cos(theta),nz=Math.sin(theta);
        const a=id+step*k+Math.round(count*(theta/tau))%count;
        const shade=.76+.21*Math.cos(phase);
        w.point(cx+radius*nx,height-40,cz+radius*nz-12,nx,0,nz,[95,5,3,3],shade,row-k,
          bay[4*id+1]+(y-height)/scale);
        pair(a,a+step);
      }
      if (m) for(let j=0;j<3;j++){
        const a=start+j,b=start+(j+1)%3;
        w.quad(a-3,b-3,b,a);
      }
    }
  }
  // Narrow the solid ends before laying individual fibres over the core.
  // Keep all roots and the first third of the lighting sample sites fixed.
  for(const lamp of w.cords) {
    for(let thread=0;thread<19;thread++) {
      const id=lamp.centre+thread*24;
      bunch(id,thread,false);
      taper(w,id,5,3,.49);
    }
    for(const id of lamp.sides) {
      for(let j=0;j<8;j++)bunch(id,j,true);
      taper(w,id,9,2,.32);
    }
  }
}

function taper(w:GateStock,id:number,count:number,row:number,factor:number) {
  const first=id+(count+1)*row;
  for(const axis of [0,2]) {
    let centre=0;
    for(let j=first;j<first+count;j++) centre+=w.pos[3*j+axis]/count;
    for(let j=first;j<=first+count;j++) {
      const i=3*j+axis;
      w.pos[i]=centre+(w.pos[i]-centre)*factor;
    }
  }
}

export function finishGateStock(w: GateStock) {
  const start=w.count;
  if (start!==GATE_MEMBERS.bay || w.apron.length!==2 || w.cords.length!==4) {
    throw Error("Check the sampling order of the gate before finishing its trim");
  }
  const sites=new Uint16Array((65535-start)*2);
  let n=0;
  function pair(a:number,b:number) {
    sites[n++]=a;
    sites[n++]=b;
  }
  rollAprons(w,pair);
  unbind(w,pair);
  if (n!==(w.count-start)*2 || n>sites.length) throw Error("Gate trim exceeds its 16-bit vertex addresses");
  return sites.subarray(0,n);
}
