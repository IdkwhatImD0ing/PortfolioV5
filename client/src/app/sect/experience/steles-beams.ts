import type { Paint } from "./gate-screen-geometry";
import {
  azurite, bole, brass, bronze, cinnabar, ink, leaf, madder, malachite,
  nacre, pine, type Section, SteleCarver, verdigris, type XY,
} from "./steles-carving";
import { clouds, crane, ginkgo, plumBranch, sunMoon } from "./steles-cranes";

// arch.paifang(34, 24, bays=3). From the axis of the gate to the first
// column, and from there to the wing column. All inserted woodwork seats
// between existing beams, no changes to the flight or the original mesh.
const spacing=7.449;
const wingCentre=spacing*1.5;

function panel(w:SteleCarver,wing:boolean) {
  const x=wing ? wingCentre : 0, y=wing ? 13.2 : 17.52;
  const a=wing ? 3.193 : 6.926, b=wing ? .84 : 1.32;
  // The wing lattice rises to .276 m on the approach. The central board
  // and the plain side facing into the court end at .185 m.
  const z=wing && w.side>0 ? .303 : .227;
  const r=wing ? .81 : 1;
  w.ground(wing ? ink : pine,x,y,z,a-.13*r,b-.141*r);
  w.casing(x,y,a,b,[
    [0,.169,madder,.38],[0,z+.103,madder,.53],[.021*r,z+.135,cinnabar,.86],
    [.057*r,z+.145,bronze,.97],[.081*r,z+.131,madder,.64],[.091*r,z+.086,cinnabar,.68],
    [.119*r,z+.105,cinnabar,.9],[.154*r,z+.097,bole,.78],[.165*r,z+.058,brass,1],
    [.184*r,z+.048,bronze,.79],[.192*r,z-.014,ink,.48],
  ]);
  if(!w.low) {
    w.casing(x,y,a-.224*r,b-.224*r,[
      [0,z-.004,bronze,.67],[.021,z+.018,brass,.93],[.043,z-.004,ink,.63],
    ],.119);
  }
  if(w.low && w.side<0) return;
  // Pierced-looking key corners. The two returns meet at the centre
  // of each mitre and do not cross the path of the birds' feet.
  const pattern:XY[]=[[.0,.39],[.0,.0],[.43,.0],[.43,.174],[.25,.174],[.25,.088],[.119,.088],
    [.119,.263],[.59,.263],[.59,.0],[.917,.0]];
  for(const sign of [-1,1]) for(const rise of [-1,1]) {
    const scale=wing ? .625 : 1;
    w.wire(brass,z-.003,.029*scale,pattern.map(([u,v])=>
      [x+sign*(a-.297*r-u*scale),y+rise*(b-.296*r-v*scale)]));
  }
}

function clasp(w:SteleCarver,x:number,y:number,z:number,scale:number) {
  if(w.low) {
    w.bead(brass,x,y,z,.162*scale,.119*scale,.089,true);
    return;
  }
  for(let i=0;i<4;i++) {
    const a=i*Math.PI/2;
    w.blade(i%2 ? brass : verdigris,z,x,y,x+.252*scale*Math.cos(a),
      y+.176*scale*Math.sin(a),.068*scale,0,.061);
  }
  w.bead(leaf,x,y,z+.045,.075*scale,.075*scale,.056,true);
}

// Continue the lower moulding across the underside of the tie beam. The
// lower face shows as the viewer passes the queti and looks back up.
function soffit(w:SteleCarver,x:number,y:number,a:number) {
  const start=w.v;
  w.casing(x,0,a,.536,[
    [0,-.021,ink,.75],[.016,.006,bronze,.88],[.056,.022,pine,.97],
    [.092,.013,azurite,.69],[.119,.009,pine,.77],
  ],0,true);
  if(!w.low) {
    w.casing(x,0,a*.673,.303,[
      [0,.005,madder,.58],[.032,.026,brass,.92],[.067,.027,bronze,.86],
      [.084,.016,azurite,.64],
    ],.192,true);
  }
  // Turn the face down about the long axis of the beam.
  for(let i=start*3;i<w.v*3;i+=3) {
    const p=w.positions,n=w.normals, v=p[i+1], b=n[i+1];
    p[i+1]=y-p[i+2];
    p[i+2]=v;
    n[i+1]=-n[i+2];
    n[i+2]=b;
  }
}

