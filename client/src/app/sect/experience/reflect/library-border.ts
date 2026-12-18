import type { IUniform, Mesh, Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";
import { azalea, crown, ginkgo, jade, tuft, willow } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { libraryRim } from "./library-cliff";
import { seatGarden } from "./library-contact";
import { readingCourts } from "./library-courts";
import { arrival, gallery, type Walk } from "./library-frame";
import { hasPlums } from "./library-grove";
import { libraryPond } from "./library-pond";
import { libraryPlums } from "./peach";
import { gardenSprigs } from "./sprigs";
import { joinLawn } from "./terrace";

const { point:gate,angle } = arrival;
const toe: Tint = [.194,.173,.142], side: Tint = [.358,.329,.284], coping: Tint = [.535,.481,.416];

/** The innermost lawn is a shallow hill. Where it ends, the path has
 * a half metre drop to the landing and no visible retaining course. */
function soil(x: number, z: number) {
  const p = gate(x,z,0);
  const distance = 37.47-Math.hypot(p.x-125,p.z+765);
  return 164.6 + Math.min(.37,Math.max(0,distance*.081+.028));
}

function cheek(m: GardenMesh, site: Walk, sign: number, start: number, end: number, light: number) {
  const { c,s,point } = site;
  const i = m.count;
  function profile(z: number, bevel: number) {
    const slope = Math.min(0,site===arrival ? (-z-2.2)*.40 : (-z-3.84)*.303);
    function add(x: number, y: number, col: Tint, gain: number, up: number, moss: number) {
      const p = point((x-(site===arrival ? 0 : 2.5)-bevel)*sign,z,y);
      m.vertex(p.x,y,p.z,col,gain*light,sign*c,up,sign*s,moss);
    }
    add(3.978,164.48,toe,.37,-.3,.93);
    add(4.084,164.54,toe,.45,-.3,.92);
    add(4.082,165.001+slope,toe,.84,.05,.82);
    add(4.052,165.023+slope,toe,.46,.18,.72);
    add(4.057,165.045+slope,side,.72,-.21,.61);
    add(4.139,165.089+slope,side,.91,-.31,.54);
    add(4.139,165.151+slope,coping,.91,.10,.43);
    add(4.106,165.175+slope,coping,1.04,4.51,.32);
    add(3.986,165.175+slope,coping,.96,8.56,.22);
    add(3.976,165.137+slope,side,.74,.5,.47);
  }
  profile(start+.005,.023);
  const n = m.count-i;
  profile(start+.022,0);
  profile(end-.022,0);
  profile(end-.005,.023);
  for (let j=0; j<3; ++j) m.join(i+n*j,i+n*(j+1),n);
  for (const a of [i,i+n*3]) for (let j=1; j<n-1; ++j) m.index.push(a,a+j,a+j+1);
}

/** Four small beds gather at the ends of the stairs. A low skirt of
 * ferns follows the wall and opens up again before each stone lamp. */
export function* border(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(20181), leaf = seededRandom(1188);
  for (const hand of [-1,1]) {
    const slabs = [-16.74,-15.28,-13.63,-12.,-10.54,-8.98,-7.43,-5.76,-4.1,-2.5,-2.2,-1.54];
    for (let i=1; i<slabs.length; ++i) cheek(stone,arrival,hand,slabs[i-1],slabs[i],.88+.21*form());
    yield;
    const beds = hand < 0
      ? [[5.32,-3.57,1.13],[5.39,-5.59,.76],[7.42,-1.41,1.09],[7.72,1.55,.8]]
      : [[5.17,-3.28,.71],[5.32,-5.67,1.21],[7.69,-4.65,.93],[7.43,.61,1.03]];
    for (const [x,z,scale] of beds) {
      const base = soil(x,z);
      const face = gate(hand*x,z,base);
      limestone(stone,{
        ...face, yaw:angle+.74+form(), top:scale*(.38+.5*form()), long:.56*scale, short:.34*scale,
      },base,low,form,.83);
      for (let k=0; k<5; ++k) {
        const a = k*2.39996+.52*form();
        const u = Math.max(4.67,x+.62*scale*Math.cos(a));
        const v = z+.94*scale*Math.sin(a);
        const root = gate(hand*u,v,soil(u,v)-.08);
        const size = scale*(.4+.35*form());
        crown(leaves,root,size,size*(.85+.51*form()),k%3===1 ? willow : jade,
          low,leaf,k===1 && scale>1 ? azalea : undefined, k%2===0);
        if (k%2===0) limestone(stone,{
          x:root.x,z:root.z,yaw:angle+a,long:size*.52,short:size*.31,top:size*.46,
        },root.y,low,form,.79);
      }
      yield;
    }
    for (let i=0; i<(low ? 34 : 78); ++i) {
      const z = -2.04-form()*13.87;
      const x = 4.19+.51*form()**2;
      const root = gate(hand*x,z,soil(x,z)-.053);
      const size = .22+.28*form()+.09*Math.sin(1.6*z);
      tuft(leaves,root,size,low ? 6 : 10,i%3 ? willow : ginkgo,leaf,i%3!==0);
      if (i%3===0) limestone(stone,{
        x:root.x,z:root.z,yaw:angle+1.21+.66*form(),long:.19,short:.10,top:.152,
      },root.y,low,form,.91);
      if ((i&15)===15) yield;
    }
  }
}

/** A narrower, longer walk passes the pond. The ground falls abruptly
 * at the hollow under the water and is highest toward the pavilion. */
function* pondWalk(stone: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(572), leaf = seededRandom(7041);
  for (const hand of [-1,1]) {
    const end = hand>0 ? -38.73 : -37.48;
    const cuts = [end,-36.31,-34.72,-33.17,-31.64,-30.1,-28.26,-26.61,-24.88,-23.17,
      -21.47,-19.83,-18.27,-16.72,-15.09,-13.46,-11.85,-10.1,-8.37,-6.75,-5.23,-3.84,-2.53];
    for (let i=1; i<cuts.length; ++i) {
      cheek(stone,gallery,hand,cuts[i-1],cuts[i],.86+.23*form());
      if (i%8===0) yield;
    }
    for (let i=0; i<(low ? 54 : 96); ++i) {
      const z = 3.99+form()*32.27;
      const x = 1.81+.75*form()**2;
      const hill = Math.min(1,Math.max(0,(z-11.5)/3));
      const dip = hand>0 ? Math.min(1,Math.max(0,1.61-.24*Math.abs(z-24.4))) : 0;
      const base = 164.56+.337*hill*(1-dip);
      const root = gallery.point(x*hand,-z,base);
      const size = .24+.37*form()*(.64+.32*Math.sin(z*1.33));
      tuft(leaves,root,size,low ? 5 : 9,i%4 ? willow : ginkgo,leaf,i%3!==0);
      if (i%5===0) limestone(stone,{
        x:root.x,z:root.z,yaw:gallery.angle+1.37+.6*form(),long:.24,short:.13,top:.17,
      },base,low,form,.89);
      if (i%12===11) yield;
    }
    for (const [z,size] of [[5.66,.66],[7.46,.88],[8.81,.72],[12.12,.65],[13.46,.76],[33.17,.74]]) {
      const y = 164.54+Math.min(.364,Math.max(0,(z-11.6)*.115));
      const root = gallery.point(hand*(2.7+form()*.31),-z,y);
      limestone(stone,{...root,yaw:gallery.angle+1.42,long:size*.78,short:size*.47,top:size*.86},
        y,low,form,.83);
      crown(leaves,root,size,size*1.42,willow,low,leaf,z>12 ? azalea : undefined,true);
      yield;
    }
  }
}

function* librarySteps(
  root: Object3D, time: IUniform<number>, low: boolean,
  scenes: readonly Object3D[], picks: Mesh[] | undefined, highlight: IUniform<number> | undefined,
) {
  joinLawn(root);
  const atlas = yield* gardenSprigs();
  const stone = new GardenMesh(), leaves = new GardenMesh(atlas);
  yield* border(stone,leaves,low);
  yield* libraryRim(stone,leaves,low);
  yield* pondWalk(stone,leaves,low);
  const stoneFirst = stone.count, leafFirst = leaves.count;
  yield* readingCourts(stone,leaves,low);
  const stoneEnd = stone.count, leafEnd = leaves.count;
  if (scenes.some(hasPlums)) yield* libraryPlums(stone,leaves,low);
  const wall = yield* stone.build("library",time,low);
  if (wall) root.add(wall);
  const plants = yield* leaves.build("library",time,low);
  if (plants) root.add(plants);
  if (wall && plants) yield* seatGarden(root,[
    {mesh:wall,start:stoneFirst,end:stoneEnd,sprigs:false},
    {mesh:plants,start:leafFirst,end:leafEnd,sprigs:true},
  ],low);
  yield* libraryPond(root,time,low,atlas,picks,highlight);
}

export function addLibraryBorder(
  root: Object3D, time: IUniform<number>, low: boolean, slice: SliceOptions,
  scenes: readonly Object3D[], picks: Mesh[] | undefined, highlight: IUniform<number> | undefined,
) {
  return assembleGarden(librarySteps(root,time,low,scenes,picks,highlight),slice);
}
