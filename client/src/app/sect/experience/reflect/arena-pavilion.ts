import { bay, brass, cut, deep, grey, heart, red, slate, teal } from "./arena-stonework";
import type { GardenMesh, Tint } from "./garden-mesh";

const jade: Tint = [.129,.262,.209], malachite: Tint = [.031,.237,.201], warm: Tint = [.369,.125,.044];
const turn = 2*Math.PI;
type Moulding = [radius: number, height: number, colour: Tint, light: number, up: number];

/** The pedestal and its overhanging lip share rings. Shading follows the
 * cut profile all the way round, even beneath the top of a table. */
function turned(
  m: GardenMesh, angle: number, r: number, t: number, y: number, n: number, profile: Moulding[],
) {
  const {vertex} = bay(m,angle);
  for (let k=0; k<profile.length; k++) {
    const [width,h,tint,shade,up] = profile[k];
    const start = m.count;
    for (let j=0; j<n; ++j) {
      const c = Math.cos(j*turn/n), s = Math.sin(j*turn/n);
      vertex(r+width*c,t+width*s,y+h,tint,shade,c,s,up,.08);
    }
    if (k) m.join(start-n,start,n);
  }
  const first = m.count-n;
  for (let j=1; j<n-1; ++j) m.index.push(first,first+j,first+j+1);
}

/** The original pavilion geometry has a hanging lattice fascia and
 * short red columns. Seat each shaft on a dark sill stone, then fit
 * the carved corner braces UNDER the lattice. Use the front apothem
 * and the true column circle, different for the four- and six-sided roofs. */
function* colonnade(m: GardenMesh, angle: number, center: number, low: boolean) {
  const main = angle===-45;
  const n = main ? 4 : 6, radius = main ? 2.8 : 2.4;
  const base = main ? 123.55 : 123.05, height = main ? 4.2 : 3.4;
  const column = .04*height+.06;
  const half = radius*Math.sin(Math.PI/n);
  const depth = radius*Math.cos(Math.PI/n);
  const under = base+height-.9*(.16*height+.15)-.12*height;
  for (let j=0; j<n; ++j) {
    const facing = j*360/n-90;
    const axis = j*turn/n-Math.PI*.5;
    const { piece } = bay(m,angle+facing);
    const r = center*Math.cos(axis), t = -center*Math.sin(axis)-depth;
    const a = r-half;
    piece(a,t,base+.031,3.55*column,3.55*column,.073,slate,.59);
    piece(a,t,base+.079,2.98*column,2.98*column,.063,grey,.83,0,.13);
    // A painted rail with a gilt bead on the upper arris. The strip
    // on the front of the judges' pavilion sits behind its plaque.
    piece(r,t,under-.049,2*half,.157,.115,teal,1.1);
    if (!low) piece(r,t-.075,under-.016,2*half,.039,.034,brass,.82);
    for (const s of [-1,1]) {
      const toe = r+s*(half-column+.037);
      const l = main ? .657 : .487;
      piece(toe-s*l*.5,t,under-.145,l,.178,.117,malachite,.99);
      piece(toe-s*l*.31,t,under-.233,l*.64,.171,.13,teal,1);
      if (!low) {
        piece(toe-s*l*.165,t,under-.346,l*.36,.16,.112,malachite,.74);
        piece(toe-s*l*.43,t-.088,under-.211,.78*l,.043,.041,brass,.93,s*.147);
      }
    }
    // Keep the outer casement clear of the stair-facing opening.
    if (main && j>0) {
      piece(r,t,base+.169,2*half,.149,.289,deep,1.12);
      piece(r,t,base+.845,2*half,.215,.132,red,.83);
      piece(r,t,base+.938,2*half,.239,.066,warm,.88);
      const count = low ? 7 : 11;
      for (let k=1; k<=count; ++k) {
        const u = r-half+2*half*k/(count+1);
        piece(u,t,base+.545,.087,.089,.532,heart,1.11);
      }
      if (!low) piece(r,t,base+.676,2*half,.105,.067,red,.87);
    }
    yield;
  }
}

/** The roof already has goose-neck benches on five sides. A drum
 * table in reach of the rear bench gives them human scale. */
