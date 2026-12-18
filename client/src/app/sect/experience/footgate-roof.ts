import {
  brass, bronze, celadon, clay, gold, green, ink, iron, wood,
  type Knot, type Pigment, type Ring, type Workshop,
} from "./footgate-shop";

// 42 pans across each long face and 12 on the ends. The four slopes
// meet at the same arris. Rise increases towards the main ridge. The
// corners are turned up on both axes, including the rafters underneath.
const pitch = .28, depth = 6*pitch;
const enamel: Pigment = [9,48,38,2];
const clink: Pigment = [10,46,36,6], tip: Pigment = [14,61,44,7];

function surface(x: number, d: number, hip: boolean, ridge: number) {
  const across = hip ? ridge+d : Math.abs(x);
  const curl = Math.max(0, across-ridge) * (hip ? x : d) / (depth*depth);
  const shoulder = across / (ridge+depth);
  return 9.136 - 1.262*d + .294*d*d + .708*curl*curl + .085*shoulder**4;
}

// Cross-section of interlocking flat and round tile. The final two
// values are the tangent of the profile and the exposure of the clay.
type Sample = [number, number, number, number];
const full: Sample[] = [
  [0,.111,0,1.008], [.135,.098,-.79,.91], [.194,.063,-2.85,.66],
  [.206,.02,-.64,.41], [.31,.009,-.265,.74], [.5,0,0,.9],
  [.69,.009,.265,.74], [.794,.02,.64,.41], [.806,.063,2.85,.66],
  [.865,.098,.79,.91], [1,.111,0,1.008],
];
const small: Sample[] = [full[0], [.212,.026,-1.75,.6], full[5], [.788,.026,1.75,.6], full[10]];
const bead: Ring[] = [[.056,-.06,.65],[.071,-.012,.79],[.072,.017],[.06,.029],[0,.029,.68]];
const lip: Ring[] = [[.058,-.06,.72],[.069,.017],[0,.025,.75]];

function slope(w: Workshop, hip: boolean, pans: number, ridge: number) {
  const half = hip ? 6 : pans;
  const width = hip ? 0 : ridge;
  const slim = w.low || pans<11;
  const profile = slim ? small:full, steps = w.low ? 4:slim ? 5:7;
  const height = (x: number, d: number) => surface(x,d,hip,ridge);
  for (let i=-half; i<half; i++) {
    const x0 = i*pitch, x1 = (i+1)*pitch;
    const h0 = height(x0,depth), h1 = height(x1,depth);
    const tint = .972 + .137*Math.sin(5.28*i) + .079*Math.sin(3.34*i+.4);
    for (const [s, offset, tangent, light] of profile) {
      // Shared crests undulate slightly between the hand-pressed pans.
      const x = x0+s*pitch;
      const rolled = 1 + .096*Math.sin((i+s)*2.491);
      const cut = Math.max(0,Math.min(depth-.02,Math.abs(x)-width));
      for (let k=0; k<=steps; k++) {
        const d = cut+(depth-cut)*k/steps;
        const h = height(x,d);
        const nx = (h-height(x+.001,d))*1000 - tangent*rolled;
        const nz = (h-height(x,d+.001))*1000;
        // UV travels down the pitch, including the length of the
        // steeper rise under the ridge. Laps end together at the edge.
        const wobble = pans===21 ? .094:.014;
        const arc = (depth-d)*(3.14+1.04*(depth-d) + wobble*Math.cos((i+s)*5.28));
        const j = w.point(x,h+offset*rolled,d,nx,1,nz,clink,light*tint,s,arc);
        if (k && s) w.quad(j-steps-2,j-steps-1,j,j-1);
      }
    }
    // Exposed ends of circular cover tiles and the scalloped drip
    // between them. Each cap extends past the cut rafter tails.
    if (i > -half) w.turn(x0,h0+.053,depth+.012,slim ? lip : bead,slim ? 6 : 10,tip,true);
    const xc = x0+pitch/2, hc = height(xc,depth);
    w.face([x0,h0-.044,depth],[xc,hc-.128,depth],[xc,hc+.002,depth],[x0,h0+.055,depth],enamel,.89,tint);
    w.face([xc,hc-.128,depth],[x1,h1-.044,depth],[x1,h1+.055,depth],[xc,hc+.002,depth],enamel,.89,tint);
    const z = depth-.074;
    w.face([x0,h0-.218,z],[x1,h1-.218,z],[x1,h1+.042,z],[x0,h0+.042,z],wood,.55,.78);
    if (!w.low) {
      w.block(xc,hc-.208,depth-.192,.117,.104,.246,green,.65);
      w.block(xc,hc-.206,depth-.065,.082,.072,.013,brass,.68);
    }
    // Underside of the eave. The flat seat meets the capitals.
    const ax = x0*width/(width+depth), bx = x1*width/(width+depth);
    if (hip) w.tri(
      w.point(ax,7.768,0,0,-1,0,ink,.52),
      w.point(x1,h1-.218,z,0,-1,0,ink,.59),
      w.point(x0,h0-.218,z,0,-1,0,ink,.59));
    else w.face([ax,7.768,0],[bx,7.768,0],[x1,h1-.218,z],[x0,h0-.218,z],ink,.48,.6);
  }
}

