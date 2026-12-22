import { Workshop, type Knot, type P, type Pigment, tau } from "./footgate-shop";
import { amber, brass, canopy, coal, pale, red, rimRail, silver, slate, stone, tile, timber } from "./moonrise-distant";

const jade: Pigment = [27,49,62,1];

function* skylineArch(s: Workshop) {
  const sides = s.low ? 32:48;
  const arc = 116*Math.PI/180;
  const centre = .85-13.35*Math.cos(arc);
  const arcPoint = (a: number, depth: number, inside: boolean): P=>{
    const w = .3+3.7*Math.pow(Math.max(0,Math.cos(a*45/58)),1.3);
    const r = 13.5-(inside ? w:0);
    return [r*Math.sin(a),centre+r*Math.cos(a),32+depth];
  };
  const point = (i: number, depth: number, inside: boolean): P=>
    arcPoint(arc*(2*i/sides-1),depth,inside);
  const front: Knot[] = [], back: Knot[]=[];
  for (let i=0;i<sides;i++) {
    const a=point(i,.75,true), b=point(i+1,.75,true);
    const c=point(i,.75,false), d=point(i+1,.75,false);
    const e=point(i,-.75,true), f=point(i+1,-.75,true);
    const g=point(i,-.75,false), h=point(i+1,-.75,false);
    s.face(a,b,d,c,jade,1.327,.781);
    s.face(f,e,g,h,jade,1.327,.781);
    s.face(e,f,b,a,pale,1.073);
    s.face(c,d,h,g,stone,.626);
    if (a[1]>3.) {
      front.push([...a,.129]);
      back.push([...e,.129]);
    }
    if (i%16===15) yield;
  }
  for (const band of [front,back]) s.sweep(band,4,silver);
  // Retain the four cinches and the gilt edge of the tablet in the
  // approach silhouette. They follow the same arc as moonrise-diadem.
  for (const angle of [-1.688,-.968,.968,1.688]) {
    const span=Math.abs(angle)<1.28 ? .046:.035;
    for (const sign of [1,-1]) {
      const z=.831*sign;
      const a=arcPoint(angle-span,z,true), b=arcPoint(angle+span,z,true);
      s.face(a,b,arcPoint(angle+span,z,false),arcPoint(angle-span,z,false),brass,1.192,.857);
    }
    s.face(arcPoint(angle-span,-.83,true),arcPoint(angle+span,-.83,true),
      arcPoint(angle+span,.83,true),arcPoint(angle-span,.83,true),brass,.961);
  }
  for (const side of [-1,1]) {
    s.block(side*11.998,.536,32,2.379,1.098,2.68,stone,.743);
    s.block(side*11.998,1.073,32,1.949,.352,2.194,brass,.58);
    s.block(side*16.84,.97,32,9.12,.285,.18,stone,.62);
    s.block(side*20.9,.62,32,.26,1.312,.26,stone);
    s.block(side*1.714,16.467,32,.14,1.173,1.754,brass,.85);
  }
  s.block(0,15.1,32,4.884,1.932,.47,brass,1.304);
  s.block(0,15.1,32,4.29,1.46,.519,coal);
  s.turn(0,18.16,32,[[1.218,-1],[1.218,1],[0,1]],12,brass,true);
  s.turn(0,18.16,32,[[.931,.95],[.931,1.13],[0,1.13]],12,jade,true);
}

function terraceLamps(s: Workshop) {
  for (const side of [-1,1]) {
    for (const [x,h,z] of [[15.6,1.83,33.2],[6.4,1.57,26.4],[4.4,3.77,-11.8]]) {
      s.turn(x*side,h,z,[[.415,-1.862],[.241,-.253],[.387,-.198]],5,slate);
      s.turn(x*side,h,z,[[.255,-.196],[.255,.209]],5,amber);
      s.turn(x*side,h,z,[[.46,.191],[0,.718]],5,brass);
    }
  }
}

function* octagon(s: Workshop) {
  const turn = Math.PI/4;
  for (let i=0;i<8;i++) {
    const a=(i+.5)*turn, x=Math.sin(a), z=Math.cos(a);
    s.turn(7*x,0,7*z,[[.421,2.87,.51],[.326,8.717,1]],6,red);
    s.turn(7*x,0,7*z,[[.466,8.28,.41],[.911,9.394,1.19],[1.052,10.47,.68]],6,tile);
    s.turn(9.03*x,8.69,9.03*z,[[.269,-.622],[.481,0],[.269,.621]],6,amber);
    s.turn(9.03*x,0,9.03*z,[[.116,9.196],[.101,10.681]],4,brass);
    s.place(0,0,0,i*turn);
    s.block(0,8.877,6.463,5.646,1.114,.461,red,.762);
    s.block(0,9.726,7.124,6.123,.363,.697,tile,1.37);
    s.block(0,8.376,6.574,5.371,.157,.323,brass,.682);
    if (i===0 || i===6) s.block(0,6.873,6.541,4.476,2.602,.12,timber,1.354);
    s.place();
    if (i%4===3) yield;
  }
  s.place(0,0,0,turn*.5);
  s.turn(0,0,0,[[8.45,2.143],[8.45,2.91],[0,2.91]],8,stone);
  s.turn(0,0,0,[[4.963,12.12],[4.963,14.329]],8,tile);
  s.turn(0,0,0,[[.719,18.716],[.481,19.19],[0,20.741]],8,brass);
  yield* canopy(s,0,10.323,0,8,9.57,2.32,.424,tile);
  yield* canopy(s,0,13.574,0,8,6.647,5.559,.072,tile);
}

export function* distantSummit(low: boolean) {
  const s = new Workshop(low,low ? 6200:8100,low ? 6670:9500);
  // Keep the actual terrace radii, rise and mouth of the approach.
  for (const [r,y,h,n] of [[39,0,2.57,84],[24,1,1.066,56],[14,2.2,1.281,32]]) {
    s.turn(0,y,0,[[r-.45,-h,.461],[r,-.41,.729],[r,0,.948],[0,0,1.026]],n,stone);
    const gap = Math.asin(4.06/r);
    yield* rimRail(s,r-.56,y,gap,tau-gap,low ? n/2:n);
    yield;
  }
  s.place();
  for (const [r,y,h] of [[24,0,1],[14,1,1.2]]) {
    for (let i=0;i<5;i++) s.block(0,y+.1*h*(5-i),r-.685+i*.568,7.676,.2*h*(5-i),.586,stone);
  }
  yield* skylineArch(s);
  terraceLamps(s);
  yield;
  yield* octagon(s);
  return s.finish();
}