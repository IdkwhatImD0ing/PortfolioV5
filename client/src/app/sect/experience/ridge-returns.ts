import { Vector3 } from "three";
import { brass, bronze, type Pigment, tau, type Workshop } from "./footgate-shop";
import { ridgeMatrices } from "./ridge-sites";

/** Veranda hip and tile end profiles, measured at the existing carved
 * tips. The small difference in rise between the tall and short pitches
 * matters where the cap runs to a point. Each section is a pair of edge
 * positions followed by the half width. Local +X runs uphill, outwards. */
type Edge = [number,number,number,number,number];
const high: Edge[] = [
  [-.8725,-.5637,-.8316,-.7993,.188],[-.6045,-.4989,-.5363,-.7286,.188],
  [-.3515,-.4089,-.2629,-.6312,.188],[-.1296,-.3099,-.0274,-.5262,.188],
  [.0082,-.2392,.1263,-.4475,.188],[.1316,-.1744,.2479,-.3147,.173],
  [.2585,-.0571,.3691,-.146,.158],[.3944,.1217,.4925,.0623,.143],
  [.536,.3627,.6228,.3161,.128],
];
const low: Edge[] = [
  [-.846,-.471,-.849,-.703,.188],[-.643,-.459,-.614,-.691,.188],
  [-.447,-.421,-.388,-.647,.188],[-.259,-.361,-.178,-.579,.188],
  [-.094,-.290,.002,-.503,.188],[.0093,-.2392,.1221,-.442,.188],
  [.1346,-.1769,.2463,-.316,.173],[.262,-.062,.37,-.152,.158],
  [.3987,.113,.496,.0525,.143],[.5415,.351,.6278,.304,.128],
];
const field: Pigment = [10,50,40,4];
const key: Pigment = [6,36,29,5];
const lip: Pigment = [14,67,53,0];
const dark: Pigment = [4,25,24,0];
const blue: Pigment = [7,35,36,0];
const celadon: Pigment = [15,69,52,0];

function hip(w: Workshop, rows: Edge[], side: number) {
  const last = rows.length-1;
  let prev = 0;
  for (let i=0; i<=last; i++) {
    const [x,y,a,b,z] = rows[i];
    const dx = a-x, dy = b-y;
    const point = (u: number, d: number, paint: Pigment, light: number, tx: number, ty: number) =>
      w.point(x+dx*u,y+dy*u,side*(z+d),0,0,side,paint,light,tx,ty);
    const u = (155+839*i/last)/1536;
    const v = point(.169,.006,field,.98,u,.764);
    point(.92,.006,field,.81,u,.984);
    if (i) {
      if (side>0) w.quad(prev,prev+1,v+1,v);
      else w.quad(prev,v,v+1,prev+1);
    }
    prev = v;
  }
  if (w.low) return;
  for (const u of [.133,.914]) {
    w.sweep(rows.map(([x,y,a,b,z],i)=>[
      x+(a-x)*u,y+(b-y)*u,side*(z+.005),i===0 || i===last ? .006 : u<.5 ? .018:.011,
    ]),6,u<.5 ? lip:bronze,.89);
  }
}

// A fitted, sloping wadang cap. The flower lies in the plane of the
// disk. The projecting lip shades it and catches the sky at the bottom.
function cap(w: Workshop, tall: boolean) {
  const n = w.low ? 9:18;
  const dx = .9385, dy = -.3453;
  const x = tall ? .545:.55, y = tall ? .191:.181;
  let last = 0;
  const rows = w.low ?
    [[.118,-.023,.53],[.128,.041,.81],[.111,.067,.98],[.094,.059,.82]]:
    [[.116,-.043,.56],[.123,-.009,.58],[.132,.008,.75],[.131,.032,.88],
      [.127,.056,1],[.117,.065,1],[.102,.066,.96],[.094,.057,.91],[.094,.052,.83]];
  for (let i=0; i<rows.length; i++) {
    const [r,h,light] = rows[i];
    const a = rows[i-1] ?? rows[i], b = rows[i+1] ?? rows[i];
    const radial = b[1]-a[1], axis = a[0]-b[0];
    let first = 0;
    for (let j=0; j<n; j++) {
      const c = Math.cos(tau*j/n), s = Math.sin(tau*j/n);
      const v = w.point(x+dx*h-dy*r*c,y+dy*h+dx*r*c,r*s,dx*axis-dy*radial*c,dy*axis+dx*radial*c,
        radial*s,celadon,light);
      if (!j) first = v;
    }
    if (i) for (let j=0; j<n; j++) {
      const k = (j+1)%n;
      w.quad(last+j,last+k,first+k,first+j);
    }
    last = first;
  }
  const [r,h] = rows[rows.length-1];
  const centre = w.point(x+dx*h,y+dy*h,0,dx,dy,0,field,.98,470/1536,96/768);
  for (let j=0; j<n; j++) {
    const c = Math.cos(tau*j/n), s = Math.sin(tau*j/n);
    w.point(x+dx*h-dy*r*c,y+dy*h+dx*r*c,r*s,dx,dy,0,field,.94,(470-70*s)/1536,(96-70*c)/768);
    w.tri(centre,centre+1+j,centre+1+(j+1)%n);
  }
}

