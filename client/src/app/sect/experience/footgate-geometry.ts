import {
  brass, bronze, gold, green, indigo, ink, iron, rosso, tau, wood, Workshop,
  type Knot, type Pigment,
} from "./footgate-shop";
import { roof } from "./footgate-roof";
import { localPigments, ornaments } from "./footgate-ornament";
import type { FootArea } from "./footgate-sites";

const post = 4.17; // arch.paifang(width=10, height=9, bays=1)
const stone: Pigment = [143,132,116,3], flint: Pigment = [75,73,66,3];
const moon: Pigment = [211,205,178,3], lacquer: Pigment = [107,7,4,4];
const panel: Pigment = [7,39,46,5], flag: Pigment = [145,135,116,8];
const cuff: Pigment = [9,37,34,9];

/** A shallow step onto the landing. Return the quoins across the joint
 * with the balustrade and the first rise without cutting either mesh. */
function landing(w: Workshop) {
  w.block(0,.002,0,11.19,.054,4.99,flint,.61);
  for (let row=0; row<6; row++) {
    const z = (2.5-row)*.83;
    for (let j=-5; j<=5; j++) {
      const x = (j-(row%2)*.5)*1.2;
      const a = Math.max(-5.59,x-.591), b = Math.min(5.59,x+.591);
      if (b-a<.05) continue;
      const seed = Math.sin(j*8.197 + row*6.8);
      w.block((a+b)/2,.046,z,b-a,.046+.008*seed,.814,flag,.96+.055*Math.cos(j*8.78+row*13.27),w.low ? 0 : .019);
    }
  }
}

export function foot(w: Workshop, x: number, compact = false) {
  // Square seat and shallow rebates at the foot of the marble pier.
  w.block(x,.131,0,1.202,.21,1.286,flint,.71,.052);
  w.block(x,.257,0,1.061,.167,1.174,stone,.89,.044);
  w.block(x,.516,0,.919,.427,1.012,stone,.87,.032);
  w.block(x,.728,0,.968,.083,1.066,flint,.83,.016);
  w.block(x,.815,0,1.084,.133,1.176,stone,1.02,.031);
  w.turn(x,0,0,[[.405,.856,.59],[.46,.886,.79],[.472,.939],[.431,.989],
    [.382,1.022,.71],[.37,1.05,.66],[0,1.05,.47]],w.low ? 12 : compact ? 16 : 24,stone);
  // The pairs of upright drum stones clamp both sides of each pier.
  // A rosette on each cheek is turned around the horizontal axle.
  const n = w.low ? 10 : compact ? 12 : 20;
  for (const z of [-.846,.846]) {
    w.block(x,.158,z,.516,.219,1.044,flint,.83,.04);
    w.block(x,.348,z,.397,.24,.871,stone,.84,.039);
    w.block(x,.473,z,.467,.103,.783,stone,.92,.024);
    for (const s of [-1,1]) {
      w.place(x,.73,z,s*Math.PI/2);
      w.turn(0,0,0,[[.33,-.019,.76],[.335,.156,.95],[.298,.19],[.272,.193],
        [.236,.153,.67],[0,.153,.67]],n,stone,true);
      if (!w.low) w.turn(0,0,0,[[.188,.153,.69],[.169,.178],[.079,.194,.88],[0,.219]],12,stone,true);
    }
    w.place();
  }
}

