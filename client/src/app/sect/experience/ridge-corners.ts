import { Matrix4 } from "three";
import { brass, bronze, indigo, type Pigment, rosso, wood, Workshop } from "./footgate-shop";

const cinnabar: Pigment = [66,8,4,0];
const malachite: Pigment = [8,57,46,0];
const strip: Pigment = [6,36,37,4];
const rim: Pigment = [137,64,17,1];

/** A splayed dou, square at the top where the tenon bears on it. A
 * narrow dark line marks the bed, then a flaring foot and a nearly
 * straight upper wall. Split the vertical edges to catch the sky. */
function seat(w: Workshop, x: number, y: number, z: number, r: number, h: number) {
  const rows = w.low
    ? [[0,.64,.54],[.36,.98,1],[.93,.98,.84],[1,.92,.48]]
    : [[0,.65,.41],[.075,.69,.65],[.38,.97,1],[.445,1,1],[.91,1,.81],[1,.925,.57]];
  for (let i=0; i<rows.length; i++) {
    const [u,s,l] = rows[i], a = s*r, b = a-.105*r;
    const p = rows[i-1] ?? rows[i], q = rows[i+1] ?? rows[i];
    const tilt = (p[1]-q[1])*r/((q[0]-p[0])*h);
    let k = 0;
    for (const d of [-1,1]) {
      k = w.point(x+a*d,y+h*u,z+b*d,d,tilt,.19*d,rosso,l);
      w.point(x+b*d,y+h*u,z+a*d,.19*d,tilt,d,rosso,l);
      w.point(x-b*d,y+h*u,z+a*d,-.19*d,tilt,d,rosso,l);
      w.point(x-a*d,y+h*u,z+b*d,-d,tilt,.19*d,rosso,l);
    }
    const first = k-4;
    if (i) for (let n=0; n<8; n++) {
      const j = first+n, next = first+(n+1)%8;
      w.quad(j-8,j,next,next-8);
    }
    if (!i || i===rows.length-1) {
      const sign = i ? 1:-1;
      for (const d of [-1,1]) {
        k = w.point(x+a*d,y+h*u,z+b*d,0,sign,0,wood,.66);
        w.point(x+b*d,y+h*u,z+a*d,0,sign,0,wood,.66);
        w.point(x-b*d,y+h*u,z+a*d,0,sign,0,wood,.66);
        w.point(x-a*d,y+h*u,z+b*d,0,sign,0,wood,.66);
      }
      for (let n=1; n<7; n++) {
        if (i) w.tri(k-4,k+n-3,k+n-4);
        else w.tri(k-4,k+n-4,k+n-3);
      }
    }
  }
}

// Stations along one half of a horizontal arm. The lower face turns up
// first. The shoulder carries a flat bearing and projects past it.
const full = [[0,0,1],[.54,0,1],[.64,.027,1],[.71,.108,1],
  [.78,.262,1],[.86,.347,1],[.976,.373,1],[1,.424,.94]];
const simple = [full[0],full[1],full[5],full[7]];
const tenon = [[0,0,.96],[.51,.0,1],[.91,0,1],[1,0,.94]];
const stub = [tenon[0],tenon[3]];
const beak = [[0,.04,.96],[.32,0,1],[.6,-.03,1],[.824,-.22,1],
  [.95,-.37,.385],[1,-.36,-.11]];
const snout = [[0,.04,.96],[.44,.0,1],[.83,.04,1],[.955,.196,.858],[1,.251,.799]];

/** The cantilevers are mortised between the cross arms. Only the
 * visible portion of each piece extends from one recess to the next.
 * The sweep keeps the bevel at a constant physical width through the
 * upturn and lays paint along the curved grain. */
