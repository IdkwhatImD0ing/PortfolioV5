import paths from "@/lib/sect/bridge-paths.json";
import { railCurve } from "@/lib/sect/causeway-route";
import { Workshop, type Knot, type P } from "./footgate-shop";
import { amber, blue, brass, canopy, coal, pale, path, red, rimRail, slate, stone, tile, timber } from "./moonrise-distant";

const gate = 40-Math.sqrt(66*66-8*8)-.54;
const deck = gate+8;
const foot = deck+13.88;
const axis = -8;

function portal(s: Workshop) {
  // The coarse cliff closes the tunnel. The recess behind the brass
  // lip is projected from the real room dimensions in distantPaint.
  s.turn(axis,9,gate,[
    [4.31,-.426,.41],[4.28,.756,.75],[4.11,.843,1.18],
    [3.376,.843,1.36],[3.166,.683,1.08],[3.166,-.392,.286],
  ],32,pale,true);
  s.turn(axis,9,gate,[[3.321,.847],[3.081,.864,1.25],[3.081,.221,.474]],32,brass,true);
  s.turn(axis,9,gate,[[3.178,.226],[0,.226]],32,[255,116,37,6],true);
  s.block(axis,14.446,gate+.444,4.28,1.971,.552,brass,.927);
  s.block(axis,14.446,gate+.728,3.906,1.541,.121,coal);
  for (const sign of [-1,1]) {
    for (const [x,y,z] of [
      [axis+5.4*sign,7.31,gate+1.4],[axis+2.8*sign,1.7,foot-1],
      [axis+3.4*sign,1.7,foot+18],[-49,1.7,3.4*sign],
    ]) {
      const floor=y>6 ? 6:0;
      s.turn(x,y,z,[[.344,floor-y],[.17,-.196]],4,slate);
      s.turn(x,y,z,[[.23,-.196],[.216,.193]],4,amber);
      s.turn(x,y,z,[[.451,.187],[0,.661]],4,brass);
    }
  }
}

function* gallery(s: Workshop) {
  s.block(-2.75,5.775,gate+3.7,23.5,.45,8.6,timber,.673);
  s.block(-2.75,5.25,deck-.173,23.632,.61,.618,red);
  s.block(-2.75,5.735,deck+.065,23.756,.342,.334,stone);
  for (const x of [-14,-10.6,-5.4,-.6,4.2,7]) {
    s.turn(x,0,deck-.35,[[.469,-.419],[.389,.593],[.281,.719]],6,stone);
    s.turn(x,0,deck-.35,[[.241,.631,.293],[.26,4.782,.64]],6,red);
    s.block(x,4.797,deck-.353,1.17,.489,1.114,brass,.592);
    s.sweep([[x,2.37,deck-.4,.181],[x,5.21,gate+.24,.181]],4,timber,.721,[1,0,0]);
  }
  for (const [a,b] of [[-14.391,-9.956],[-6.013,8.923]]) {
    const n=Math.ceil((b-a)/1.196);
    for (let j=0;j<=n;j++) s.block(a+(b-a)*j/n,6.591,deck-.139,.155,1.244,.155,red);
    s.block(.5*(a+b),7.026,deck-.139,b-a,.167,.18,red);
    s.block(.5*(a+b),6.268,deck-.139,b-a,.143,.169,timber);
  }
  yield;
  const z=gate+4.2;
  for (const side of [-1,1]) {
    for (const x of [-1,1]) s.turn(4.2+x*1.841,6,z+side*1.841,[
      [.231,0,.51],[.156,2.739],[.39,3.356,.69],
    ],6,red);
    s.block(4.2,8.859,z+side*1.841,4.347,.638,.284,blue);
    s.block(4.2+side*1.841,8.859,z,.284,.638,4.347,blue);
    s.turn(4.2+side*3.18,8.735,z+3.18,[[.216,-.37],[.395,0],[.207,.41]],6,amber);
  }
  s.turn(4.2,0,z,[[.317,12.084],[.264,12.446],[0,12.952]],8,brass);
  yield* canopy(s,4.2,9.144,z,4,5.235,3.063,.069,blue);
}