/** The inset on the main ridge follows the two raised rolls already in
 * the asset. Separate lapped panels leave a narrow, shaded gap between
 * fired pieces. The short side ridges have only one open central panel. */
function course(w: Workshop, length: number, count: number) {
  const pitch = length/count;
  for (let i=0; i<count; i++) {
    const left = i*pitch-.5*length+.009, right = left+pitch-.018;
    const relief = .21+.004*Math.cos(2.99*i);
    const ratio = (count>3 ? 1.267:.73)+.071*Math.sin(2.18*i);
    const a = w.point(left,.041,relief,0,0,1,key,.83*ratio,0,0);
    w.point(right,.041,relief,0,0,1,key,.83*ratio,1.5,0);
    w.point(right,.327,relief,0,0,1,key,.87*ratio,1.5,1);
    w.point(left,.327,relief,0,0,1,key,.87*ratio,0,1);
    w.quad(a,a+1,a+2,a+3);
    if (w.low) continue;
    for (const x of i===count-1 ? [left-.009,right+.009]:[left-.009]) {
      const l=x-.013, r=x+.013;
      w.face([l,.039,.23],[r,.039,.23],[r,.332,.23],[l,.332,.23],i%2 ? blue:dark,.75);
      w.face([l-.007,.039,.193],[l,.039,.23],[l,.332,.23],[l-.007,.332,.193],dark,.62);
      w.face([r,.039,.23],[r+.007,.039,.193],[r+.007,.332,.193],[r,.332,.23],dark,.62);
    }
    for (const y of [.035,.334]) {
      w.sweep([
        [left-.008,y,.202,.016],[left+.02,y,.228,.023],
        [right-.02,y,.228,.023],[right+.008,y,.202,.016],
      ],6,lip,.88);
    }
    if (count>3 && Math.abs(i-7)%4===0) {
      const x = (left+right)*.5;
      w.turn(x,.18,.216,[
        [.103,-.028,.68],[.126,.005,.86],[.119,.023,.98],[.083,.029,.78],[0,.023,.82],
      ],16,blue,true);
      w.turn(x,.18,.239,[
        [.051,-.01,.77],[.055,.009,.96],[.045,.031,.97],[0,.046,.95],
      ],12,brass,true);
    }
  }
}

export function ridgeReturns(w: Workshop) {
  const pos = new Vector3();
  for (const [i,m] of ridgeMatrices(0).entries()) {
    pos.setFromMatrixPosition(m);
    // Front prows already have a large glazed wing over the end mould.
    const wing = (i===1||i===3||i===5||i===7||i===13||i===15);
    w.place(pos.x,pos.y,pos.z,Math.atan2(-m.elements[2],m.elements[0]));
    if (!w.low || !wing) {
      for (const side of [-1,1]) hip(w,i<4 ? high:low,side);
    }
    if (!wing) cap(w,i<4);
  }
  for (const side of [-1,1]) {
    const yaw = side<0 ? Math.PI:0;
    w.place(0,62.447,12,yaw);
    course(w,12.58,15);
    for (const x of [-1,1]) {
      w.place(x*9.866,57.587,12,yaw);
      course(w,2.674,3);
      w.place(x*13.939,54.94,12,yaw);
      course(w,1.901,2);
    }
  }
}
