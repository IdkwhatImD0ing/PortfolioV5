import {
  Workshop, type P, type Knot, type Pigment, brass, bronze, gold, ink, tau,
} from "./footgate-shop";

// As laid out by summit.py. The horns end directly over the two
// plinths, and the 1.5 m deep cut has its centre 32 m from the temple.
const centre = .85-13.35*Math.cos(116*Math.PI/180);
const tip = 13.35*Math.sin(116*Math.PI/180);
const silver: Pigment = [179,188,192,1];
const darkSilver: Pigment = [46,57,68,1];
const jade: Pigment = [31,92,81,2];
const pearl: Pigment = [148,192,179,2];
const stone: Pigment = [74,82,89,0];
const base: Pigment = [38,43,48,0];

function relief(a: number, u: number, z: number): P {
  const width = .3+3.7*Math.pow(Math.max(0,Math.cos(a*45/58)),1.3);
  const r = 13.5-width*(1-u);
  return [Math.sin(a)*r,Math.cos(a)*r,z];
}

// Shrink the return against the taper at the feet. The top, bottom
// and cut ends close below the real stone face, not on it.
function strap(s: Workshop, a: number, width: number, lo: number, hi: number, depth: number, c: Pigment) {
  const count = Math.max(2,Math.ceil(width*(s.low ? 18:35)));
  let x = relief(a-width*.5,lo,depth), y = relief(a-width*.5,hi,depth);
  const back = ([u,v]: P): P=>[u,v,.721];
  s.face(x,y,back(y),back(x),c,.59);
  for (let i=1;i<=count;i++) {
    const phi = a+width*(i/count-.5);
    const q = relief(phi,lo,depth), r = relief(phi,hi,depth);
    s.face(x,q,r,y,c,.76,.91);
    s.face(y,r,back(r),back(y),c);
    s.face(q,x,back(x),back(q),c,.64);
    x=q; y=r;
  }
  s.face(y,x,back(x),back(y),c,.77);
}

function lock(s: Workshop, a: number, front: number) {
  const shrink = a===0 ? 1:Math.abs(a)<1.28 ? .473:.247;
  const width = shrink*.259+.039;
  const rise = .822+shrink*.073;
  strap(s,a,width,.064,.948,rise,bronze);
  strap(s,a,width*.82,.116,.906,rise+.017,darkSilver);
  for (const sign of [-1,1]) {
    strap(s,a+width*.433*sign,width*.067,.061,.956,rise+.049,brass);
    if (!s.low) {
      const points: Knot[] = [];
      for (let i=0;i<=8;i++) {
        const theta = a+width*.356*sign;
        points.push([...relief(theta,.142+.714*i/8,rise+.021),.034*shrink+.011]);
      }
      s.sweep(points,5,silver);
    }
  }
  const [x,y,z] = relief(a,.51,rise+.014);
  const n = s.low ? 12:24;
  const r = shrink*1.274;
  s.turn(x,y,z,[
    [r*.758,-.12,.6],[r,.027],[r*.986,.079],[r*.912,.124],
    [r*.824,.109],[r*.784,.044],[0,.038],
  ],n,brass,true);
  s.turn(x,y,z,[[r*.809,.062],[r*.769,.11],[0,.123]],n,ink,true);
  if (a===0) {
    // A polished silver sickle with the jade halo showing through.
    s.turn(x,y,z,[[r*.736,.109],[r*.669,.147],[0,.169]],n,jade,true);
    const points: Knot[] = [];
    const steps = s.low ? 12:24;
    for (let i=0;i<=steps;i++) {
      const f = i/steps;
      const theta = -1.665+4.563*f;
      const shape = .157*Math.sin(f*Math.PI);
      points.push([x-.67*Math.cos(theta)+.116*front,y+.67*Math.sin(theta),z+.176,.032+shape]);
    }
    s.sweep(points,s.low?5:9,silver);
    s.turn(x+.381,y-.124,z+.141,[[.156,.0],[.137,.114],[0,.18]],10,pearl,true);
    if (!s.low) for (let k=0;k<18;k++) {
      const angle = tau*k/18;
      s.turn(x+1.147*Math.cos(angle),y+1.147*Math.sin(angle),z+.092,[
        [.064,.012],[.051,.078],[0,.102],
      ],6,k%3===0 ? pearl:gold,true);
    }
  } else {
    s.turn(x,y,z,[[.675*r,.093],[.61*r,.179],[.341*r,.234],[0,.253]],n,jade,true);
  }
}

// Continuous gilt cloud scroll, keyed into the front of the jade. The
// core sits close to the surface; the head curls over the raised lock.
function curlicue(s: Workshop, sign: number, a: number, scale: number) {
  const path: Knot[] = [];
  const steps = s.low ? 9:17;
  const radius = 1.31*scale;
  for (let i=0;i<=steps;i++) {
    const t = i/steps;
    const angle = (.04+1.248*t)*tau;
    const r = radius*(1-.85*t);
    const u = .52+.283*r*Math.sin(angle)/scale;
    const phi = sign*(a-r*Math.cos(angle)/12);
    path.push([...relief(phi,u,.774+.059*Math.exp(-4.22*t)),(.094-.056*t)*scale+.009]);
  }
  const [x,y] = path.at(-1)!;
  s.sweep(path,s.low ? 4:6,brass);
  s.turn(x,y,.746,[[.127*scale,.0],[.121*scale,.083],[0,.143]],s.low?5:8,pearl,true);
}