function crown(w: Workshop, ridge: number) {
  w.block(0,9.239,0,2*ridge+.14,.307,.34,clay,.78,.045);
  w.sweep([[-ridge-.11,9.393,0,.125], [ridge+.11,9.393,0,.125]],w.low? 8 : 16,enamel,.93);
  for (const side of [-1,1]) {
    w.block(0,9.229,side*.175,2*ridge+.04,.084,.047,celadon,.9);
    w.block(0,9.165,side*.179,2*ridge-.08,.036,.046,bronze,.69);
  }
  // Mortared ridge caps. Vary the shoulder of the older caps subtly.
  const n = Math.floor(ridge/.426);
  if (!w.low) for (let i=-n; i<=n; i++) {
    const x = i*.426;
    w.sweep([[x-.024,9.389,0,.13],[x,9.389,0,.14],[x+.02,9.389,0,.13]],10,celadon,.83+.1*Math.cos(5*i));
  }
}

function finial(w: Workshop) {
  // End of the horizontal ridge. A fish-tail curl closes over its
  // terminal. The brow, jaw and small raised eye return on both sides.
  w.sweep([[3.97,9.3,0,.17],[4.19,9.36,0,.223],[4.35,9.522,0,.158],
    [4.387,9.717,0,.13],[4.309,9.875,0,.109],[4.17,9.927,0,.076],
    [4.031,9.866,0,.061],[4.014,9.78,0,.031],[4.08,9.74,0,.012]],w.low ? 7 : 12,enamel);
  w.sweep([[4.24,9.23,0,.137],[4.407,9.114,0,.119],[4.553,9.093,0,.064],
    [4.637,9.158,0,.013]],7,celadon);
  for (const s of [-1,1]) {
    const z = .177*s;
    w.sweep([[3.945,9.365,z,.026],[4.076,9.497,z,.071],[4.247,9.535,z,.061],
      [4.338,9.641,.134*s,.019]],6,celadon);
    w.sweep([[4.066,9.408,z,.048],[4.087,9.433,.217*s,.044],[4.11,9.448,.223*s,.012]],6,gold,.93,[0,1,0]);
    if (!w.low) w.sweep([[4.14,9.283,z,.032],[4.305,9.393,z,.025],[4.409,9.571,.132*s,.013]],6,brass);
  }
}

function windBell(w: Workshop, x: number, h: number, z: number) {
  const count = w.low ? 6 : 12;
  w.turn(x,h,z,[[.013,-.46],[.013,-.173]],count,iron);
  w.turn(x,h,z,[[.11,-.556,.74],[.12,-.51],[.083,-.454],[.07,-.327],[.044,-.292],[0,-.279]],count,bronze);
  w.turn(x,h,z,[[.122,-.522],[.118,-.491]],count,brass);
  w.turn(x,h,z,[[.019,-.763],[.019,-.54]],count,iron);
  // Four-sided wind catcher with a slight tilt to the prevailing wind.
  for (const s of [-1,1]) w.face([x-.041,h-.969,z],[x+s*.069,h-.83,z-.026*s],
    [x,h-.743,z],[x-.065*s,h-.839,z+.026*s],green);
}

function arris(w: Workshop, sign: number, ridge: number) {
  const main: Knot[] = [], bead: Knot[] = [];
  const up: [number,number,number] = [1,0,-sign];
  const count = w.low ? 8 : 15;
  for (let i=0; i<=count; i++) {
    const d = depth*i/count;
    const x = (ridge+d)*sign, y = surface(x,d,false,ridge);
    main.push([x,y+.058,d,.148]);
    bead.push([x,y+.198,d,.068]);
  }
  const x = (ridge+depth)*sign, h = surface(x,depth,false,ridge);
  main.push([x+.076*sign,h+.258,depth+.084,.124],[x+.129*sign,h+.463,depth+.155,.085],
    [x+.184*sign,h+.691,depth+.2,.018]);
  bead.push([x+.049*sign,h+.402,depth+.05,.049],[x+.122*sign,h+.603,depth+.137,.014]);
  w.sweep(main,w.low ? 8 : 13,clay,.94,up);
  w.sweep(bead,w.low ? 6 : 9,celadon,.93,up);
  if (!w.low) {
    const roll: Knot[] = main.map(([a,b,c]) => [a+.107*sign,b+.079,c-.094,.025]);
    w.sweep(roll,5,brass,.86,up);
  }
  windBell(w,x-.119*sign,h-.146,depth-.119);
}

// Allow the larger three-bay assembly to yield between each pair of
// slopes. A compact single gate builds all three parts in one pass.
export function roofSection(w: Workshop, pans: number, s: number) {
  const ridge = (pans-6)*pitch;
  w.place();
  if (!s) {
    crown(w,ridge);
  } else {
    w.place(0,0,0,s === 1 ? 0 : Math.PI);
    slope(w,false,pans,ridge);
    arris(w,1,ridge);
    arris(w,-1,ridge);
    w.place(s*(ridge-4.2),0,0,s===1 ? 0:Math.PI);
    finial(w);
    w.place(s*ridge,0,0,s*Math.PI/2);
    slope(w,true,pans,ridge);
  }
  w.place();
}

export function roof(w: Workshop) {
  for (const s of [0,-1,1]) roofSection(w,21,s);
}