function teaTable(m: GardenMesh, angle: number, center: number, low: boolean) {
  const r = center+.63;
  const sides = low ? 8 : 14;
  turned(m,angle,r,0,123.08,sides,[
    [.349,-.014,slate,.51,.1],[.327,.091,grey,.71,.96],
    [.21,.156,cut,.74,.54],[.161,.493,grey,.63,.11],
    [.289,.585,grey,.57,-.81],[.545,.616,heart,.74,-.71],
    [.55,.673,heart,1.15,.21],[.523,.695,warm,.87,4],
  ]);
  if (!low) {
    turned(m,angle,r,.16,123.775,9,[
      [.079,0,slate,.81,.17],[.119,.082,jade,1.39,.11],
      [.089,.158,jade,1.28,.71],[.053,.196,brass,.82,2.74],
    ]);
    for (const side of [-1,1]) turned(m,angle,r+.054*side,-.16+.094*side,123.775,6,[
      [.044,0,teal,1,.18],[.06,.087,cut,1.14,.28],[.05,.076,deep,.62,1.61],
    ]);
  }
}

/** A plain jade table screen and turned wooden mount at the back of
 * the open dais. Its round stone is recessed within two stepped rims. */
function screen(m: GardenMesh, center: number, low: boolean) {
  const {piece,vertex} = bay(m,-45);
  const r = center+1.49, y = 125.24;
  piece(r,0,123.631,.622,2.34,.171,deep,.83);
  piece(r,0,123.766,.419,2.11,.157,heart,1.09);
  piece(r,0,124.253,.319,1.69,.829,heart,.86);
  for (const s of [-1,1]) {
    piece(r,s*.92,124.633,.179,.131,1.814,heart,1.57);
    piece(r,s*.92,125.55,.21,.193,.105,brass,.74);
  }
  piece(r,0,124.613,.341,2.046,.12,red,.91);
  const cuts = low ? 16 : 28;
  function ring(width: number, offset: number, tint: Tint, light: number, slope: number) {
    const first = m.count;
    for (let i=0; i<cuts; ++i) {
      const c = Math.cos(turn*i/cuts), s = Math.sin(turn*i/cuts);
      vertex(r+offset,width*c,y+width*s,tint,light*(.92+.13*s),-1,slope*c,slope*s,.18);
    }
    return first;
  }
  let p = ring(.871,.094,deep,.98,3);
  for (const [w,d,tint,light,n] of [
    [.886,-.053,heart,1.24,2],[.848,-.119,warm,.91,.55],
    [.788,-.121,brass,1.17,.04],[.756,-.077,deep,.88,-2],
    [.722,-.052,teal,.96,.1],[.607,-.063,jade,1.47,.03],
  ] satisfies Moulding[]) {
    const q = ring(w,d,tint,light,n);
    m.join(p,q,cuts);
    p=q;
  }
  for (let j=1; j<cuts-1; ++j) m.index.push(p,p+j,p+j+1);
}

/** Keep the centre of the stair clear. A long hardwood writing table
 * faces the sword court between the front pillars and the screen. */
function bench(m: GardenMesh, center: number, low: boolean) {
  const {piece} = bay(m,-45);
  for (const s of [-1,1]) {
    for (const d of [-.287,.287]) {
      piece(center+d,s*1.218,123.944,.124,.118,.812,heart,1.26);
    }
    piece(center,s*1.218,123.816,.661,.091,.085,red,.72);
    piece(center,s*.964,124.189,.635,.107,.201,red,1.04);
  }
  piece(center,0,124.233,.664,2.611,.149,heart,1.04);
  piece(center,0,124.349,.882,2.929,.121,warm,1.03);
  if (!low) {
    piece(center-.447,0,124.358,.028,2.91,.028,brass,1.25);
    piece(center,.237,124.423,.51,.582,.04,cut,.91);
    for (const s of [-1,1]) {
      piece(center,s*1.385,124.443,.879,.113,.088,heart,1.36);
      turned(m,-45,center,s*.994,124.405,8,[
        [.117,0,deep,.92,.1],[.124,.113,brass,.74,.13],[.069,.165,brass,1.07,.84],
      ]);
    }
  }
}

export function* arenaPavilions(m: GardenMesh, low: boolean) {
  for (const [a,r] of [[-76,41.907],[-45,42.947],[-14,43.158]]) {
    yield* colonnade(m,a,r,low);
    if (a===-45) {
      screen(m,r,low);
      yield;
      bench(m,r,low);
    } else teaTable(m,a,r,low);
    yield;
  }
}
