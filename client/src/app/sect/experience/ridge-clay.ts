/** Modelling tools for glazed figures. Each is one tile, facing local +X.
 * The foot of the mould sits partly inside the curved ridge. Dimensions
 * are fractions of its nominal height, including the cap and the ears. */
import { BufferAttribute } from "three";
import { type Knot, type Pigment, tau, Workshop } from "./footgate-shop";

// Inlay codes are shared with the little stair gate. 11 is scale relief.
export const
  jade: Pigment = [10,61,47,2],
  moss: Pigment = [8,50,40,2],
  scale: Pigment = [11,66,52,11],
  tutty: Pigment = [24,95,71,2],
  blue: Pigment = [7,34,38,2],
  umber: Pigment = [38,24,9,2],
  ochre: Pigment = [142,74,11,2],
  honey: Pigment = [192,122,31,2],
  dark: Pigment = [3,9,8,2];
type Section = [x: number, y: number, radius: number, width: number, light?: number, z?: number];

export class Clay extends Workshop {
  readonly fine: boolean;
  readonly economy: boolean;

  constructor(fine: boolean, economy = false, large = false) {
    // Allocate to the size of an individual mould, not a complete
    // building. The single large mould contains the crest and seals.
    super(true,large ? (fine ? 12_000:4_000) : (economy ? 1_600:3_600),
      large ? (fine ? 21_000:7_000) : (economy ? 2_800:6_400));
    this.fine = fine;
    this.economy = economy;
  }

  /** Elliptical sections rising along +Y, or following the muzzle, wings
   * and cylindrical tile along +X. Use the two neighbouring sections at
   * each azimuth to include centre drift in the normal of a curved neck. */
  form(c: Pigment, n: number, rows: Section[], across = false) {
    if (this.economy) n = Math.max(4,Math.floor(n*.75));
    let last = 0;
    for (let j=0; j<rows.length; j++) {
      const [x,y,r,w,a=1,z=0] = rows[j];
      const prev = rows[j ? j-1 : j], next = rows[j+1] ?? rows[j];
      let first = 0;
      if (!r) {
        const up = j ? 1 : -1;
        first = this.point(x,y,z,across ? up:0,across ? 0:up,0,c,a);
      } else for (let k=0; k<n; k++) {
        const angle = tau*k/n, u = Math.cos(angle), v = Math.sin(angle);
        const dr = (next[2]-prev[2])*u;
        const dx = next[0]-prev[0]+(across ? 0:dr);
        const dy = next[1]-prev[1]-(across ? dr:0);
        const dz = (next[5]??0)-(prev[5]??0)+(next[3]-prev[3])*v;
        const tx = across ? 0:-r*v, ty = across ? r*v:0, tz = w*u;
        const b = this.point(x+(across ? 0:r*u),y-(across ? r*u:0),z+w*v,
          dy*tz-dz*ty,dz*tx-dx*tz,dx*ty-dy*tx,c,a);
        if (!k) first = b;
      }
      if (j) for (let k=0; k<n; k++) {
        const i = (k+1)%n;
        if (!r) this.tri(last+k,first,last+i);
        else if (!prev[2]) this.tri(last,first+k,first+i);
        else this.quad(last+k,first+k,first+i,last+i);
      }
      last = first;
    }
  }

  bump(c: Pigment, x: number, y: number, z: number, rx: number, ry: number, rz: number,
       light = 1, n = this.fine ? 8:6) {
    const f = .707107;
    this.form(c,n,[
      [x,y-ry,0,0,light*.61,z],
      [x,y-ry*f,rx*f,rz*f,.83*light,z],
      [x,y,rx,rz,light,z],
      [x,y+ry*f,rx*f,rz*f,light,z],
      [x,y+ry,0,0,light,z],
    ]);
  }

  // The notches and highlights on paired fins follow the same profile.
  pair(c: Pigment, path: Knot[], n = this.fine ? 6:4, light = 1) {
    if (this.economy) n = 4;
    this.sweep(path,n,c,light);
    this.sweep(path.map(([x,y,z,r])=>[x,y,-z,r]),n,c,light);
  }

  seat() {
    // Overlapping clay cylinders, like the half-round course below.
    // The projecting lip overhangs the next tile by a thumb's breadth.
    const rows: Section[] = [
      [-.325,-.064,0,0,.49],
      [-.325,-.064,.151,.179,.74],
      [-.301,-.064,.16,.188,.93],
      [-.269,-.064,.16,.188,.94],
      [-.258,-.064,.151,.176,.68],
      [.254,-.064,.151,.176,.84],
      [.266,-.064,.163,.19,.89],
      [.302,-.064,.163,.19,.96],
      [.321,-.064,.146,.17,.75],
      [.321,-.064,0,0,.45],
    ];
    this.form(moss,this.fine ? 14:8,this.fine ? rows : [rows[0],rows[1],rows[5],rows[6],rows[8],rows[9]],true);
  }

  /** Ten to twenty castings share one mould, so retain only the used
   * geometry and put the two small material parameters in bytes. */
  cast() {
    const g = this.finish();
    const trim = g.attributes.inlay;
    const detail = new Uint8Array(trim.count*2);
    for (let i=0; i<trim.count; i++) {
      detail[2*i] = trim.getZ(i);
      detail[2*i+1] = Math.min(255,Math.round(255*trim.getW(i)));
    }
    g.deleteAttribute("inlay");
    g.setAttribute("clay",new BufferAttribute(detail,2));
    for (const name of ["color","normal","position"]) {
      const a = g.attributes[name];
      g.setAttribute(name,new BufferAttribute(a.array.slice(),3,a.normalized));
    }
    g.setIndex(new BufferAttribute(g.index!.array.slice(),1));
    return g;
  }
}