// The cartouche and end returns are raised separately from the bevel of
// each crossbeam. Copper wire catches on the top and darkens underneath.
function crossbeam(w:SteleCarver,wing:boolean,top:boolean) {
  const x=wing ? wingCentre : 0, y=wing ? (top ? 14.58 : 11.94) : (top ? 19.38 : 15.78);
  const h=top ? .54 : .42, a=(wing ? 3.434 : 7.157)+(top ? .064 : 0);
  const z=top ? .589 : .547;
  const field=top ? malachite : azurite, centre=top ? azurite : pine;
  const reach=wing ? 1.39 : top ? 2.995 : 2.537;
  if(!top && w.side>0) soffit(w,x,y-h,a);
  if(w.low && w.side<0) {
    w.casing(x,y,a,h,[
      [0,z-.023,ink,.52],[.017,z+.022,brass,.81],[.078,z+.029,pine,.97],[.115,z,field,.64],
    ],0,true);
    w.casing(x,y,reach,h-.119,[
      [0,z-.011,bronze,.54],[.032,z+.037,brass,.92],[.079,z+.018,centre,.71],
    ],h-.186,true);
    clasp(w,x,y,z+.023,1.5);
    for(const s of [-1,1]) {
      const curl:XY[]=[[.127,.01],[.264,.115],[.396,.131],[.615,-.09],[.742,-.084],[.788,.031],[.667,.113]];
      w.wire(brass,z+.015,.034,curl.map(([u,v])=>[x+s*u*reach,y+v*(top ? 1.33 : 1)]));
      const fret:XY[]=[[.07,.0],[.316,.0],[.316,.153],[.684,.153],[.684,.0],[.932,.0]];
      w.wire(verdigris,z-.002,.047,fret.map(([u,v])=>[x+s*(reach+u*(a-reach)),y+(top ? v : -v)]));
    }
    return;
  }
  w.ground(field,x,y,z,a-.056,h-.059);
  w.casing(x,y,a,h,[
    [0,z-.029,ink,.46],[0,z+.018,pine,.62],[.022,z+.036,bronze,.85],
    [.055,z+.037,brass,.96],[.077,z+.021,malachite,.72],[.094,z-.016,ink,.58],
  ]);
  w.casing(x,y,reach,h-.11,[
    [0,z-.014,ink,.54],[.018,z+.024,bronze,.63],[.053,z+.061,brass,1],
    [.078,z+.055,pine,.69],[.095,z+.024,centre,.54],
  ],h-.176,true);
  clasp(w,x,y,z+.022,top ? 1.27 : 1);
  const stretch=top ? 1.33 : 1;
  for(const s of [-1,1]) {
    const line=(col:Paint,path:XY[],l:number,d:number,r:number,start=0)=>
      w.wire(col,z+d,r,path.map(([u,v])=>[x+s*(start+u*l),y+v*stretch]));
    // A stem folds around a paired leaf. Give the scroll a fair curve
    // but keep the meeting stile and the surrounding key frets square.
    const curl=(col:Paint,path:XY[],r:number)=>w.scroll(col,z+.022,r,
      path.map(([u,v])=>[x+s*reach*u,y+v*stretch]));
    curl(brass,[[.092,.0],[.193,.084],[.318,.124],[.458,.093],[.546,-.01],[.647,-.106],
      [.741,-.113],[.816,-.063],[.837,.017],[.802,.092],[.728,.104],[.691,.04],[.727,-.012]],.031);
    curl(verdigris,[[.124,-.029],[.229,-.102],[.354,-.12],[.465,-.047]],.032);
    if(!w.low && !wing) {
      w.blade(nacre,z+.022,x+s*.218*reach,y-.031,x+s*.429*reach,y+.026,.059,-s*.013,.049);
      w.blade(verdigris,z+.022,x+s*.672*reach,y-.028,x+s*.544*reach,y+.121*stretch,.053,s*.01,.047);
    }

    const edge=a-.324, swap=top ? -1 : 1;
    // Coloured end blocks, including their stepped bronze dividers.
    if(w.low) {
      line(verdigris,[[0,.188],[.204,.0],[0,-.188]],stretch,0,.054,reach+.014);
      line(bronze,[[0,-.168],[.31,-.168],[.31,.168],[.649,.168],[.649,-.168],[1,-.168]],
        edge-reach-.331,0,.046,reach+.336);
      continue;
    }
    w.casing(x+s*(edge+.041),y,.165,h-.045,[
      [0,z-.017,ink,.47],[.026,z+.029,brass,.89],[.062,z+.043,bronze,.94],
      [.08,z+.021,centre,.66],
    ],0,true);
    w.bead(brass,x+s*(edge+.041),y,z+.041,.049,.047,.051,true);
    for(const q of [0,.111]) {
      line(q ? bronze : verdigris,[[.0,.196],[.194,.0],[.0,-.196]],
        stretch,.0,q ? .029 : .044,reach-.041+q);
    }
    // Interlocking fret, stretched only across the clear part of the beam.
    // The broad horizontal runs are offset on the upper and lower boards.
    const level=.157*swap;
    const end=edge-.181, begin=reach+.394;
    if(!wing) {
      const split=begin+(end-begin)*.52;
      line(bronze,[[0,0],[.092,level],[.383,level],[.383,.0],[.284,0],[.284,.071*swap]],
        split-begin,.0,.03,begin);
      line(brass,[[.156,0],[.207,-level],[.519,-level],[.642,0],[.519,level],[.457,level],[.457,.041*swap]],
        split-begin,.0,.028,begin);
      line(verdigris,[[.597,-level],[.728,-.033*swap],[.91,-.033*swap],[.994,.081*swap]],
        split-begin,.0,.042,begin);
    }
    const start=wing ? begin : begin+(end-begin)*.522;
    const fret:XY[]=[[.017,-level],[.196,-level],[.196,.0],[.096,.0],[.096,level],
      [.38,level],[.38,-level],[.711,-level],[.711,level],[.951,level],[.951,.0],[.82,.0],[.82,-level],[1,-level]];
    line(wing ? verdigris : brass,fret,end-start,-.003,.03,start);
    w.blade(wing ? brass : verdigris,z-.001,x+s*(start+.409*(end-start)),y,
      x+s*(start+.691*(end-start)),y,.089,.0,.066);
  }
}