export function pier(w: Workshop, x: number, compact = false) {
  const n = w.low ? compact ? 12:18 : compact ? 22:36;
  w.turn(x,0,0,[[.332,1.003,.44],[.333,1.4,.76],[.329,1.63,.97],[.325,2.64],
    [.322,4.69,.99],[.318,5.114,.9],[.312,5.516,.69],[.309,6.554,.79],[.303,7.571,.55]],n,lacquer);
  for (const [h,r] of [[1.221,.351],[5.27,.342],[7.103,.337]]) {
    const d = h>7 ? .094 : .14;
    w.turn(x,h,0,[[r-.041,-d-.054,.48],[r+.01,-d-.039,.79],[r+.014,-d],
      [r,d],[r+.009,d+.022],[r-.032,d+.06,.68]],n,bronze);
    w.turn(x,h,0,[[r+.016,-d+.014,.91],[r+.016,d-.018,.92]],n,cuff);
    for (const t of [-1,1]) {
      w.turn(x,h+t*d,0,[[r+.013,-.021,.73],[r+.026,-.008],[r+.023,.016],[r+.01,.026]],n,brass);
    }
    if (!w.low && (!compact || h<2)) for (let j=0; j<8; j++) {
      w.place(x,h,0,j*tau/8);
      w.turn(0,0,r,[[.048,.012,.77],[.048,.026],[.034,.053],[0,.066]],8,gold,true);
    }
    w.place();
  }
}

function brackets(w: Workshop) {
  // Through members seat in seven stacks of crossed timber. Each arm
  // reaches beyond the one under it before taking the weight of the roof.
  for (let k=-3; k<=3; k++) {
    const x = k*1.39;
    w.block(x,7.353,0,.435,.206,.608,indigo,.73,.034);
    w.block(x,7.448,0,.281,.201,1.071,wood,.67,.027);
    for (const s of [-1,1]) {
      w.block(x,7.545,.417*s,.87,.137,.234,green,.78,.024);
      w.block(x,7.644,.639*s,.202,.198,.773,rosso,.8,.028);
      w.block(x,7.637,.988*s,.271,.238,.127,indigo,.79,.024);
      w.block(x,7.637,1.054*s,.153,.129,.023,brass,.95);
      if (!w.low) for (const t of [-1,1]) {
        w.block(x+.329*t,7.665,.447*s,.167,.181,.238,indigo,.72,.029);
        w.block(x+.329*t,7.629,.659*s,.119,.089,.344,rosso,.76,.029);
      }
    }
  }
  w.block(0,7.51,0,9.181,.506,.364,wood,.49);
  w.block(0,7.541,0,9.318,.157,.768,green,.62);
  for (const s of [-1,1]) w.block(0,7.35,s*.208,9.263,.079,.101,indigo,.62);
  for (const side of [-1,1]) w.block(0,7.731,.823*side,9.648,.144,.233,wood,.55);
}

// Sparrow braces are cut to a cloud-shaped template. A stepped brass
// fillet follows the cut, then rolls into the concave eye of the cloud.
const brace = [[1.715,5.739],[1.962,5.665],[2.107,5.556],[2.364,5.531],
  [2.59,5.441],[2.779,5.208],[3.01,5.149],[3.174,5.164],[3.325,5.084],
  [3.49,4.848],[3.65,4.736],[3.905,4.676]];

export function apron(w: Workshop, sign: number, front: boolean) {
  const d = .157, top = 5.822;
  for (let i=1; i<brace.length; i++) {
    const [a,h] = brace[i-1], [b,k] = brace[i];
    const x = Math.min(a*sign,b*sign), u = Math.max(a*sign,b*sign);
    const lo = sign === 1 ? h : k, hi = sign === 1 ? k : h;
    w.face([x,lo,d],[u,hi,d],[u,top,d],[x,top,d],indigo,.81,.7);
    if (front) w.face([x,lo,-d],[u,hi,-d],[u,hi,d],[x,lo,d],wood,.72);
  }
  const fillet: Knot[] = brace.map(([x,h]) => [x*sign,h+.029,d,.031]);
  w.sweep(fillet,w.low ? 4 : 7,brass,.95);
  if (!w.low) w.sweep(fillet.map(([x,h,z]) => [x,h+.096,z,.036]),6,green);
  w.sweep([[2.32*sign,5.722,d,.019],[2.59*sign,5.628,d,.04],[2.893*sign,5.419,d,.061],
    [3.036*sign,5.411,d,.069],[3.233*sign,5.534,d,.042],[3.436*sign,5.568,d,.046],
    [3.577*sign,5.48,d,.06],[3.596*sign,5.335,d,.051],[3.505*sign,5.257,d,.03],
    [3.41*sign,5.305,d,.018],[3.46*sign,5.387,d,.012]],w.low ? 5 : 8,brass,1.08);
  w.turn(3.671*sign,5.602,d,[[.132,-.012],[.127,.038],[.104,.068],[0,.116]],w.low ? 7 : 12,gold,true);
}

