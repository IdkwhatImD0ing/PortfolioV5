import { Vector3 } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { azalea, crown, ginkgo, jade, tuft, willow } from "./garden-leaves";
import type { GardenMesh, Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { stem } from "./garden-trees";
import { bay, cut, grey as ash, slate as basalt } from "./arena-stonework";

const buff: Tint = [.46,.424,.347], grey: Tint = [.315,.303,.284], slate: Tint = [.137,.131,.115];
const rad = Math.PI/180;

function ends(m: GardenMesh, start: number, n: number) {
  for (let i=0; i<3; ++i) m.join(start+n*i,start+n*(i+1),n);
  for (const base of [start,start+3*n]) {
    for (let i=1; i<n-1; ++i) m.index.push(base,base+i,base+i+1);
  }
}

/** The cylindrical wall steps out 60 cm at its foot. Give this shelf a
 * solid drip course, broken at the stairs, where the old leaf shadows
 * were painted on the wall underneath the arena flags. */
function curb(m: GardenMesh, a: number, b: number, light: number, low: boolean) {
  const first = m.count;
  function profile(angle: number, cut: number) {
    const c = Math.cos(angle*rad), s = Math.sin(angle*rad);
    function add(r: number, y: number, col: Tint, gain: number, up: number, moss: number) {
      m.vertex(-35+c*r,y,-485+s*r,col,light*gain,c,up,s,moss);
    }
    add(34.53,118.19,slate,.28,.04,.88);
    add(34.648-cut,118.29,grey,.52,.11,.84);
    add(34.648-cut,118.763-cut,grey,.78,.12,.86);
    if (!low) {
      add(34.621,118.796-cut,slate,.58,.25,.75);
      add(34.611,118.818-cut,slate,.53,.03,.77);
    }
    add(34.689-cut,118.86-cut,grey,.76,-.31,.64);
    add(34.689-cut,118.923-cut,grey,.97,.11,.59);
    add(34.652-cut,118.953-cut,grey,.84,5,.64);
    add(34.113,118.953-cut,grey,.63,6,.67);
    add(34.041,119.01-cut,slate,.63,.82,.63);
    add(33.98,119.035-cut,slate,.44,.18,.51);
    add(33.954,118.81,slate,.24,.04,.87);
  }
  profile(a,.029);
  const n = m.count-first;
  profile(a+.046,0);
  profile(b-.046,0);
  profile(b,.029);
  ends(m,first,n);
}

function dais(m: GardenMesh, angle: number, sign: number, a: number, b: number, light: number) {
  const first = m.count;
  const c = Math.cos(angle*rad), s = Math.sin(angle*rad);
  function profile(r: number, cut: number) {
    function add(w: number, y: number, col: Tint, gain: number, up: number, moss: number) {
      const d = (w-cut)*sign;
      m.vertex(-35+r*c-d*s,y,-485+r*s+d*c,col,gain*light,-s*sign,up,c*sign,moss);
    }
    add(.023,117.67,slate,.41,-.2,.88);
    add(.205,117.77,grey,.44,.18,.85);
    add(.205,118.671,grey,.76,.05,.81);
    add(.182,118.699,grey,.87,.33,.79);
    add(.126,118.714,slate,.56,.07,.68);
    add(.168,118.748,grey,.75,.11,.71);
    add(.157,119.132,grey,.97,.09,.63);
    add(.118,119.156,slate,.76,.15,.68);
    add(.128,119.18,slate,.63,.09,.63);
    add(.189,119.209,buff,.87,-.27,.42);
    add(.189,119.291,buff,1.05,.08,.39);
    add(.151,119.337-cut,buff,1.06,4,.34);
    add(-.021,119.337-cut,buff,.81,6.1,.28);
    add(-.031,118.41,slate,.67,.06,.71);
  }
  profile(a+.005,.031);
  const n = m.count-first;
  profile(a+.027,0);
  profile(b-.027,0);
  profile(b-.005,.031);
  ends(m,first,n);
}

/** The original atlas still carries black leaf shadows on the upper
 * drum where the shrubs were removed. Fit a shallow stone facing above
 * the drip course. Leave the three steps off the ring clear. */
export function* arenaDrum(stone: GardenMesh, low: boolean) {
  const random = seededRandom(8054);
  for (const [start,end] of [[3,37.34],[52.66,137.23],[141.57,205.82],[210.18,267]]) {
    const count = Math.ceil((end-start)/(low ? 4.26 : 3.86));
    const step = (end-start)/count;
    for (let i=0; i<count; ++i) {
      const a = start+step*i, b = a+step;
      const first = stone.count, shade = .81+.27*random();
      function face(angle: number, bevel: number) {
        const {vertex} = bay(stone,angle);
        function edge(r: number,y: number,tint: Tint,gain: number,up: number,moss: number) {
          vertex(r-bevel,0,y,tint,gain*shade*(1-16*bevel),1,0,up,moss);
        }
        edge(34.064,118.795,basalt,.41,.05,.87);
        edge(34.127,119.023,ash,.71,.09,.68);
        edge(34.107,119.066,basalt,.68,.41,.53);
        edge(34.082,119.093,ash,.68,.51,.56);
        edge(34.082,119.484,ash,.91,.04,.41);
        if (!low) {
          edge(34.065,119.501,basalt,.54,-.37,.45);
          edge(34.127,119.522,ash,.71,-.26,.37);
        }
        edge(34.148,119.551,cut,.84,.11,.31);
        edge(34.148,119.611,cut,.97,.09,.19);
        edge(34.107,119.645,ash,.88,6.3,.29);
        edge(33.972,119.628,basalt,.72,7,.61);
      }
      face(a,.024);
      const n = stone.count-first;
      if (low) face((a+b)*.5,0);
      else { face(a+.044,0); face(b-.044,0); }
      face(b,.024);
      for (let s=0; s<(low ? 2 : 3); ++s) {
        for (let k=first+s*n; k<first+s*n+n-1; ++k) stone.index.push(k,k+1,k+n,k+1,k+1+n,k+n);
      }
      if (i%6===5) yield;
    }
    yield;
  }
}

export function* arenaSkirt(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const rand = seededRandom(19254), growth = seededRandom(482);
  for (const [start,end] of [[-146,-121],[-119,-93],[-92,-78],[-74,-47],[-43,-16],[-12,37.32],[52.77,137.16],[141.61,205]]) {
    const n = Math.ceil((end-start)/(low || start<-10 ? 3.16 : 2.47));
    const step = (end-start)/n;
    for (let i=0; i<n; ++i) {
      curb(stone,start+i*step+.007,start+(i+1)*step-.007,.81+.28*rand(),low);
      if (i%6===5) yield;
    }
    yield;
  }
  for (const sign of [-1,1]) {
    const a = sign<0 ? -93 : 3, c = Math.cos(a*rad), s = Math.sin(a*rad);
    for (let i=0; i<9; ++i) {
      dais(stone,a,sign,34.59+i*1.266,34.59+(i+1)*1.266,.86+.33*rand());
    }
    yield;
    const foot = (r: number, d: number, y: number) =>
      new Vector3(-35+r*c-d*s*sign,y,-485+r*s+d*c*sign);
    const root = foot(41.29,1.39,118.122);
    for (let i=0; i<11; ++i) {
      const q = i*2.39996;
      const r = (i===0 ? .13 : .44+1.41*rand());
      const head = foot(41.29+r*Math.cos(q),1.71+.47*r*Math.sin(q),118.85+(1.76-.78*r)*(.49+.57*rand()));
      const branch = foot(41.29+.39*r*Math.cos(q),1.39+.14*r*Math.sin(q),118.79);
      stem(stone,[root,branch,head],[.077,.04,.016],[.119,.078,.041],low ? 4 : 6,rand);
      crown(leaves,{...head,y:head.y-.39},.77+.57*rand(),.72+.62*rand(),
        i%3 ? jade : willow,low,growth,i%3 ? azalea : undefined);
      yield;
    }
    for (let i=0; i<18; ++i) {
      const r = 35.57+i*.543, d = .45+.77*rand();
      const p = foot(r,d,118.51-.061*(r-36));
      tuft(leaves,p,.34+.49*rand(),low ? 9 : 14,i%2 ? jade : ginkgo,growth,i%4>0);
      if (i%3===0) limestone(stone,{
        ...p,long:.41+.45*rand(),short:.37,yaw:a*rad-.45+.7*rand(),top:.41+.68*rand(),
      },p.y,low,rand,.81);
      if (i%6===5) yield;
    }
  }
}