// Follow the swept lower edge of the baked queti. The two sides of the
// original bracket were decimated separately, with slightly different
// cut lines. Turn the lip up over each to close the joint from below.
function braceLining(w:SteleCarver,x:number,y:number,scale:number) {
  const path:XY[]=[[-.029,1.381],[.51,.949],[1.285,.491],[2.326,.091],[2.447,0]];
  if(scale<0) path.reverse();
  const edge:Section[]=w.low ? [
    [-.328,-.083,madder,.52],[-.328,.004,bronze,.81],[-.25,.018,pine,.93],
    [.25,.018,bronze,.93],[.328,.004,madder,.81],[.328,-.083,madder,.52],
  ] : [
    [-.328,-.083,madder,.51],[-.328,.004,bronze,.86],[-.291,.017,brass,.98],
    [-.253,.014,malachite,.81],[-.219,0,pine,.62],[.219,0,malachite,.62],
    [.253,.014,brass,.81],[.291,.017,bronze,.98],[.328,.004,madder,.86],[.328,-.083,madder,.51],
  ];
  for(let i=1;i<path.length;i++) {
    const [a,b]=path[i-1], [u,v]=path[i];
    const x0=x+a*scale,x1=x+u*scale,y0=y-b*Math.abs(scale),y1=y-v*Math.abs(scale);
    for(let j=1;j<edge.length;j++) {
      const [z,h,col,light]=edge[j-1], [d,t,,ao]=edge[j];
      const dx=(y1-y0)*(d-z),dy=(x0-x1)*(d-z),dz=(x0-x1)*(t-h);
      const at=(x:number,y:number,z:number,k:number)=>w.point(x,y,z,dx,dy,dz,col,k);
      w.quad(at(x0,y0-h,z,light),at(x1,y1-h,z,light),at(x1,y1-t,d,ao),at(x0,y0-t,d,ao));
    }
  }
}

