import type { Pigment } from "./footgate-shop";
import {
  bark, bronze, cedar, cinnabar, earth, enamel, gilt, patina,
  shoulder, step, type Storey, walnut,
} from "./scripture-plan";
import type { Timber } from "./scripture-timber";

// Arms taper into the cut under a bearing block. The lower surface
// rests on the adjoining tenon. The shoulders turn up to the outside.
const profile = [[-1,.48],[-.83,.19],[-.587,.023],[-.348,0],
  [.348,0],[.587,.023],[.83,.19],[1,.48]];
const lightProfile = [profile[0],profile[2],profile[5],profile[7]];
function cradle(w: Timber, y: number, z: number, half: number, h: number, c: Pigment) {
  const stations = w.low ? lightProfile:profile;
  const d = .63*h;
  let prev = 0;
  for (let i=0; i<stations.length; i++) {
    const [u,k] = stations[i], x = u*half, lo = y+h*k, high = y+h;
    const a = stations[i-1] ?? stations[i], b = stations[i+1] ?? stations[i];
    const slope = h*(b[1]-a[1])/(half*(b[0]-a[0]));
    const first = w.point(x,lo+.018,z+d,0,0,1,c,.91);
    w.point(x,high,z+d,0,.24,1,c,1.06);
    w.point(x,high,z+d,0,1,0,c,.89);
    w.point(x,high,z-d,0,1,0,c,.69);
    w.point(x,high,z-d,0,0,-1,c,.53);
    w.point(x,lo,z-d,0,0,-1,c,.54);
    w.point(x,lo,z-d,slope,-1,0,c,.71);
    w.point(x,lo,z+d-.017,slope,-1,.24,c,.94);
    w.point(x,lo,z+d-.017,slope,-1,1,bronze,.88);
    w.point(x,lo+.018,z+d,slope,-1,1,bronze,.96);
    if (i) for (let j=0; j<10; j+=2) w.quad(prev+j,first+j,first+j+1,prev+j+1);
    if (!i || i===stations.length-1) {
      const dx = i ? 1:-1;
      const p = w.point(x,lo,z-d,dx,0,0,cedar,.85);
      w.point(x,high,z-d,dx,0,0,cedar,.65);
      w.point(x,high,z+d,dx,0,0,cedar,.93);
      w.point(x,lo+.018,z+d,dx,0,0,cedar,1.06);
      w.point(x,lo,z+d-.017,dx,0,0,cedar,.88);
      for (let j=1; j<4; j++) {
        if (i) w.tri(p,p+j,p+j+1);
        else w.tri(p,p+j+1,p+j);
      }
    }
    prev = first;
  }
}

function dougong(w: Timber, height: number, size: number, reach: number) {
  const t = height*.247, h = height*.232;
  const front = reach-.207;
  w.block(0,t*.5,.222,.345,t,.314,earth,.85,.037);
  cradle(w,t,.31,size*.843,h,cedar);
  // Broad front tenon and intermediate bearing set. The brass face
  // covers the end grain, where rain hits the projecting arm.
  const d = .31+.63*h;
  w.block(0,t+.5*h,(d+front)*.5,.189,h,front-d,earth,.88);
  w.block(0,t+h+.062,front-.085,.207,.124,.203,cinnabar,.96,.018);
  if (!w.low) for (const side of [-1,1]) {
    const x = side*.542*size;
    w.block(x,t+h+.068,.31,.152,.136,.148,cinnabar,.87,.021);
    const b = t+h+.136;
    w.block(x,.5*(height+b),.31,.106,height-b,.117,bark,.68);
  }
  const y = t+h+.124;
  cradle(w,y,front-.085,size,h,enamel);
  const beam = height-(y+h);
  w.block(0,height-.5*beam,.5*reach,.162,beam,reach,walnut,.92,.013);
  w.block(0,height-.5*beam,reach,.188,beam+.016,.065,patina,.93,.016);
  if (!w.low) {
    w.turn(0,height-.5*beam,reach+.032,[[.039,0],[.036,.019],[0,.039]],7,gilt,true);
    for (const sign of [-1,1]) {
      // Small individual blocks, set inboard from the outer tip.
      w.block(sign*.683*size,height-.5*beam,front-.094,.126,beam,.204,earth,.78,.013);
    }
  }
}

export function brackets(w: Timber, s: Storey) {
  const { floor,head,z,apse,low } = s;
  const base = floor+head+.262;
  const h = low-head-.439;
  const projection = s.eave-z;
  const n = s.k<4 ? 4:3;
  for (let j=0; j<n-1; j++) {
    const q = 2*(j+1)/n-1;
    w.place(apse*q,base,z);
    dougong(w,h+.094*Math.abs(q),Math.min(.467,apse*.73/n),projection*.735);
  }
  w.place(0,floor);
  w.band(low-.318,z+projection*.586,.174,z+.393,walnut,.77,8);
  w.band(low-.212,z+projection*.647,.084,z+.461,earth,.82,8);
  w.place(apse,base,z,step/2);
  dougong(w,h+.287,.483,projection*.886);
  w.block(0,h+.263,projection*.812,.351,.197,.327,walnut,.78,.023);
  if (!w.low) {
    const d = .204;
    w.link(-d,h+.263,d,h+.263,projection*.983,.052,.044,bronze,.76);
  }
  w.place(0,floor);
  // Joist ends beneath the balcony above the skirt roof.
  if (!s.top) {
    const beam = z+.488;
    const end = (s.k ? 5.5:6.1)-.565;
    for (const q of [-.71,0,.71]) {
      const width = beam*shoulder*.219;
      const x = q*beam*shoulder;
      w.block(x,end-.152,beam-.257,.177,.308,.775,earth,.85,.027);
      w.block(x,end-.182,beam+.133,.173,.204,.056,bronze,.76);
      w.rail(x,end-.254,beam-.053,width,.132,.23,walnut,.9,.021);
    }
  }
}
