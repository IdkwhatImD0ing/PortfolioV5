/**
 * The Formation floor is 50 m in radius. Its rail floats 40 cm above
 * the lawn. In the long downward view the lawn stopped on a hard yellow
 * edge, sometimes metres short of the rock underneath. Set an outcrop
 * across the break, rooted below both faces, with pines growing in the
 * joints. Leave the two approaches and the five banner silhouettes open.
 */
import type { IUniform, Mesh, Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import type { SliceOptions } from "../prepare";
import { assembleGarden } from "./arrival";
import { azalea, crown, jade, tuft, willow } from "./garden-leaves";
import { GardenMesh, type Tint } from "./garden-mesh";
import { limestone } from "./garden-stone";
import { trainedPine } from "./lawn-pines";
import { gardenSprigs } from "./sprigs";
import { formationAbutment } from "./formation-abutment";
import { lightInstrument } from "./dial-stations";
import { dressFormation } from "./formation-paving";
import { joinLawn } from "./terrace";

const rad = Math.PI / 180;
const soil = 219.60;
const holly: Tint = [.045, .103, .066];
const heath: Tint = [.135, .15, .049];
const rhododendron: Tint = [.6, .116, .151];
const slab: Tint = [.193, .206, .211];
const cover: Tint = [.057, .091, .048];

// Measured last metre of topsoil at each ten-degree line. The stone
// aprons are centred on 141° and 321°. No lawn behind the second one.
const rim = [54,66,66,66,65,64,63,64,66,64,66,65,64,65,65,64,66,66,67,65,64,64,64,66,67,69,68,67,67,58,50];

function place(a: number, r: number, h: number) {
  return { x: 65 + Math.cos(rad*a)*r, y: soil+h, z: -1195 + Math.sin(rad*a)*r };
}

function shoulder(a: number) {
  const i = Math.min(rim.length-2,Math.floor(a/10));
  return rim[i]+(rim[i+1]-rim[i])*(a/10-i);
}

const pines = [
  [19,61,6.4,2.7,1.36,981], [40,58,8.3,3.12,2.46,441], [43,61,4.1,2.57,1.04,931],
  [73,58,7.9,3.06,-.39,583], [82,60,4.4,1.28,2.63,248], [109,58,5.7,2.64,-2.16,581],
  [126,59,6.5,2.37,1.62,371], [161,58,5.94,3.06,1.71,176], [169,61,8.9,3.17,2.00,593],
  [199,60,5.18,1.65,3.6,861], [226,56,7.9,3.84,4.39,763], [232,58,4.26,2.21,3.16,391],
  [259,61,6.42,3.41,-.99,639], [275,57,8.84,2.96,3.01,416],
];

function* ledge(rock: GardenMesh, leaves: GardenMesh, low: boolean) {
  const random = seededRandom(2914), foliage = seededRandom(7631);
  // A coarse backing for the thin angular rim. Its inside and outside
  // edges are buried, only the split cap shows between boulders.
  for (const [a0,a1] of [[3,130], [153,291]]) {
    let previous = -1;
    for (let a=a0; a<=a1; a++) {
      const r = shoulder(a) + .16 + .91*Math.sin(.59*a) + .47*random();
      const h = .39+.66*random()+.22*Math.cos(.37*a);
      const base = rock.count;
      const c = Math.cos(a*rad), s = Math.sin(a*rad);
      for (const [dr,dy,tint,gain,ny] of [
        [-4.9,-.91,cover,.57,2],[-1.8,h*.55,cover,.81,3],[.18,h,slab,.91,2.48],
        [1.38,h-.86,slab,.65,.47],[3.37,-2.22,slab,.64,.51],[4.37,-5.81,slab,.47,.2],
      ] as const) {
        const p = place(a,r+dr,dy);
        rock.vertex(p.x,p.y,p.z,tint,gain*(.74+random()*.37),c,ny,s,.94);
      }
      if (previous!==-1) {
        for (let i=0;i<5;i++) {
          const j=previous+i, k=base+i;
          rock.index.push(j,k,j+1,k,k+1,j+1);
        }
      }
      previous=base;
      if (a%15===0) yield;
    }
    // Outcrops grouped around the larger drainage cuts, then a loose
    // line of smaller spalls. Their long axes run along bedding planes.
    for (let a=a0+2; a<a1-2; a+=1.62+random()*2.06) {
      const g = .52+.27*Math.cos(.219*a)+.21*Math.sin(.52*a);
      const width = 1.14+1.58*g+1.3*random();
      const height = .81+1.86*g+1.19*random();
      const r = shoulder(a)-.71+random()*2.1;
      const foot = place(a,r,-1.86);
      limestone(rock,{...foot,long:width,short:width*(.62+.33*random()),top:height+1.86,
        yaw:a*rad+1.14+.82*random()},foot.y,low,random,.98);
      const root = place(a+.59*width,r-1.81,-.13);
      const tint = a%7>4 ? willow : holly;
      crown(leaves,root,width*.94,.93+height*.89,tint,low,foliage,undefined,true);
      if (g>.37 && !low) {
        const spur = place(a+.69*width,r+3.17,-3.64);
        limestone(rock,{...spur,long:width*1.47,short:width*1.04,top:height+1.48,
          yaw:a*rad+.92+.31*random()},spur.y,false,random,.91);
        crown(leaves,place(a+.53*width,r+3.17,-1.97),width*1.26,height*1.18,holly,false,foliage,undefined,true);
      }
      if (g>.47 || !low) {
        const near = place(a-.63*width,r-1.73,-.09);
        crown(leaves,near,width*.82,1.08+g,jade,true,foliage);
        tuft(leaves,near,1.19,low ? 6 : 16,heath,foliage,true);
      }
      yield;
    }
    for (let a=a0+1; a<a1-.67; a+=.79+random()*1.43) {
      const pocket = Math.cos(.15*a+.71*Math.sin(.28*a));
      if (pocket < -.64) continue;
      const r = 51.78+random()*Math.min(5.24,shoulder(a)-53.);
      const p = place(a,r,-.27);
      const w = .58+1.49*random(), h = w*(.59+.68*random());
      limestone(rock,{...p,long:w,short:w*.68,top:h+.24,yaw:a*rad+.74+.66*random()},p.y,true,random,.96);
      const side = place(a+.68*w,r-.39,-.087);
      const flowers = pocket>.68 ? a>176 ? azalea : rhododendron : undefined;
      crown(leaves,side,w*.87+.34,h*.94+.58,pocket>.3 ? jade : willow,low,foliage,flowers);
      if (!low) tuft(leaves,side,.89,14,heath,foliage,true);
      yield;
    }
  }
  // Two old, nearly black blocks stand above the outermost ground.
  // Positions and elevations from direct ray hits on the two caps,
  // including the cleft just below the steep downward turn at 1252.
  const heads = [
    [-4.4,223,-1213.6],[-1.4,222.7,-1220.3],[-7.4,224.6,-1219.1],
    [-6.9,223.9,-1222.1],[-2.9,223,-1227.8],[.4,222.6,-1222.4],
    [9.4,219,-1239.3],[66.5,223.4,-1272.1],[71.9,221.4,-1270.3],
  ];
  for (const [x,y,z] of heads) {
    const yaw = random()*1.2-1.13;
    for (let j=0;j<3;j++) {
      const turn = yaw+j*2.0944;
      const u = j ? 2.08*Math.cos(turn) : 0, v = j ? 2.08*Math.sin(turn) : 0;
      const h = 1.47+random()*1.48;
      const w = 1.48+random()*1.41;
      limestone(rock,{x:x+u,z:z+v,long:w,short:w*.83,top:h+2.36,yaw:yaw+.26*random()},y-2.36,low || j>0,random,.99);
      const p = {x:x+u*.75, y:y+.03, z:z+v*.83};
      crown(leaves,p,w+.43,h+.77,j ? jade : holly,low || j>0,foliage,undefined,true);
      if (j===0) tuft(leaves,p,1.42,11,willow,foliage,true);
    }
    yield;
  }
  for (const [a,r,h,lean,yaw,seed] of pines) {
    const p = place(a,r,-.08);
    // More than a hundred metres away at the hold. Keep a narrow
    // crown, with individual sprays along its silhouette.
    yield* trainedPine(rock,leaves,true,p.x,p.y,p.z,h,lean,yaw,seed);
  }
}

export function* formationBeds(root: Object3D, time: IUniform<number>, low: boolean) {
  let site = false, ramp = false;
  root.traverse(o => {
    const m = o as Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.name==="baked.formation_A0.detail.rock" &&
        m.geometry.attributes.position.count===27781 && m.geometry.index?.count===74868) ramp=true;
    if (m.isMesh && !Array.isArray(m.material) && m.material.name === "baked.formation_A0.detail.ground") site = true;
  });
  if (!site) return;
  const rock = new GardenMesh(), leaves = new GardenMesh(yield* gardenSprigs());
  yield* ledge(rock,leaves,low);
  if (ramp && !(typeof window!=="undefined" && /[?&]landing=0\b/.test(window.location.search))) {
    yield* formationAbutment(rock,leaves,low,root);
  }
  const shelf = yield* rock.build("formation",time,low);
  const grove = yield* leaves.build("formation",time,low);
  joinLawn(root);
  lightInstrument(root,low);
  dressFormation(root,low);
  if (shelf && grove) root.add(shelf,grove);
}

export function addFormationBeds(root: Object3D, time: IUniform<number>, low: boolean, slice: SliceOptions) {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("scree") === "0") return;
  return assembleGarden(formationBeds(root,time,low),slice);
}
