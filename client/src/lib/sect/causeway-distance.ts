import lightBook from "./causeway-light.json";
import type { StairBuilder, Tint } from "./causeway-stairs";
import type { RailPoint } from "./causeway-route";
import type { Support } from "./causeway-braces";

const sunAxis = [1, 0, -1, 0], crossAxis = [0, 1, 0, -1];
const dark: Tint = [.078,.039,.021];
const light: Tint = [.168,.094,.049];
const slate: Tint = [.109,.092,.081];
const cold: Tint = [.039,.042,.046];

type Column = (p: RailPoint, offset: number, cuts: [number, number, number, Tint, number][]) => void;

/** The middle and upper bridges are visible from the opposite mountain.
 * Match angular faces to the same sun and horizon samples as the full
 * shafts, leaving shadowed corners, a broken outline and a dark base.
 * This lives in the parapet proxy so it retires in the same draw. */
export function distantBearing(
  w: StairBuilder, column: Column, id: string, revision: string, index: number,
  p: RailPoint, data: number[], faces?: Uint8Array, seat?: Support,
) {
  const source = lightBook.sections[id as keyof typeof lightBook.sections];
  const sample = source?.samples[index];
  if (source?.revision !== revision || !sample) return;
  const { rows } = sample;
  const book = atob(sample.light);
  const x = data[4]/200, z = data[5]/200, drop = data[7]/100;
  const foot = data[6]/200, taper = (foot/x-1)/drop;
  const a = x*(1+3.9*taper), b = z*(1+3.9*taper);
  const balcony = x > 1.95;
  const steps = drop > 37 ? 12 : 8;
  const first = w.count;
  // On Low the proxy has no weather shader. Light the Abode by its own
  // moon, which has taken over by the time the ascent comes into view.
  const afterDark = !faces && id === "abode";
  const mx = 1839.3-p.x, mz = -5940.5-p.z;
  const moon = afterDark ? 1/Math.hypot(mx,1708.2-p.y,mz) : 0;
  for (let i = 0; i <= steps; i++) {
    const d = drop - (drop-.18)*i/steps;
    const span = x*(1+d*taper)+.18, depth = z*(1+d*taper)+.18;
    // Two independently lit edges at each bevel. Cut the corners back
    // a hand's breadth so the exposed angle catches light on the turn.
    const at = Math.min(rows-1,Math.round((rows-1)*d/drop));
    for (let side = 0; side < 4; side++) {
      const nx = sunAxis[side], nz = crossAxis[side];
      const key = Math.max(0,nx*(-.944*p.nx+.307*p.nz) + nz*(.944*p.nz+.307*p.nx));
      const blue = Math.max(0,(mx*(nx*p.nx-nz*p.nz)+mz*(nx*p.nz+nz*p.nx))*moon);
      for (let k = 0; k < 2; k++) {
        const j = side*lightBook.columns+k*(lightBook.columns-1);
        const offset = 2*(j*rows+at);
        const sky = (.19+.81*book.charCodeAt(offset+1)/255)*.96;
        const sun = key*(.042+.958*book.charCodeAt(offset)/255);
        const stone = .88 + .18*Math.sin(164.07*i+97*index-33*j);
        const shade = i === 0 ? .52 : i === steps ? .46 : stone;
        const u = (side%2 ? depth : span);
        const v = ((side%2 ? span : depth)-.14)*(k ? 1 : -1);
        const tint: Tint = afterDark
          ? [.0252*sky+.033*blue,.0299*sky+.040*blue,.037*sky+.046*blue]
          : [.068*sky+.404*sun,.068*sky+.219*sun,.066*sky+.1*sun];
        w.vertex(p,nx*u-nz*v,-d,nz*u+nx*v,tint,shade);
      }
    }
    if (i) w.join(w.count-16,8,true);
  }
  faces?.fill(2,first,w.count);
  column(p,0,[
    [-4.2,a+.16,b+.16,cold,.44],
    [-3.87,a+.42,b+.42,light,1.39],
    [-3.56,a+.43,b+.43,slate,1.64],
    [-3.4,a+.17,b+.17,cold,.48],
  ]);
  column(p,0,[
    [-.3,x+.18,z+.18,cold,.47],
    [.09,x+.84,z+.38,light,1.41],
    [.56,x+.93,z+.4,dark,.75],
    [.78,balcony ? 2.65 : 3.38,z+.44,slate,1.02],
    [1.34,balcony ? 2.65 : 3.47,z+.47,dark,.93],
    [1.55,balcony ? 2.67 : 4.14,z+.54,slate,1.86],
    [balcony ? 1.69 : 2.18,balcony ? 2.67 : 4.14,z+.53,cold,.74],
  ]);
  if (!seat?.[0]) return;
  const level = -seat[0], half = x*(1-level*taper), width = z*(1-level*taper);
  column(p,0,[
    [level-.53,half+.19,width+.19,cold,.72],
    [level-.08,half+.56,width+.56,slate,.87],
    [level+.24,half+.56,width+.56,slate,1.19],
    [level+.27,half+.08,width+.08,cold,.89],
  ]);
  for(const sign of [-1,1]){
    const reach = sign < 0 ? seat[1] : seat[3], h = sign < 0 ? seat[2] : seat[4];
    if (!reach) continue;
    column(p,sign*reach,[[h-.84,.32,3.32,dark,.87],[h,.31,3.32,light,.87]]);
    for (const side of [-1,1]) {
      for (const [u,y] of [[half+.28,level],[reach,h-.53]]) {
        for (const j of [-1,1]) for (const k of [j,-j]) {
          w.vertex(p,u*sign+k*.31,y,side*2.33+j*.31,dark,1+.19*j);
        }
      }
      w.join(w.count-8,4,true);
    }
  }
}
