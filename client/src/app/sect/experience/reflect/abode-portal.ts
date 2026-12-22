import { seededRandom } from "@/lib/sect/travel";
import {
  bronze, cedar, cinnabar, ebony, gilt, granite, marble, mortar, paper, slate,
  type AbodeFrame, type Finish, type Point,
} from "./abode-frame";

const x = -22.89, y = 8.995;
const alabaster: Finish = { color: [.574, .529, .432], surface: .132 };

/** Turn a profile round the axis of the passage. Coordinates are radius,
 * depth and relative luminance. The stone, timber and bronze profiles
 * meet at the inner edge of the moon gate. */
function collar(m: AbodeFrame, paint: Finish, n: number, profile: Point[]) {
  const base = m.count;
  for (const [r,z,k] of profile) {
    const first = m.count;
    for (let i=0; i<n; ++i) {
      const a = i*Math.PI*2/n;
      m.point(x+r*Math.cos(a),y+r*Math.sin(a),z,paint,k,.63+.37*Math.sin(a)*Math.sin(a));
    }
    if (first!==base) m.join(first-n,first,n);
  }
}

function voussoir(m: AbodeFrame, a: number, span: number, light: number, low: boolean) {
  // Bevel the arrises on both sides of each wedge. The mortar behind
  // is continuous, including where the stone meets the circular reveal.
  const steps = low ? 2 : 4;
  const start = m.count;
  for (let i=-1; i<=steps+1; ++i) {
    const end = i===-1 || i===steps+1;
    const angle = a+span*(end ? (i<0 ? -.486 : .486) : .895*(i/steps-.5));
    const c = Math.cos(angle), s = Math.sin(angle);
    const front = 1.967-.043*Number(end)+.07*(light-1);
    const point = (r: number, z: number, k: number) =>
      m.point(x+r*c,y+r*s,z,alabaster,k*light*(end ? .65 : 1));
    point(3.323,1.856,.487);
    point(3.323,front-.04,.722);
    point(3.376,front,.92);
    point(4.104,front,1.09);
    point(4.16,front-.046,.938);
    point(4.16,1.853,.566);
    if (i!==-1) m.join(m.count-12,m.count-6,6);
  }
  m.cap(start,6);
  m.cap(m.count-6,6);
}

/** Paired, paper-lined lattice screens in the side walls. From the
 * stairs, the rear door is visible between them. From the pond the
 * first screen catches the eye through the arch. */
function* passage(m: AbodeFrame, n: number, low: boolean) {
  collar(m,granite,n,[[3.111,1.889,.98],[3.128,-.229,.76],[3.11,-3.046,.59],[3.113,-6.128,.76]]);
  for (const z of [.774,-2.529,-5.787]) {
    collar(m,cedar,n,[[3.14,z+.13,.48],[2.958,z+.13,.91],[2.903,z+.08,1],[2.903,z-.114,.83],[3.14,z-.13,.54]]);
    if (!low) collar(m,bronze,n,[[2.944,z+.053,.81],[2.871,z+.036,1.07],[2.871,z-.023,.93],[2.935,z-.042,.68]]);
    yield;
  }
  for (const side of [-1,1]) {
    const a = x+side*2.293, b = a-side*.146;
    for (const z of [-1.001,-4.244]) {
      const glow = z>-2 ? .96 : .57;
      m.box(ebony,a,y-.113,z,.32,3.857,2.753,.046,0,0,.67);
      m.box(paper,b,y,z,.115,2.874,2.123,0,0,0,glow);
      m.box(cedar,b,y-1.711,z,.196,.521,2.32,.038);
      for (const dz of [-1,1]) {
        m.box(cinnabar,b,y,z+dz*1.199,.24,3.771,.228,.034);
        m.box(cedar,b,y+dz*1.471,z,.249,.146,2.43,.021);
        m.box(gilt,b-side*.131,y+dz*1.455,z,.021,.038,2.081);
      }
      for (let j=-2; j<=2; ++j) {
        const deep = !(j%2);
        m.box(ebony,b-side*.083,y,z+j*.36,.078,2.87,deep ? .079 : .041);
        m.box(cedar,b-side*.089,y+j*.529,z,.075,deep ? .092 : .045,2.18);
      }
      for (const edge of [-1,1]) {
        const post = z+edge*1.376;
        m.box(ebony,a,y,post,.34,5.561,.212,.034);
        m.box(bronze,a,y-1.346,post,.391,.208,.295,.039);
      }
      yield;
    }
  }
  // The stone sill covers the seam with the original floor.
  m.box(slate,x,6.027,-1.75,2.99,.168,8.542);
  for (let i=0; i<9; ++i) {
    const z = 1.749-i*.898;
    m.box(granite,x,6.104,z,2.891,.165,.881,.033);
    for (const side of [-1,1]) m.box(cedar,x+side*1.437,6.209,z,.178,.247,.897,.037);
  }
  m.box(marble,x,6.124,2.304,3.517,.229,.463,.043);
  m.box(bronze,x,6.112,2.543,3.22,.046,.012);
}

/** A cut-stone facing fitted to the original 8.5 m opening.
 * Keep the plaque and the rear lattice door. */
export function* moonGate(m: AbodeFrame, low: boolean) {
  const n = low ? 48 : 80;
  const random = seededRandom(733);
  yield* passage(m,n,low);
  collar(m,mortar,n,[[3.049,1.859,.64],[4.28,1.846,.72]]);
  collar(m,granite,n,[[4.33,.415,.42],[4.331,1.848,.72],[4.271,1.969,1.24],[4.129,1.969,1.13],[4.117,1.862,.63]]);
  collar(m,marble,n,[[3.318,1.904,.54],[3.289,2.017,1.18],[3.162,2.063,1.17],[3.024,2.026,.79],[3.021,1.654,.86],[3.127,1.513,.63]]);
  collar(m,bronze,n,[[3.354,1.902,.63],[3.328,1.992,.97],[3.271,2.038,1.24],[3.242,2.031,.67]]);
  collar(m,gilt,n,[[3.12,2.054,.79],[3.091,2.083,1.12],[3.045,2.048,.84],[3.034,2.019,.71]]);
  yield;
  const span = Math.PI/13;
  for (let i=-10; i<=10; ++i) {
    const angle = Math.PI*.5+i*span;
    voussoir(m,angle,span,.84+.241*random(),low);
    if (!(i%4)) yield;
  }
  for (const side of [-1,1]) {
    const a = x+side*2.616;
    m.box(slate,a,6.182,1.4,1.421,.314,1.774,.067);
    m.box(granite,a,6.391,1.393,1.326,.184,1.584,.042);
    m.box(marble,a,6.537,1.394,1.196,.189,1.529,.037);
    m.box(bronze,a,6.666,1.394,1.12,.091,1.47,.027);
  }
}