// Three iron cinches secure the body around both faces of the tapered
// span. A quarter-round bronze bead sits proud of the jade return.
function binding(s: Workshop, angle: number) {
  const width = Math.abs(angle)<1.28 ? .029:.017;
  const left=angle-width, right=angle+width;
  const at = (q: number,z: number,offset: number): P=>{
    const [x,y]=relief(q,0,z);
    return [x-offset*Math.sin(q),y-offset*Math.cos(q),z];
  };
  const a=at(left,-.763,.081), b=at(right,-.763,.081);
  const c=at(right,.763,.081), d=at(left,.763,.081);
  s.face(a,b,c,d,darkSilver,.887);
  s.face(a,d,at(left,.763,-.05),at(left,-.763,-.05),bronze,.696);
  s.face(c,b,at(right,-.763,-.05),at(right,.763,-.05),bronze,.696);
  const rail: Knot[] = [
    [...at(angle,-.834,-.235),.064],[...at(angle,-.857,-.082),.075],
    [...at(angle,-.763,.086),.063],[...at(angle,.763,.086),.063],
    [...at(angle,.857,-.082),.075],[...at(angle,.834,-.235),.064],
  ];
  s.sweep(rail,s.low?4:7,brass,.87,[Math.cos(angle),-Math.sin(angle),0]);
}

function edgeTrim(s: Workshop) {
  const n = s.low ? 48:96;
  const line: Knot[] = [];
  for (let i=0;i<=n;i++) {
    const phi=(2*i/n-1)*1.796;
    const radius=13.255;
    line.push([radius*Math.sin(phi),radius*Math.cos(phi),.776,.046]);
  }
  s.sweep(line,s.low ? 4:7,darkSilver);
}

function foot(s: Workshop,sign: number) {
  s.place(sign*tip,0,32);
  s.block(0,.122,0,2.41,.262,2.715,base,.725,.077);
  s.block(0,.37,0,2.183,.257,2.648,stone,.968,.081);
  s.block(0,.544,0,2.083,.161,2.49,base,.68,.022);
  s.block(0,.686,0,2.169,.196,2.617,stone,.862,.036);
  s.block(0,.832,0,1.938,.134,2.297,bronze,.861,.03);
  s.block(0,.963,0,1.739,.21,2.108,darkSilver,.972,.04);
  s.turn(0,1.047,0,[[.816,-.025],[.834,.109],[.689,.261],[0,.261]],s.low?10:16,bronze);
  for (const front of [1,-1]) {
    s.place(sign*tip,0,32,front<0?Math.PI:0);
    s.turn(0,1.283,.858,[[.289,-.438],[.367,.037],[.318,.103],[0,.148]],s.low?10:16,brass,true);
    s.turn(0,1.283,.942,[[.264,.016],[.197,.136],[0,.211]],s.low?8:14,jade,true);
    for (const hand of [-1,1]) {
      s.sweep([
        [.089*hand,1.138,.877,.103],[.593*hand,1.324,.833,.168],
        [.675*hand,1.529,.819,.139],[.562*hand,1.84,.814,.063],
      ],s.low ? 4:7,darkSilver);
      if (!s.low) {
        s.sweep([
          [.181*hand,1.175,.964,.052],[.516*hand,1.374,.968,.058],
          [.538*hand,1.55,.922,.049],[.525*hand,1.76,.87,.018],
        ],5,gold);
      }
    }
  }
}

export function* moonCollars(low: boolean) {
  const s = new Workshop(low,low?5600:12100,low?6670:17100);
  for (const front of [1,-1]) {
    s.place(0,centre,32,front<0?Math.PI:0);
    lock(s,0,front);
    edgeTrim(s);
    yield;
    for (const sign of [-1,1]) {
      lock(s,.968*sign,front);
      lock(s,1.688*sign,front);
      curlicue(s,sign,.248,1.073);
      curlicue(s,sign,.839,.632);
      if (!low) curlicue(s,sign,1.061,.375);
      yield;
    }
  }
  s.place(0,centre,32);
  for (const sign of [1,-1]) {
    binding(s,sign*.968);
    binding(s,sign*1.688);
  }
  // The straps clear the illuminated bead by 6 cm and return behind
  // the top fillet of the original tablet.
  s.place(0,0,32);
  for (const side of [-1,1]) {
    const x=side*1.702;
    s.sweep([
      [x,16.732,.816,.115],[x,16.521,1.074,.117],[x,16.099,1.073,.121],
      [x,15.988,.881,.117],[x,15.935,.48,.094],[x,15.88,.301,.071],
    ],low?5:9,bronze,.83,[1,0,0]);
    s.turn(x,16.71,.797,[[.211,.0],[.187,.208],[.123,.267],[0,.287]],10,brass,true);
    s.turn(x,15.966,.418,[[.149,.0],[.131,.109],[0,.164]],8,brass,true);
    s.sweep([[x,16.438,1.057,.121],[x,16.171,1.057,.129]],low?5:8,darkSilver);
  }
  for (const sign of [-1,1]) {
    foot(s,sign);
    yield;
  }
  return s.finish();
}