export function roundel(w: Workshop) {
  const r = .548, y = 6.49, z = .453;
  const n = w.low ? 24 : 48;
  w.turn(0,y,z,[[.694,-.147,.67],[.694,-.068,.81],[.642,-.026],[0,-.026]],n,indigo,true);
  w.turn(0,y,z,[[.651,-.051],[.644,-.002],[.608,.024],[.565,.015],[.55,-.024,.81]],n,gold,true);

  // The sect's twelve-rayed sun inside the white moon, in the exact
  // proportions of the woven banners in props.sm_moon_shape. Join the
  // two circle arcs at their shared tips and raise the jade between.
  const a = (.34*.34 + .86*.86 - .74*.74) / (.68);
  const outer = Math.acos(-a/.86), inner = Math.acos((.34-a)/.74);
  const segments = n/2;
  let prev = 0;
  for (let i=0; i<=segments; i++) {
    const t = 2*i/segments-1;
    const A = outer*t, B = inner*t;
    const x = .86*Math.sin(A), h = -.1-.86*Math.cos(A);
    const u = .74*Math.sin(B), k = .24-.74*Math.cos(B);
    const j = w.point(r*x,y+r*h,z, .69*Math.sin(A),-.69*Math.cos(A),1,moon);
    if (i && i<segments) {
      w.point(.5*r*(x+u),y+.5*r*(h+k),z+.045*(1-t*t),0,0,1,moon);
      w.point(r*u,y+r*k,z,-.69*Math.sin(B),.69*Math.cos(B),1,moon);
      if (i===1) {
        w.tri(prev,j,j+1); w.tri(prev,j+1,j+2);
      } else {
        w.quad(prev,j,j+1,prev+1);
        w.quad(prev+1,j+1,j+2,prev+2);
      }
    } else if (i) {
      w.tri(prev,j,prev+1); w.tri(prev+1,j,prev+2);
    }
    prev = j;
  }
  const sunY = y+.14*r;
  w.turn(0,sunY,z,[[.341*r,-.018],[.34*r,.031],[.28*r,.059],[.19*r,.078],[0,.091]],n, gold,true);
  for (let i=0; i<12; i++) {
    const t = i*tau/12;
    const a = w.point(.307*r*Math.cos(t-.15),sunY+.307*r*Math.sin(t-.15),z,.2,-.25,1,gold);
    w.point(.56*r*Math.cos(t),sunY+.56*r*Math.sin(t),z,Math.cos(t),Math.sin(t),1,gold);
    w.point(.307*r*Math.cos(t+.15),sunY+.307*r*Math.sin(t+.15),z,-.2,.25,1,gold);
    w.tri(a,a+1,a+2);
  }
}