// Carve along the lower edge of the queti, then curl the leaf back up to
// the beam. Outer and inner wing braces share half the central span.
function brace(w:SteleCarver,x:number,y:number,scale:number) {
  const tx=(u:number)=>x+u*scale;
  const ty=(v:number)=>y-v*Math.abs(scale);
  const line=(col:Paint,path:XY[],r:number,d:number)=>
    w.wire(col,d,r*Math.abs(scale),path.map(([u,v])=>[tx(u),ty(v)]));
  if(w.side>0) braceLining(w,x,y,scale);
  if(scale===-1) {
    // Red tenon shoulder against the shaft. At the steepest passing view
    // the old square shadow on the shaft showed through the open seam.
    w.casing(x+.065,y-.643,.121,.68,[
      [0,.159,madder,.41],[.004,.392,madder,.64],[.024,.435,bronze,.86],
      [.043,.46,madder,.91],[.06,.448,cinnabar,.66],
    ],0,true);
    if(!w.low) w.bead(bronze,x+.063,y-1.18,.456,.049,.052,.036,true);
  }
  line(bronze,[[.069,1.225],[.333,.945],[.614,.777],[1.094,.493],[1.438,.372],
    [1.802,.218],[2.264,.068]],.052,.316);
  line(malachite,[[.104,1.025],[.315,.839],[.561,.683],[1.012,.405],[1.425,.296],
    [1.788,.128],[2.0,.062]],.074,.321);
  line(brass,[[.204,.661],[.518,.523],[.749,.307],[.737,.198],[.616,.119],[.453,.157],
    [.408,.265],[.466,.346],[.573,.308]],.048,.33);
  w.blade(brass,.325,tx(.682),ty(.372),tx(1.639),ty(.075),.098*Math.abs(scale),.063*scale,.088);
  w.blade(verdigris,.322,tx(.193),ty(.797),tx(.235),ty(.049),.114*Math.abs(scale),-.06*scale,.069);
  w.bead(leaf,tx(.589),ty(.258),.349,.091*Math.abs(scale),.072*Math.abs(scale),.061,true);
}

function collar(w:SteleCarver,outer:boolean) {
  const x=outer ? spacing*2 : spacing;
  if(w.low) {
    w.turn(x,11.49,[
      [.577,-.557,madder,.53],[.687,-.507,bronze,.94],[.67,-.436,cinnabar,.77],
      [.679,-.208,brass,.83],[.742,-.129,bronze,.94],[.686,-.076,pine,.62],[.589,.04,ink,.49],
    ],true);
    return;
  }
  // Each moulding returns inside the tapered column shaft, which has a
  // radius of .63 to .65 m here. The broad red neck shows between leaves.
  w.turn(x,11.49,[
    [.574,-.597,madder,.41],[.654,-.579,bronze,.68],[.679,-.552,brass,.89],
    [.687,-.501,bronze,.95],[.669,-.479,madder,.67],[.663,-.442,cinnabar,.81],
    [.672,-.261,madder,.94],[.69,-.216,bronze,.58],[.73,-.18,brass,.83],
    [.741,-.137,bronze,.98],[.731,-.111,malachite,.67],[.69,-.076,pine,.59],
    [.69,.021,ink,.41],[.588,.047,ink,.43],
  ],true);
  if(!outer) {
    w.turn(x,15.229,[
      [.574,-.101,madder,.56],[.669,-.09,bronze,.68],[.681,-.066,brass,.84],
      [.687,-.015,bronze,.99],[.672,.044,cinnabar,.64],[.653,.101,ink,.54],[.6,.12,ink,.46],
    ],true);
  }
}

/** Pause between independent boards while the stop streams. No partial
 * sections are attached to the scene if arrival is cancelled. */
export function* carveEntrance(w:SteleCarver) {
  for(const s of [-1,1]) {
    w.sign=s;
    collar(w,false);
    collar(w,true);
    yield;
  }
  for(const side of [1,-1]) {
    w.sign=1;
    w.side=side;
    panel(w,false);
    sunMoon(w);
    yield;
    clouds(w);
    yield;
    if(side===1) for(const descending of [false,true]) {
      crane(w,descending);
      yield;
    }
    for(const top of [false,true]) {
      crossbeam(w,false,top);
      yield;
    }
    for(const s of [-1,1]) {
      w.sign=s;
      panel(w,true);
      if(side===1) plumBranch(w,s===1);
      else ginkgo(w,wingCentre,s===1);
      yield;
      w.sign=s;
      crossbeam(w,true,false);
      crossbeam(w,true,true);
      yield;
      if(!w.low || side===1) {
        brace(w,spacing-.596,15.36,-1);
        brace(w,spacing+.596,11.52,.5);
        brace(w,2*spacing-.596,11.52,-.5);
      }
      yield;
    }
  }
}
