import type { Pigment } from "./footgate-shop";
import {
  bark, bronze, cedar, cinnabar, earth, enamel, gauze, gilt, jade,
  pages, patina, pen, recess, shade, shoulder, silk, type Storey, upright, walnut,
} from "./scripture-plan";
import type { Timber } from "./scripture-timber";

const bindings: Pigment[] = [
  [7,14,22,15],[65,22,8,15],[22,27,11,15],[69,41,14,15],[17,9,5,15],[24,13,16,15],
];

/** Real paper leaves sit behind a deep lattice. On the reading floors
 * the leaves turn in on their jambs so one can see the room beyond.
 * Keeping a consistent paper scale matters even in the little dormers. */
function leaf(w: Timber, x: number, base: number, width: number, h: number,
              turned: boolean, ground: boolean) {
  const l = x-.5*width, r = x+.5*width;
  const p = base+h;
  const b = ground ? base+.52:base+.146;
  w.panel(x,b,0,width,p-b,turned ? gauze:silk,.98,6,6);
  for (const u of [l,r]) w.block(u,(base+p)*.5,.033,.079,h,.118,walnut,.84);
  for (const y of [b,p-.047]) w.block(x,y,.036,width,.105,.126,walnut,.91);
  w.block(x,.5*(base+b),.006,width,b-base,.105,ground ? earth:bark,.77);
  if (ground && !w.low) {
    w.block(x,base+.289,.076,width-.18,.306,.052,cinnabar,.83,.019);
    w.turn(x,b+.139,.057,[[.061,0],[.065,.017],[.044,.026],[.017,.033],[0,.048]],10,bronze,true);
  }
  const lo = b+.325, hi = p-.391;
  const bars = w.low ? 4:6;
  for (let j=1; j<bars; j++) {
    const u = l+j*width/bars;
    w.link(u,b,u,p-.026,.039,.031,.056,walnut,.97);
  }
  if (h<1.08) return;
  for (const y of [lo,hi]) {
    w.link(l,y,r,y,.067,.047,.063,walnut,.96);
    if (w.low) continue;
    const sign = y===lo ? -1:1;
    const a = y+.107*sign, v = y+.202*sign;
    w.link(l+.036*width,a,r-.036*width,a,.062,.027,.049,earth,.89);
    for (const d of [-1,1]) {
      const u = x+.5*d*width;
      w.link(u,a,u-d*.134*width,v,.062,.029,.049,cedar,.88);
    }
    w.link(l+.134*width,v,r-.134*width,v,.062,.026,.046,walnut,.86);
  }
}

function scrollCase(w: Timber, x: number, z: number, width: number, k: number, sign: number) {
  const low = .37, levels = 4, gap = .409;
  const l = x-width*.5, r = l+width;
  const seed = k*9+sign*11;
  for (const u of [l,r]) w.block(u,1.134,z,.097,1.966,.393,bark,.9);
  for (let j=0; j<=levels; j++) {
    const y = low+j*gap;
    w.rail(x,y,z+.033,width+.094,.069,.474,walnut,.96,.014);
    if (j===levels) continue;
    const count = w.low ? 3:5+(seed+j)%2;
    const step = (width-.119)/count;
    if ((j+k+sign*2)%3===0) {
      for (let h=0; h<3; h++) {
        const u = x+Math.sin(seed+h)*width*.039;
        w.block(u,y+.081+.09*h,z,.79*width,.073,.33,bindings[(h+j+k)%bindings.length],.94);
        w.panel(u,y+.055+.09*h,z+.167,.76*width,.051,pages,.98);
      }
      continue;
    }
    for (let i=0; i<count; i++) {
      const a = seed+i*7+j*11;
      const u = l+.0595+(i+.48)*step;
      const h = .201+.061*Math.sin(a*1.78)+.058*Math.abs(Math.cos(a));
      const d = z+.182+.022*Math.cos(a*.41);
      const c = bindings[Math.abs(a+3*k)%bindings.length];
      w.block(u,y+.035+h*.5,d-.143,step*.948,h,.286,c,.93);
      if (!w.low && i%3!==1) w.panel(u,y+.035+h*.45,d+.002,.38*step,.46*h,pages,.96);
    }
  }
  w.rail(x,2.062,z+.051,width+.156,.078,.529,earth,.98,.011);
}

function desk(w: Timber, z: number, k: number, width: number) {
  const span = .688*width;
  for (const d of [-1,1]) {
    const x = d*span*.795;
    w.block(x,.424,z,.103,.816,.374,cinnabar,.84);
    w.block(x,.119,z,.167,.115,.429,patina,.76,.014);
  }
  w.rail(0,.756,z,1.66*span,.131,.405,walnut,.87,.023);
  w.rail(0,.876,z,2*span,.115,.643,cedar,1.09,.023);
  const x = k===3 ? -.386:.332;
  w.turn(x,.924,z+.088,[[.122,0],[.129,.067],[.079,.11],[.074,.204],[.097,.23],[.086,.256],[0,.256]],
    w.low ? 6:12,jade);
  for (const d of [-1,0,1]) {
    const h = 1.399+.075*d;
    w.link(x,1.145,x+.087*d,h,z+.086,.021,.023,pen,.94);
  }
  // Open volume, two inclined stacks of leaves and a raised spine.
  for (const d of [-1,1]) {
    const a = -x*.42, b = a+.215*d;
    const left = Math.min(a,b), right = Math.max(a,b);
    const l = left===a ? 1.006:.965, r = left===a ? .965:1.006;
    w.face([left,l,z+.21],[right,r,z+.21],[right,r,z-.103],[left,l,z-.103],pages,1.14);
    w.face([left,.933,z+.21],[right,.933,z+.21],[right,r,z+.21],[left,l,z+.21],pages,.93);
  }
  if (!w.low) w.rail(-.42*x,.943,z+.064,.459,.025,.333,pen,.87,.006);
}

