import type { GardenMesh, Tint } from "./garden-mesh";

export const RAD = Math.PI / 180;
export const cut: Tint = [.476,.436,.366];
export const grey: Tint = [.297,.289,.264];
export const slate: Tint = [.131,.139,.134];
export const red: Tint = [.246,.042,.021];
export const heart: Tint = [.146,.058,.025];
export const deep: Tint = [.048,.029,.02];
export const brass: Tint = [.493,.264,.073];
export const teal: Tint = [.048,.119,.108];

/** A local workshop at the rim of the taiji. r follows the radial
 * centreline, t the tangent to it. All elevations are in world metres.
 * Negative r faces the performance. */
export function bay(mesh: GardenMesh, degrees: number) {
  const c = Math.cos(degrees*RAD), s = Math.sin(degrees*RAD);
  function point(r: number, t: number) {
    return {x:-35+r*c-t*s,z:-485+r*s+t*c};
  }
  function vertex(
    r: number, t: number, y: number, tint: Tint, gain: number, nr: number, nt: number, up: number, stain: number,
  ) {
    mesh.vertex(-35+r*c-t*s,y,-485+r*s+t*c,tint,gain,c*nr-s*nt,up,s*nr+c*nt,stain);
  }

  /** Positive fall gives a beam sloping up along its long (radial)
   * axis, with the bearing faces at both ends still vertical. */
  function piece(
    r: number, t: number, y: number, length: number, breadth: number, height: number,
    colour: Tint, light: number, fall = 0, stain = .05,
  ) {
    const k = mesh.count;
    for (const side of [-1,1]) {
      const a = r + side*.5*length, b = y + side*.5*fall;
      vertex(a,t-breadth*.5,b-height*.5,colour,light*.47,side,-1,-.34,stain);
      vertex(a,t+breadth*.5,b-height*.5,colour,light*.47,side,1,-.34,stain);
      vertex(a,t+breadth*.5,b+height*.5,colour,light,side,1,.91,stain);
      vertex(a,t-breadth*.5,b+height*.5,colour,light,side,-1,.91,stain);
    }
    mesh.join(k,k+4,4);
    mesh.index.push(k,k+1,k+2,k,k+2,k+3);
    mesh.index.push(k+4,k+6,k+5,k+4,k+7,k+6);
  }
  return { point, vertex, piece };
}

export interface Point { x: number; z: number }
export function polar(degrees: number, r: number): Point {
  return { x: -35+r*Math.cos(degrees*RAD), z: -485+r*Math.sin(degrees*RAD) };
}

/** Worn lid over the existing structural bearing. A continuous dark bed
 * behind the four worn slopes keeps light from leaking through the joints. */
export function slab(
  m: GardenMesh, corners: Point[], y: number, tint: Tint, light: number, bevel: number,
) {
  const k = m.count;
  for (let i=0; i<4; i++) {
    const {x,z} = corners[i];
    const p = corners[(i+1)%4], q = corners[(i+3)%4];
    const u = bevel/Math.hypot(p.x-x,p.z-z), v = bevel/Math.hypot(q.x-x,q.z-z);
    const dx = (p.x-x)*u+(q.x-x)*v, dz = (p.z-z)*u+(q.z-z)*v;
    m.vertex(x,y-.022,z,tint,light*.37,-dx,bevel*.85,-dz,.51);
    m.vertex(x+dx,y,z+dz,tint,light,0,1,0,.18);
  }
  for (let i=0; i<4; i++) {
    const a = k+2*i, b = k+2*((i+1)%4);
    m.index.push(a,b,b+1,a,b+1,a+1);
  }
  m.index.push(k+1,k+3,k+5,k+1,k+5,k+7);
}

/** Rail with a weathered stone post, recessed timber handrail and
 * sill. The end posts are shared along a run of panels. */
export function parapet(
  m: GardenMesh, a: Point, b: Point, y: number, rise: number, last: boolean, low: boolean, shade=1,
) {
  const dx = b.x-a.x, dz = b.z-a.z, distance = Math.hypot(dx,dz);
  const c = dx/distance, s = dz/distance;
  const r = (a.x+35)*c+(a.z+485)*s, t = (a.z+485)*c-(a.x+35)*s;
  const { piece } = bay(m,Math.atan2(dz,dx)/RAD);
  const middle = r+distance*.5, z = y+rise*.5;
  function post(foot: number, ground: number) {
    piece(foot,t,ground+.055,.336,.32,.224,grey,.77*shade,0,.62);
    piece(foot,t,ground+.612,.194,.194,.976,cut,.9*shade);
    if (!low) {
      piece(foot,t,ground+.214,.272,.259,.128,grey,shade);
      piece(foot,t,ground+1.115,.245,.243,.109,grey,.88*shade);
      piece(foot,t,ground+1.235,.161,.161,.161,cut,shade);
    } else piece(foot,t,ground+1.147,.252,.252,.136,cut,shade);
  }
  post(r,y);
  if (last) post(r+distance,y+rise);
  piece(middle,t,z+.103,distance,.253,.196,grey,.68*shade,rise,.41);
  piece(middle,t,z+.314,distance,.129,.107,heart,.96*shade,rise);
  piece(middle,t,z+.958,distance,.176,.132,red,shade,rise);
  const count = low ? 3 : 5;
  for (let j=1; j<=count; ++j) {
    const h = j/(count+1);
    piece(r+h*distance,t,y+.624+h*rise,.076,.083,.595,heart,1.06*shade);
  }
  if (!low) piece(middle,t,z+.752,distance,.096,.088,red,.83*shade,rise);
}
