import { BufferAttribute, Vector3, type Mesh } from "three";
import { type AbodeFrame, bronze, gilt, granite, marble, mortar, paper, slate } from "./abode-frame";
import { MUSIC_COURT } from "./abode-site";

/** Leave the qin, strings, pegs, flute and erhu exactly where the artist
 * placed them. The white drum stools and six slabs supporting the qin
 * occupy one independent span in both exports. */
export function removeSeats(target: readonly Mesh[]) {
  const m = target.find(o => o.geometry.index?.count === 19776);
  if (!m) return false;
  const { index, attributes: { position } } = m.geometry;
  if (!index || position?.count !== 7081) return false;
  const point = new Vector3();
  for (const [i,x,y,z] of [
    [3784,193.003,249.934,-1343.566], [4557,190.749,249.967,-1344.857],
    [5330,194.987,251.293,-1345.738], [5594,192.623,251.308,-1345.834],
  ]) {
    point.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld);
    if (Math.abs(x-point.x)+Math.abs(y-point.y)+Math.abs(z-point.z)>.024) return false;
  }
  const drop = 9714, keep = 15774;
  const a = index.array;
  for (let i = 0; i < a.length; ++i) {
    if ((i>=drop && i<keep) !== (a[i]>=3784 && a[i]<5595)) return false;
  }
  a.copyWithin(drop,keep);
  m.geometry.setIndex(new BufferAttribute(a.subarray(0,drop+a.length-keep),1));
  return true;
}

function stool(m: AbodeFrame, x: number, z: number, low: boolean) {
  const sides = low ? 12 : 22;
  m.turn(granite,x,z,[
    [.068,.561,.37],[.129,.623,.51],[.17,.617,.67],[.193,.588,.88],[.211,.53,.63],
    [.241,.52,.71],[.31,.618,.86],[.52,.664,1.02],[.63,.637,.91],[.72,.555,.73],[.769,.548,.55],
  ],sides);
  m.turn(bronze,x,z,[[.73,.556,.84],[.77,.579,.91],[.797,.571,.79]],sides);
  m.turn(marble,x,z,[[.786,.603,.58],[.827,.677,.83],[.914,.673,.91],[.956,.601,1.09]],sides);
  // The pale stone has a thin ring set into the crown. Let its centre
  // catch the sky, and the recess under the seat stay dark.
  m.turn(slate,x,z,[[.942,.521,.74],[.96,.503,.72]],sides);
  m.turn(marble,x,z,[[.952,.47,.87],[.966,.449,.97]],sides);
  if (low) return;
  for (let i=0; i<12; ++i) {
    const a = i*Math.PI/6, c = Math.cos(a), s = Math.sin(a);
    m.box(slate,x+.648*c,.477,z+.648*s,.061,.176,.121,.019,0,a);
    m.box(bronze,x+.681*c,.477,z+.681*s,.021,.087,.069,.005,0,a);
  }
}

/** Two carved drum stools. The table rests on trestles which pass
 * through the top, following the original qin's angle and height. */
export function* musicTable(m: AbodeFrame, low: boolean) {
  stool(m,-16.95,16.08,low);
  yield;
  stool(m,-14.39,15.6,low);
  yield;
  const { turn } = MUSIC_COURT;
  const x = -15.095, z = 14.02;
  m.box(marble,x,1.487,z,2.948,.211,1.477,.049,0,turn);
  m.box(slate,x,1.337,z,2.772,.111,1.322,.021,0,turn);
  m.box(bronze,x,1.394,z,2.871,.027,1.393,.008,0,turn);
  for (const side of [-1,1]) {
    const a = x+side*.889, b = z-side*.619;
    m.box(granite,a,.098,b,.662,.223,1.426,.043,0,turn);
    m.box(marble,a,.249,b,.503,.121,1.314,.027,0,turn);
    m.box(granite,a,.767,b,.319,1.023,1.148,.038,0,turn);
    m.box(marble,a,1.231,b,.442,.174,1.29,.039,0,turn);
    m.box(granite,x-side*.328,1.162,z-side*.472,1.91,.276,.141,.029,0,turn);
    m.box(slate,x-side*.369,1.159,z-side*.531,1.64,.16,.038,.015,0,turn);
  }
}

/** The low limestone pad is independent of the interactive furniture.
 * A roofed lamp at the back corner lights the instrument from the side. */
export function* musicCourt(m: AbodeFrame) {
  const { turn, x, z, width, depth } = MUSIC_COURT;
  const c = Math.cos(turn), s = Math.sin(turn);
  m.box(mortar,x,-.092,z,width,.213,depth,.024,0,turn);
  for (let j=0; j<4; ++j) {
    let left = 0;
    const d = depth/4, v = (j-1.5)*d;
    while (left < width-.05) {
      const span = (left || !(j%2)) ? width/4 : width/8;
      const w = Math.min(span,width-left);
      const u = left + (w-width)*.5;
      m.box(granite,x+c*u-s*v,.037,z+s*u+c*v,w-.017,.174,d-.018,.031,0,turn,.78);
      left+=w;
    }
    yield;
  }
  const a = -13.37, b = 11.93;
  m.box(slate,a,.16,b,.84,.32,.84,.064);
  m.turn(granite,a,b,[[.27,.36,.62],[.41,.313,.96],[.46,.187,.74],[1.17,.158,.91],[1.31,.351,1.08]],8);
  m.box(granite,a,1.329,b,.779,.151,.779,.029);
  m.box(bronze,a,1.423,b,.613,.068,.613,.019);
  m.box(paper,a,1.704,b,.463,.532,.463,0,0,0,.74);
  for (const dx of [-.233,.233]) for (const dz of [-.233,.233]) {
    m.box(bronze,a+dx,1.701,b+dz,.079,.562,.079,.012);
  }
  m.box(bronze,a,1.718,b,.518,.038,.518);
  m.box(slate,a,2.008,b,.884,.143,.884,.028);
  m.turn(granite,a,b,[[2.034,.598,.69],[2.176,.381,.94],[2.25,.132,1.1]],8);
  m.turn(gilt,a,b,[[2.19,.092,.79],[2.327,.103,.86],[2.441,.013,1.27]],8);
}