function lantern(w: Timber, x: number, y: number, z: number, top: number, r: number) {
  w.block(x,.5*(y+top),z,.021,top-y,.021,patina,.9);
  const n = w.low ? 8:16;
  w.turn(x,y,z,[[.79*r,-r],[r,-.61*r],[1.04*r,0],[r,.61*r],[.79*r,r]],n,shade);
  w.turn(x,y,z,[[0,-1.4*r],[.41*r,-1.3*r],[.47*r,-1.08*r],[.88*r,-r],[.91*r,-.872*r]],n,bronze);
  w.turn(x,y,z,[[.91*r,.811*r],[1.07*r,.923*r],[1.114*r,1.024*r],[.833*r,1.134*r],[.484*r,1.317*r],[.29*r,1.46*r],[0,1.51*r]],n,patina);
  if (w.low) return;
  w.turn(x,y,z,[[.998*r,-.682*r],[1.03*r,-.643*r],[.957*r,-.593*r]],n,gilt);
  // Silk fringe, gilt ferrule and a knotted cord. The brush hangs
  // clear of the handrail and of the reading desk inside.
  w.turn(x,y,z,[[0,-2.637*r],[.241*r,-2.637*r],[.089*r,-1.959*r],
    [.054*r,-1.837*r],[.052*r,-1.329*r]],7,cinnabar);
  w.turn(x,y,z,[[.099*r,-1.983*r],[.137*r,-1.868*r],[.109*r,-1.767*r],
    [.176*r,-1.632*r],[.141*r,-1.49*r],[.065*r,-1.431*r]],7,gilt);
}

function chamber(w: Timber, s: Storey, back: number) {
  const { k,z,window,width } = s;
  const full = width+.157, inner = back*shoulder-.018;
  w.panel(0,0,back,inner*2,window+.279,recess,1.2,8,8);
  w.face([-full,.039,z],[full,.039,z],[inner,.039,back],[-inner,.039,back],walnut,.68);
  w.face([-inner,window,back],[inner,window,back],[full,window,z],[-full,window,z],bark,.63);
  for (const sign of [-1,1]) {
    const l = -sign*full, r = -sign*inner;
    if (sign<0) w.face([r,0,back],[l,0,z],[l,window,z],[r,window,back],walnut,.79);
    else w.face([l,0,z],[r,0,back],[r,window,back],[l,window,z],walnut,.79);
    const wide = .68*inner;
    scrollCase(w,sign*(inner-.516*wide),back+.528,wide,k,sign);
    const mx = .31*sign*inner;
    w.link(mx,.064,mx,window,back+.026,.047,.06,pen,.8);
  }
  for (const t of [.28,.762]) w.link(-inner,t*window,inner,t*window,back+.042,.041,.044,pen,.79);
  desk(w,z-.822,k,width);
  lantern(w,k===3 ? .284:-.239,window-.561,z-1.056,window+.055,.182);
}

export function rooms(w: Timber, s: Storey) {
  const { k,floor,z,open,width,window,sill,head } = s;
  w.place(0,floor);
  const b = k ? sill-.153:.15;
  w.block(0,.5*b,z-.082,width*2.03,b,.208,earth,.8);
  if (!open) {
    w.place(0,floor,z-.134);
    for (const d of [-1,1]) leaf(w,.481*d*width,b,.959*width,window-b,false,!k);
    w.place(0,floor);
    if (!w.low) w.rail(0,b,z+.118,2*width,.107,.234,cedar,.88,.019);
    return;
  }
  chamber(w,s,z-1.994);
  // Housed transom above the opening. The architrave leaves enough
  // room for a bar to carry a lantern in front of the shelves.
  w.link(-width,window-.034,width,window-.034,z-.024,.142,.163,walnut,.83);
  const h = window-b;
  for (const d of [-1,1]) {
    const x = d*(width-.195);
    w.block(x,b+.5*h,z-.061,.111,h,.168,upright,.92);
    if (!w.low) {
      w.block(x,b+.44*h,z+.031,.118,.155,.042,bronze,.77,.013);
      w.turn(x,b+.44*h,z+.047,[[.029,0],[.027,.017],[0,.03]],7,gilt,true);
    }
    w.place(d*(width-.147),floor,z-.095,-d*1.412);
    leaf(w,-d*.301*width,b,.602*width,h,true,false);
    w.place(0,floor);
  }
  // A small second lantern hangs beyond the reveal, just under the
  // eaves. Its colour follows this school's existing idle light wave.
  const d = k===3 ? -1:1;
  const x = d*(width+.271), high = head-.712;
  w.block(x,head-.084,z+.355,.066,.104,.492,enamel,.86,.012);
  lantern(w,x,high,z+.527,head-.074,.169);
}