function arm(w: Workshop, x: number, y: number, z: number, length: number, light: number,
             cross?: number[][]) {
  const half = w.low ? simple:full;
  const rows = w.low && cross===tenon ? stub :
    cross ?? [...half.slice(1).reverse().map(([s,l,t])=>[-s,l,t]),...half];
  const r = cross ? .057:.055, bevel = w.low ? .0063:.0082;
  const base = cross ? cinnabar:malachite;
  let prev = 0;
  for (let i=0; i<rows.length; i++) {
    const [u,l,t] = rows[i];
    const p = rows[i-1] ?? rows[i], q = rows[i+1] ?? rows[i];
    const a = u*length, lo = y+l*.14, hi = y+t*.14;
    const edge = Math.min(bevel,.18*(hi-lo));
    const k = .14/(length*(q[0]-p[0]));
    const rise = (q[2]-p[2])*k, fall = (q[1]-p[1])*k;
    const s = (596+u*492)/1536;
    const exposure = light*(cross ? .71+.31*u:.8+.24*Math.abs(u));
    const put = (b: number, c: number, dx: number, dy: number, dz: number,
                 pigment: Pigment, v: number, shade: number) =>
      cross ? w.point(x-c,b,z+a,-dz,dy,dx,pigment,exposure*shade,s,v)
            : w.point(x+a,b,z+c,dx,dy,dz,pigment,exposure*shade,s,v);
    const side = cross ? cinnabar:strip;
    const first = put(lo+edge,r,0,-.085,1,side,.992,1);
    put(hi-edge,r,0,.085,1,side,.759,.89);
    put(hi-edge,r,-rise,1,1,base,0,1);
    put(hi,r-edge,-rise,1,1,base,0,.83);
    put(hi,r-edge,-rise,1,0,base,0,.71);
    put(hi,-r+edge,-rise,1,0,base,0,.56);
    put(hi,-r+edge,-rise,1,-1,base,0,.58);
    put(hi-edge,-r,-rise,1,-1,base,0,.67);
    put(hi-edge,-r,0,0,-1,base,0,.62);
    put(lo+edge,-r,0,0,-1,base,0,.71);
    put(lo+edge,-r,fall,-1,-1,cross ? bronze:indigo,0,.81);
    put(lo,-r+edge,fall,-1,-1,cross ? bronze:indigo,0,.79);
    put(lo,-r+edge,fall,-1,-.08,cross ? wood:indigo,0,.68);
    put(lo,r-edge,fall,-1,.08,cross ? wood:indigo,0,.94);
    put(lo,r-edge,fall,-1,1,cross ? bronze:rim,0,.91);
    put(lo+edge,r,fall,-1,1,cross ? bronze:rim,0,1.05);
    if (i) for (let j=0; j<16; j+=2) w.quad(prev+j,first+j,first+j+1,prev+j+1);
    if ((!cross && !i) || i===rows.length-1) {
      const cap = cross ? bronze:malachite, end = i ? 1:-1;
      const j = put(lo+edge,r,end,0,0,cap,0,.88);
      put(hi-edge,r,end,0,0,cap,0,.71);
      put(hi,r-edge,end,0,0,cap,0,.64);
      put(hi,-r+edge,end,0,0,cap,0,.66);
      put(hi-edge,-r,end,0,0,cap,0,.71);
      put(lo+edge,-r,end,0,0,cap,0,.78);
      put(lo,-r+edge,end,0,0,cap,0,.83);
      put(lo,r-edge,end,0,0,cap,0,.93);
      for (let k=1; k<7; k++) {
        if (i) w.tri(j,j+k+1,j+k);
        else w.tri(j,j+k,j+k+1);
      }
    }
    prev = first;
  }
}

function corner(w: Workshop) {
  seat(w,0,0,0,.168,.18);
  arm(w,0,.18,0,.335,.92);
  arm(w,0,.18,.055,.283,.98,snout);
  for (const d of [-1,1]) seat(w,d*.248,.32,0,.087,.106);
  seat(w,0,.32,.257,.087,.106);
  arm(w,0,.426,0,.46,.81);
  arm(w,0,.426,.257,.335,.98);
  arm(w,0,.426,.055,.147,.79,tenon);
  arm(w,0,.426,.312,.264,1.06,beak);
  for (const d of [-1,1]) {
    seat(w,d*.399,.566,0,.078,.114);
    seat(w,d*.25,.566,.257,.079,.114);
  }
  seat(w,0,.566,.498,.079,.114);
  arm(w,0,.68,.257,.46,.95);
  arm(w,0,.68,.498,.334,1.05);
  arm(w,0,.68,.312,.131,.82,tenon);
  arm(w,0,.68,.553,.165,1.17,snout);
  for (const d of [-1,1]) arm(w,d*.399,.68,-.135,.337,.87,tenon);
  if (!w.low) {
    // A pegged bronze face on the end of the last cantilever.
    w.turn(0,.752,.717,[[.036,0,.88],[.034,.007],[.023,.011,.81],[.017,.012],[.011,.019],[0,.021]],10,brass,true);
    w.turn(0,.252,.337,[[.023,0,.81],[.019,.007],[0,.012]],8,brass,true);
  }
}

export function gateCornerGeometry(low: boolean) {
  const w = new Workshop(low,low ? 1_600:2_500,low ? 1_400:2_600);
  corner(w);
  const matrices: Matrix4[] = [];
  const sites = [[-8.955,2.913,55.32],[0,7.366,60.12],[8.955,2.913,55.32],
    [13.052,2.508,52.68],[-13.052,2.508,52.68]];
  for (const side of [-1,1]) for (const front of [-1,1]) {
    for (const [x,a,y] of sites) matrices.push(
      new Matrix4().makeRotationY(Math.atan2(side,front)).setPosition(x+side*a,y,12+front*.84));
  }
  const g = w.finish();
  g.setAttribute("bay",g.attributes.inlay);
  g.deleteAttribute("inlay");
  return { g, matrices };
}