function* steps(s: Workshop) {
  for (const i of [0,1]) {
    const start=deck+7.94*i;
    const end=start+5.94;
    const height=6-3*i;
    for (const sign of [-1,1]) {
      const x=axis+1.878*sign;
      s.face([x,-.212,start],[x,-.212,end],[x,height-2.86,end],[x,height+.11,start],stone,.593,.97);
      s.sweep([[x,height+.126,start,.244],[x,height-2.874,end,.244]],4,pale,.923,[1,0,0]);
      s.sweep([[x,height+.94,start,.109],[x,height-2.06,end,.109]],4,pale,.814,[1,0,0]);
      for (let k=0;k<=3;k++) s.block(x,height+.44-k,start+k*1.98,.211,1.342,.217,stone);
    }
    for (let j=0;j<18;j++) {
      const z=start+j*.33,h=height-j/6;
      const point = (x: number, up: number, along: number): P=>[axis+x*1.88,h+up,z+along];
      const a=point(-1,0,.33), b=point(1,0,.33);
      s.face(a,b,point(1,0,0),point(-1,0,0),stone,.978,.731);
      s.face(point(-1,-1/6,.33),point(1,-1/6,.33),b,a,slate,.623,.927);
    }
    yield;
  }
  s.block(axis,1.359,deck+6.94,3.816,3.282,2.001,stone);
  for (const sign of [-1,1]) s.block(axis+sign*1.87,3.97,deck+6.94,.211,.166,2.021,pale);
  s.block(axis,-.1,(foot+45)/2,3.4,.4,45-foot,path,.997);
  s.block(-27.85,-.1,0,36.3,.4,3,path,.938);
}

function gateway(s: Workshop) {
  // The outgoing door is perpendicular to the garden's approach.
  s.place(-54.5,-.4,0,Math.PI*.5);
  for (const sign of [-1,1]) {
    s.turn(4.19*sign,0,0,[[.44,0],[.391,.661]],6,stone);
    s.turn(4.19*sign,0,0,[[.304,.48],[.263,7.765]],6,red);
    s.block(4.19*sign,7.44,0,1.454,.823,1.648,tile);
    s.turn(3.26*sign,5.818,0,[[.217,-.479],[.377,0],[.221,.478]],6,amber);
  }
  s.block(0,6.728,0,10.91,1.247,.693,red,.734);
  s.block(0,6.859,0,10.53,.731,.73,tile);
  s.block(0,6.048,0,10.67,.224,.631,brass,.71);
  for (let i=-6;i<6;i++) {
    const p=(x: number,z: number): P=>[x,8.914+.424*Math.pow(x/6,4)-.532*Math.abs(z),z];
    s.face(p(i,1.64),p(i+1,1.64),p(i+1,0),p(i,0),tile);
    s.face(p(i,0),p(i+1,0),p(i+1,-1.64),p(i,-1.64),tile);
  }
  s.block(0,7.817,0,10.942,.454,2.778,coal);
  s.place();
}

// Both flights use the exact bay phase and mounting height of bridges.ts.
// Each row is a single draw with the gallery and approach, including in
// the dayside reflection. No overlap once the Abode itself is resident.
function* lineLamps(s: Workshop) {
  const c=.75939988, u=.65062418;
  for (const path of paths.abode.paths) {
    const {at,bays,span} = railCurve(path);
    for (let j=2;j<bays;j+=4) {
      const p=at(.12+span*j);
      const a=p.x+.26*p.nx-185, b=p.z+.26*p.nz+1335;
      const x=c*a+u*b, z=c*b-u*a, y=p.y-250;
      const stem: Knot[]=[[x,y-.241,z,.321],[x,y+.776,z,.269]];
      s.sweep(stem,4,slate);
      s.turn(x,y,z,[[.331,.746],[.331,1.209]],4,amber);
      s.turn(x,y,z,[[.57,1.206],[.584,1.314],[0,1.647]],4,tile);
    }
    yield;
  }
}

export function* distantAbode(low: boolean) {
  const s = new Workshop(low,5500,5100);
  portal(s);
  yield;
  yield* gallery(s);
  yield* steps(s);
  gateway(s);
  yield;
  const gap = 70*Math.PI/180;
  yield* rimRail(s,48.5,.031,-gap,Math.asin(-12.25/48.5),low ? 13:24);
  yield* rimRail(s,48.5,.031,Math.asin(-3.75/48.5),gap,low ? 17:31);
  yield* lineLamps(s);
  return s.finish();
}