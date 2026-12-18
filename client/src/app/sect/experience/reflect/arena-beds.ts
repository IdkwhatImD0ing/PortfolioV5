import type { IUniform, Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { ARENA_RAILS, arenaShrubs, hasArenaBank, RAIL_STEP, railRadius, type Shrub } from "./arena-bank";
import type { SliceOptions } from "../prepare";
import { arenaDrum, arenaSkirt } from "./arena-skirting";
import { bridgeFoot, departure, rearBank } from "./arena-landing";
import { lowFacing, lowPaving, shadeLowFacing } from "./arena-low";
import { arenaPavilions } from "./arena-pavilion";
import { arenaStands } from "./arena-stands";
import { assembleGarden } from "./arrival";
import { azalea, crown, ginkgo, jade, tuft, willow } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";
import { joinLawn } from "./terrace";
import { gardenSprigs } from "./sprigs";

const rad = Math.PI/180;
const grit: Tint = [.174,.153,.118], granite: Tint = [.336,.321,.287];

function place(angle: number, distance: number, y: number) {
  return { x:-35+distance*Math.cos(angle*rad), z:-485+distance*Math.sin(angle*rad), y };
}

/** A low footing keyed to the actual posts, with an apron extending
 * under both slopes. The last 2–4 cm of the pale stone meet the rail. */
function footing(mesh: GardenMesh, a: number, b: number, light: number) {
  const base = mesh.count;
  function profile(angle: number) {
    const r = railRadius(angle), c = Math.cos(angle*rad), s = Math.sin(angle*rad);
    function add(w: number, h: number, color: Tint, gain: number, up: number) {
      mesh.vertex(-35+(r+w)*c,h,-485+(r+w)*s,color,gain*light,-c,up,-s,.66);
    }
    add(-1.13,117.64,grit,.31,2);
    add(-.31,117.799,grit,.53,2);
    add(-.242,117.831,grit,.78,.08);
    add(-.214,117.97,granite,.87,.16);
    add(-.19,117.998,granite,1,4.1);
    add(.188,117.998,granite,.85,4.1);
    add(.256,117.865,grit,.67,.57);
    const apron = angle>210 && angle<224 ? .473 : 1.69;
    add(apron,117.776,grit,.31,2);
    add(apron+.04,117.17,grit,.24,1);
  }
  profile(a-.006);
  const n = mesh.count-base;
  profile(b+.006);
  mesh.join(base,base+n,n);
}

// Reference elevations at the exposed rim, in two-degree intervals.
// Between the rail and this rim the original hill is one long triangle.
const east = [2.3,1.9,1.6,1.8,2,1.9,2.6,3.2,3.7,3.9,3.9,3.6,2.4,1.6,1.9,1.9,1.9];
const south = [2.7,3.4,2.8,2.6,2.2,2.1,1.7,1.6,1.8,1.5,1.4,1.3,1.3,1.4];
function rise(angle: number, r: number) {
  const values = angle<45 ? east : south;
  const f = Math.min(values.length-1,Math.max(0,(angle-(angle<45 ? 6 : 56))*.5));
  const i = Math.min(values.length-2,Math.floor(f));
  const height = values[i]+(values[i+1]-values[i])*(f-i);
  const foot = railRadius(angle)+.69;
  return 117.9+height*Math.min(1,Math.max(0,(r-foot)/(48-foot)))+.258*Math.max(0,r-48);
}

/** Local breaks in the long bedding plane, including two narrower
 * slips leading down to the fence. A short root is visible inside the
 * vertical split, with the outer spray hanging below the shoulder. */
function* slips(earth: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(401), tips = seededRandom(8712);
  const heads = [
    [5.2,46.4,2.32,2.45], [7.8,45.8,1.78,1.77],
    [10.3,47.1,2.51,2.28], [10.7,51.1,1.93,1.26], [13.1,46.4,1.31,1.12],
    [17.2,46.6,2.18,1.31], [20.1,45.7,1.73,1.94], [23.7,47.8,2.86,1.8],
    [26.9,46.9,2.18,1.51], [30.2,49.3,2.21,1.09], [35.3,48.6,1.85,2.09],
    [58.2,48.3,2.62,2.14], [63.5,48.58,2.11,1.76], [67.4,47.33,1.72,1.43],
    [71.2,48.03,2.1,2.05], [75.3,46.9,1.84,2.1], [79.3,47.2,2.16,2.08],
  ];
  for (const [a,r,w,h] of heads) {
    for (let j=0; j<4; ++j) {
      const angle = j ? a+(form()-.54)*3.4 : a;
      const radius = j ? Math.max(railRadius(angle)+1.23,r-(.87+form())*w*.53) : r;
      const span = j ? w*(.21+.32*form()) : w;
      const y = rise(angle,radius)-.48;
      const head = place(angle,radius,y);
      const height = h*(j ? .36+.49*form() : 1);
      limestone(earth,{
        ...head,long:span,short:span*(.55+.29*form()),top:height+.51,yaw:angle*rad+.81+1.27*form(),
      },y,low || j>1,form,.87);
      const seat = place(angle+.31*span,radius-.39*span,y+height*.53+.22);
      if (j!==1) crown(leaves,seat,span*.87,span*(.56+.18*form()),j ? jade : willow,low,tips,undefined,true);
      if (!low || j===2) tuft(leaves,seat,span*.61,11,ginkgo,tips,true);
      yield;
    }
  }
}

function* ledges(earth: GardenMesh, leaves: GardenMesh, low: boolean) {
  const form = seededRandom(3159), spray = seededRandom(1729);
  for (const {start,radii} of ARENA_RAILS) {
    for (let i=-1; i<radii.length; ++i) {
      const a = start+RAIL_STEP*i;
      footing(earth,a,a+RAIL_STEP,.87+.29*form());
    }
    yield;
  }
  // Crossing joints and hollows break the artificial ramp behind the
  // fence. Several ledges interrupt the slope at different depths.
  for (const [from,to] of [[5,37],[55,83]]) {
    for (let row=0; row<3; ++row) {
      for (let a=from; a<to;) {
        const width = row===2 ? 1.36+1.73*form() : row ? .94+1.29*form() : .58+.71*form();
        a += width*(1.41+1.37*form());
        if (a>to || form()<.09) continue;
        const r = row===2 ? 49.94+1.71*form() : row ? 47.28+1.17*form() : railRadius(a)+1.21+.77*form();
        const y = rise(a,r);
        const foot = place(a,r,y);
        const dark = Math.sin(a*.52+row*.8);
        const yaw = a*rad+1.19+.64*form();
        const height = row ? (.54+.82*form())*width : .37+.88*form();
        limestone(earth,{...foot,long:width,short:width*(.43+.31*form()),yaw,top:height+.47},
          y-.52,low || width<.97,form,.9);
        if (dark<.42 || !row) {
          const side = place(a+.46*width,r-.51*width,y-.18);
          crown(leaves,side,width*(.83+.53*form()),height*.71+.61,
            dark<0 ? jade : willow,low,spray,undefined,dark>-.7);
          if (!row || !low) tuft(leaves,side,width*.93,low ? 8 : 15,jade,spray,true);
        }
        yield;
      }
    }
  }
  for (const [a,r,h,lean,yaw,seed] of [[11.5,49.7,5.9,2.37,2.1,862],[29.6,51.1,4.7,2.21,-1.04,296],
    [60,50.5,5,2.63,2.69,874],[76,48.8,6.1,2.37,-.2,159]]) {
    const foot = place(a,r,rise(a,r)-.33);
    yield* trainedPine(earth,leaves,low,foot.x,foot.y,foot.z,h,lean,yaw,seed);
  }
}

/** Replace the paired sphere and its fringe with separated sprays.
 * Keep their root in the same patch of ambient occlusion. */
function* beds(earth: GardenMesh, leaves: GardenMesh, plants: Shrub[], low: boolean) {
  const form = seededRandom(3193), tips = seededRandom(7205);
  for (const [i,seed] of plants.entries()) {
    const x0 = seed.x+35, z0 = seed.z+485;
    const radius = Math.hypot(x0,z0), a = Math.atan2(z0,x0)/rad;
    // The packed shrubs continue under the masonry seats. Reuse only
    // the visible roots. Allow enough clearance for the outer sprays
    // and their full travel in wind above the new drip course.
    if (a>-93 && a<3 && radius<46) continue;
    const departure = Math.abs(a+(a<0 ? 152 : -208));
    if (departure<5.3 && radius<46) continue;
    const guarded = (a>10 && a<38) || (a>52 && a<80) || (departure>5 && departure<32);
    const rail = guarded ? railRadius(a) : 55;
    const seat = radius>rail+1 ? radius : Math.min(rail-1.15,Math.max(35.43,radius));
    const k = seat/radius;
    const p = { x:x0*k-35,y:seed.y-.067*(seat-radius),z:z0*k-485 };
    const size = Math.min(seed.spread*(.99+.49*form()),(seat-34.19)*.46,Math.abs(rail-seat)*.62);
    const theta = 6.283*form();
    const shade = i%6===3 ? ginkgo : i%5<2 ? willow : jade;
    const blossom = i%11===3;
    // Outside the approach rails the rock face rises back through the
    // planting. Keep the tall shoots visible above it. The small ones
    // are buried, except below the eastern dip in the outer shoulder.
    const shoulder = seat>44 && ((a>80 && a<175) || (a>-31 && a<6) || (a>-118 && a< -93));
    const buried = shoulder && size<1 && (a> -31 || seat>46.8);
    const height = size*(.63+.67*form());
    if (!buried) crown(leaves,p,size*1.14,height,shade,low || shoulder,tips,blossom ? azalea : undefined,i%5<2);
    const x = p.x+.73*size*Math.cos(theta), z = p.z+.73*size*Math.sin(theta);
    if (!shoulder && (!low || i%3===2)) tuft(leaves,{x,y:p.y-.01,z},size*.93,11,i%4 ? shade : ginkgo,tips,i%3!==1);
    if (!shoulder && size>.74 && i%3===0) crown(leaves,{x,y:p.y-.02,z},size*.62,size*.71,willow,low,tips,undefined,true);
    if (i%5===0) limestone(earth,{x,z,yaw:theta,long:size*.54,short:size*.36,top:size*.52},p.y,low || size<1.29,form,.73);
    // Hidden roots above skip the loop. Check the arrival budget after
    // each visible root, so a long run of skips cannot join work slices.
    yield;
  }
  for (const [from,to] of [[4,35],[55,82],[-146,-122],[177,201]]) {
    for (let a=from; a<to; a+=.48+form()*.82) {
      const r = 34.76+.37*form(), h = .33+.57*form();
      const root = place(a,r,118.56-.04*(r-34));
      tuft(leaves,root,h,low ? 6 : 12,a%3>1 ? ginkgo : jade,tips,true);
      if (!low) tuft(leaves,root,h*.83,7,willow,tips);
      yield;
    }
  }
}

function* garden(root: Object3D, scenes: readonly Object3D[], time: IUniform<number>, low: boolean) {
  const shrubs = scenes.map(arenaShrubs).find(list=>list?.length);
  const bank = hasArenaBank(root);
  if (!shrubs && !bank) return;
  const stone = new GardenMesh(), leaves = new GardenMesh(yield* gardenSprigs());
  const lightFloor = bank && low && lowPaving(root);
  if (lightFloor) yield* lowFacing(stone);
  if (bank) {
    joinLawn(root);
    yield* ledges(stone,leaves,low);
    yield* slips(stone,leaves,low);
    yield* arenaSkirt(stone,leaves,low);
    yield* arenaDrum(stone,low);
    yield* arenaStands(stone,low);
    yield* arenaPavilions(stone,low);
    yield* departure(stone,low);
    yield* bridgeFoot(stone,leaves,low);
    yield* rearBank(stone,leaves,low);
  }
  if (shrubs) yield* beds(stone,leaves,shrubs,low);
  const wall = yield* stone.build("arena",time,low);
  if (lightFloor && wall) shadeLowFacing(wall.material);
  if (wall) root.add(wall);
  const plants = yield* leaves.build("arena",time,low);
  if (plants) root.add(plants);
}

export function addArenaGarden(
  root: Object3D, scenes: readonly Object3D[], time: IUniform<number>, low: boolean, slice: SliceOptions,
) {
  return assembleGarden(garden(root,scenes,time,low),slice);
}