function relief(w: Workshop, s: number) {
  const z = .216;
  w.block(s*2.211,6.48,.149,3.296,.989,.115,panel,.92,.029);
  w.block(s*1.305,6.482,.231,.102,1.109,.195,green,.9,.021);
  w.block(s*1.303,6.482,.333,.048,1.106,.032,brass);
  for (const h of [6.082,6.888]) w.block(2.571*s,h,z,2.33,.054,.057,brass,1.02);
  // Intertwined ruyi heads, each carved from one long shallow cut.
  const scroll = (path: Knot[], colour: Pigment) => {
    const cuts: Knot[] = [];
    for (let i=0; i<path.length; i++) {
      const [x,h,d,r] = path[i];
      cuts.push([s*x,6.48+h,z+d,r]);
      if (!w.low && path[i+1]) {
        const a = path[i-1] ?? path[i], b = path[i+1], c = path[i+2] ?? b;
        const mid = (k: number) => (9*(path[i][k]+b[k])-a[k]-c[k])/16;
        cuts.push([s*mid(0),6.48+mid(1),z+mid(2),mid(3)]);
      }
    }
    w.sweep(cuts,w.low ? 5 : 8,colour,1.06);
  };
  scroll([[1.393,-.269,0,.014],[1.746,-.216,0,.046],[2.157,.021,0,.058],
    [2.399,.159,0,.057],[2.543,.154,0,.066],[2.747,.243,0,.062],
    [2.96,.238,0,.068],[3.126,.134,0,.065],[3.163,-.046,0,.061],
    [3.067,-.158,0,.05],[2.911,-.171,0,.048],[2.786,-.086,0,.038],
    [2.812,.028,0,.026],[2.894,.054,0,.024],[2.936,.004,0,.013]],brass);
  scroll([[1.399,.189,0,.019],[1.513,.26,0,.034],[1.723,.193,0,.057],
    [2.081,-.05,.051,.046],[2.253,-.188,.031,.07],[2.424,-.197,0,.074],
    [2.552,-.081,0,.038],[2.493,.01,0,.019]],gold);
  scroll([[3.119,-.221,0,.018],[3.259,-.176,0,.043],[3.459,.073,0,.058],
    [3.614,.063,0,.04],[3.671,-.083,0,.016]],green);
  scroll([[.426,-.243,.109,.024],[.622,-.331,.109,.042],[.94,-.198,.109,.062],
    [1.12,.038,.109,.054],[1.07,.247,.109,.062],[.902,.279,.109,.043],
    [.829,.146,.109,.049],[.917,.077,.109,.018]],brass);
  if (!w.low) {
    w.block(s*3.744,6.481,z,.061,.847,.075,brass);
    for (const h of [6.164,6.792]) w.turn(3.634*s,h,z,[[.071,-.023],[.069,.031],[0,.078]],8,gold,true);
  }
}

function rails(w: Workshop) {
  w.block(0,6.48,0,7.926,1.051,.206,wood,.77);
  w.block(0,6.48,0,2.693,1.047,.633,ink,.81,.048);
  for (const y of [5.858,7.117]) {
    w.block(0,y,0,9.696,.323,.582,wood,.91,.042);
    for (const s of [-1,1]) {
      w.block(0,y,.312*s,9.782,.221,.062,green,.88);
      for (const d of [-1,1]) w.block(0,y+d*.13,.353*s,9.803,.044,.062,brass);
      w.block(s*4.729,y,0,.143,.367,.683,indigo,.92,.029);
      w.block(s*4.829,y,0,.068,.276,.675,brass,.88);
    }
  }
  for (const angle of [0,Math.PI]) {
    w.place(0,0,0,angle);
    roundel(w);
    for (const s of [-1,1]) {
      relief(w,s);
      apron(w,s,angle===0);
      w.block(s*4.169,5.858,.365,.428,.402,.141,iron,.83,.029);
      w.turn(s*4.169,5.858,.426,[[.134,-.019,.82],[.129,.026],[.081,.081],[0,.098]],12,brass,true);
    }
  }
  w.place();
}

export function footgateGeometry(low: boolean, area: FootArea = "gate") {
  // The other four gateways are seen mostly in profile or from above.
  // Keep the pan count and crest outline, simplifying the small fittings.
  const w = new Workshop(low || area !== "gate");
  landing(w);
  for (const x of [-post,post]) {
    foot(w,x);
    pier(w,x);
  }
  brackets(w);
  rails(w);
  roof(w);
  ornaments(w,area);
  const g = w.finish();
  localPigments(g,area);
  return g;
}
