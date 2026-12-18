import { BufferAttribute, BufferGeometry } from "three";

// Cut in metres at the Mountain Gate. The two moulds share y = 0 at
// paving level. The posts rise 1.342 m, the measured height of the
// original lotus caps. Each tuple is height, half breadth, sky access.
// The short turned vases under a continuous grip follow the Meridian
// Gate photograph credited in docs/scene/flight-references.md.
type Course = [y: number, radius: number, exposure: number];
const board = 0, grip = 1, vase = 2, corbel = 3, shaft = 4, blossom = 5;

class Mould {
  positions: number[] = [];
  finish: number[] = [];
  indices: number[] = [];

  point(x: number, y: number, z: number, light: number, role: number) {
    this.finish.push(Math.round(light*255), role);
    this.positions.push(x,y,z);
  }

  // Both lathes and clipped square courses wind from +Z towards +X.
  // Their lower faces are bedded in the previous course.
  belt(count: number) {
    const a = this.positions.length/3 - 2*count;
    for (let j = 0; j < count; j++) {
      const k = a + j, l = a + (j+1)%count;
      this.indices.push(k,l,k+count, k+count,l,l+count);
    }
  }

  lid(count: number) {
    const start = this.positions.length/3 - count;
    for (let i = 1; i < count-1; i++) this.indices.push(start,start+i,start+i+1);
  }

  turn(x: number, sides: number, profile: Course[], role: number) {
    for (let i = 0; i < profile.length; i++) {
      const [y,r,light] = profile[i];
      for (let j = 0; j < sides; j++) {
        const a = j*2*Math.PI/sides;
        // Six overlapping petals below the bud. The upper lobes taper
        // towards a short, worn tip instead of ending at a sharp point.
        const flute = role === blossom && sides >= 12 && j%2 ? Math.min(.009,r*.061) : 0;
        this.point(x + (r-flute)*Math.sin(a), y, (r-flute)*Math.cos(a), light, role);
      }
      if (i) this.belt(sides);
    }
    this.lid(sides);
  }

  block(x: number, courses: [number,number,number,number][], role: number, clipped = false) {
    const start = this.positions.length/3;
    for (let i = 0; i < courses.length; i++) {
      const [y,w,r,light] = courses[i];
      const edge = .019;
      for (const side of [1,-1]) {
        this.point(x-side*(w-(clipped ? edge : 0)), y, side*r, light, role);
        this.point(x+side*(w-(clipped ? edge : 0)), y, side*r, light, role);
        if (clipped) {
          this.point(x+side*w, y, side*(r-edge), light, role);
          this.point(x+side*w, y, -side*(r-edge), light, role);
        }
      }
      if (i) this.belt(clipped ? 8 : 4);
    }
    // The underside of each bracket remains visible beside the vase neck.
    if (role === corbel) this.indices.push(start,start+2,start+1, start,start+3,start+2);
    this.lid(clipped ? 8 : 4);
  }

  // Sweep one section through the bay. The end faces are embedded in
  // the pillars. The flat underside is visible through the three openings.
  length(profile: Course[], role: number) {
    const first = this.positions.length/3;
    for (const side of [1,-1]) {
      for (let i = 0; i < profile.length; i++) {
        const [y,r,light] = profile[side > 0 ? i : profile.length-1-i];
        for (const end of [-1,1]) this.point(end*1.05, y, side*r, light, role);
      }
    }
    const last = this.positions.length/3;
    for (let i = first; i < last; i += 2) {
      const j = i+2 === last ? first : i+2;
      this.indices.push(i,i+1,j, i+1,j+1,j);
    }
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(Float32Array.from(this.positions),3));
    g.setAttribute("stoneCut", new BufferAttribute(Uint8Array.from(this.finish),2));
    g.setIndex(new BufferAttribute(Uint16Array.from(this.indices),1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

export function balustradePost(detailed: boolean, compact = false) {
  const post = new Mould();
  const courses: Course[] = detailed ? [
    [-.042,.169,.42],[.079,.169,.85],[.107,.155,.97],[.117,.143,.58],
    [.132,.136,.71],[.928,.136,.99],[.936,.131,.81],[.950,.133,.97],
    [.978,.123,.99],[1.011,.096,.79],[1.019,.085,.53],
  ] : [[-.042,.16,.48],[.104,.16,.83],[.132,.136,.75],[.941,.136,.98],[1.017,.094,.69]];
  post.block(0,courses.map(([y,w,l]) => [y,w,w,l]),shaft,detailed && !compact);
  post.turn(0,detailed && !compact ? 12 : 8,detailed && !compact ? [
    [1.007,.082,.55],[1.026,.114,.72],[1.055,.130,.87],[1.102,.128,.97],
    [1.117,.101,.62],[1.127,.098,.48],[1.141,.124,.74],[1.166,.139,.85],
    [1.216,.139,.98],[1.253,.121,1],[1.303,.051,1],[1.324,.034,.97],[1.342,.026,1],
  ] : [[1.004,.084,.6],[1.062,.129,.9],[1.117,.102,.69],[1.166,.136,.78],
    [1.226,.136,.99],[1.301,.055,1],[1.342,.022,1]],blossom);
  return post.geometry();
}

export function balustradePanel(detailed: boolean, compact = false) {
  const panel = new Mould();
  // Projecting sill, recessed board and drip edge under the pierced work.
  panel.length(detailed ? [
    [-.034,.149,.35],[.078,.149,.86],[.111,.137,.94],[.119,.115,.78],
    [.121,.084,.51],[.150,.088,.76],[.446,.088,.93],[.457,.085,.82],
    [.468,.104,.71],[.492,.108,.88],[.511,.093,.99],
  ] : [[-.034,.143,.39],[.102,.143,.89],[.132,.086,.69],[.49,.086,.94],[.511,.081,.97]], board);
  // A double bead on the underside of the rounded rail catches grazing sun.
  panel.length(detailed ? [
    [.754,.077,.44],[.763,.094,.73],[.782,.094,.93],[.788,.083,.75],
    [.797,.080,.71],[.805,.102,.9],[.828,.108,.97],[.862,.103,.99],
    [.888,.081,1],[.907,.041,1],[.911,.019,1],
  ] : [[.754,.076,.58],[.819,.105,.97],[.873,.094,1],[.906,.047,1]],grip);
  for (const sign of [-1,1]) {
    const x = .352*sign;
    // The flared capital bears against the carved stone above it.
    panel.turn(x,detailed && !compact ? 8 : 5,detailed && !compact ? [
      [.503,.075,.51],[.527,.083,.72],[.555,.063,.79],[.590,.073,.84],
      [.632,.090,.92],[.653,.073,.73],[.666,.081,.59],[.693,.084,.46],
    ] : [[.502,.079,.49],[.564,.062,.7],[.639,.088,.88],[.689,.072,.48]],vase);
    panel.block(x,detailed && !compact ? [
      [.675,.089,.076,.55],[.694,.114,.082,.72],[.711,.167,.079,.77],
      [.737,.196,.074,.8],[.772,.199,.071,.61],
    ] : [[.671,.086,.072,.54],[.732,.172,.077,.78],[.767,.173,.072,.62]],corbel);
    // A half bracket beds into the shaft on each side. On the compact
    // profile the ends of the grip sit directly in the mortises.
    if (detailed && !compact) panel.block(sign*.994,[
      [.679,.048,.06,.49],[.707,.072,.069,.78],[.721,.105,.072,.81],[.765,.122,.069,.57],
    ],corbel);
  }
  return panel.geometry();
}
