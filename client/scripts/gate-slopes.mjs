/**
 * From client with Node 24+ and both gate LFS packs, run
 * node scripts/gate-slopes.mjs [output.ts]
 * Generates the centimetre survey, sky and solar visibility, and planted
 * positions in src/app/sect/experience/gate-slopes-light.ts.
 */
import { writeFileSync } from "node:fs";
import { Box3, DoubleSide, Ray, Vector3 } from "three";
import { cliffTriangles, load, spatial } from "./gate-slopes-source.mjs";
import { cutBeds } from "../src/lib/sect/causeway-beds.ts";
import { GATE_BEDS, gateSlopes } from "../src/app/sect/experience/gate-slopes.ts";
import { gateBank } from "../src/app/sect/experience/gate-slopes-bank.ts";
import { disk, key, sky, vertexLight } from "./causeway-rays.mjs";

const target = new URL("../src/app/sect/experience/gate-slopes-light.ts",import.meta.url);
const limit = new Box3(new Vector3(-251,-36,22),new Vector3(67,89,188));
const high = await load("gate"), low = await load("low/gate");
const sides = [high,low].map(root => {
  if (!gateSlopes([root])) throw Error("Remeasure the gate hillside");
  return spatial(cliffTriangles(root,limit,name => name.startsWith("gatebakedA1detail")));
});
const profile = [];
const ray = new Ray();
function drop(tree,x,z) {
  ray.origin.set(x,88,z);
  ray.direction.set(0,-1,0);
  return tree.raycastFirst(ray,DoubleSide);
}
const bank = gateBank(cutBeds(GATE_BEDS,true),(x,z) => {
  const [a,b] = sides.map(tree => drop(tree,x,z));
  if (!a || !b || Math.abs(a.point.y-b.point.y)>.005) throw Error("Unshared ground at "+[x,z]);
  const h = Math.round(a.point.y*100)+8192;
  profile.push(h&255,h>>8);
  return (h-8192)/100;
});
let step;
do { step = bank.next(); } while (!step.done);
const stone = step.value;
const ground = [];
for (const i of stone.index) for (let k=0; k<3; k++) ground.push(stone.position[i*3+k]);
const slope = spatial(ground), scene = cliffTriangles(high,limit);
for (const x of ground) scene.push(x);
const world = spatial(scene);
console.log("Casting against",scene.length/9,"triangles including stone, staircase, gateway and packed pines");
const exposure = Buffer.from(vertexLight(stone,world,34,7,203),"base64");

// Plant on upward, exposed ledges of the new stone only. A wider root
// flare requires the wood above it to be clear of rock and other branches.
const trees = [
  [-36.9,55.3,7.4],[-31.2,62.6,4.6],[-44,59.6,5.3],
  [-29.1,69.6,6.7],[-27,86.1,5.3],[-20.4,89.2,6.4],[-17.3,99.2,3.9],
  [38.6,56.3,6.8],[32.7,60,5.2],[27.6,63.6,4.4],[31.5,67.9,7.2],
  [24.8,76.1,5.8],[26.7,85.4,4.2],[19.4,93.9,5.1],[18.8,101.3,4.8],
];
let seed = 7365;
function random() {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
}
const roots = [], data = [], crowns = [];
function plant(cx,cz,r,h,tall,attempts) {
  let best = -Infinity, site;
  for (let j=0; j<attempts; j++) {
    const x = Math.round((cx+(random()*2-1)*r)*100)/100;
    const z = Math.round((cz+(random()*2-1)*r)*100)/100;
    if (Math.abs(x)<10.74+h*.76 || z<46.89 || z>115.6) continue;
    const hit = drop(slope,x,z);
    if (!hit || hit.face.normal.y < (tall ? .67 : .29)) continue;
    const y = hit.point.y;
    if (y<-10 || y+h>39.5 || Math.abs(drop(world,x,z).point.y-y)>.002) continue;
    if (roots.some(([a,b,s]) => Math.hypot(a-x,b-z)<(s+h)*.32)) continue;
    const shoulder = .19*h*Math.sign(x);
    const check = drop(world,x+shoulder,z+h*.09);
    if (check && check.point.y>y+.29*h) continue;
    const score = .61*hit.face.normal.y+.08*y - .41*Math.hypot(cx-x,cz-z)/r;
    if (score>best) { best = score; site = [x,Math.round(y*100)/100,z]; }
  }
  if (!site) {
    if (tall) throw Error("No clear shoulder at "+[cx,cz]);
    return;
  }
  const [x,y,z] = site;
  ray.origin.set(x+.19*h*Math.sign(x),y+.69*h,z+h*.09);
  let sun = 0, ambient = 0;
  for (const d of disk) {
    ray.direction.copy(d);
    if (!world.raycastFirst(ray,DoubleSide,.01,203)) sun++;
  }
  for (const d of sky) {
    ray.direction.set(d.y,d.x,d.z);
    const gap = world.raycastFirst(ray,DoubleSide,.01,30)?.distance ?? Infinity;
    ambient += 1-Math.exp(-gap/6);
  }
  roots.push([x,z,h]);
  crowns.push([ray.origin.clone(),h]);
  const p = Buffer.alloc(9);
  p.writeInt16LE(Math.round(x*100));
  p.writeInt16LE(Math.round(y*100),2);
  p.writeInt16LE(Math.round(z*100),4);
  p[6] = Math.round(h*10)+(tall ? 128 : 0);
  p[7] = Math.round(255*ambient/sky.length);
  p[8] = Math.round(255*sun/disk.length);
  data.push(p);
}
for (const [x,z,h] of trees) plant(x,z,3.5,h,true,270);
for (const sign of [-1,1]) {
  for (let i=0; i<65; i++) {
    const x = sign * (11.06+random()*3.5);
    const z = 47+random()*64;
    plant(x,z,1.34,.41+random()*1.07,false,16);
  }
  for (let i=0; i<49; i++) {
    const z = 52+random()*50;
    const x = sign * (15.3+random()*(18.2-.21*(z-52)));
    plant(x,z,2.65,.92+random()*1.37,false,19);
  }
}
console.log("Planting",trees.length,"pines and",roots.length-trees.length,"shrubs");
// Estimate the loss of light through the planted crowns. The larger
// pines have a wide, thin canopy, with gaps between clusters of needles.
// Integrate the length of the solar ray under each crown. Broad contact
// shadow is stable while the individual sprays move in the breeze.
const delta = new Vector3();
for (let i=0; i<exposure.length; i++) {
  const p = new Vector3().fromArray(stone.position,3*i);
  let skyLoss=0, sunLoss=0;
  for (const [c,h] of crowns) {
    const r = h*(h>3 ? .46 : .73);
    delta.copy(c).sub(p);
    const dist2 = delta.lengthSq();
    if (dist2<4*r*r) skyLoss += .31*Math.max(0,1-dist2/(4*r*r));
    const t = delta.dot(key);
    if (t<0) continue;
    delta.addScaledVector(key,-t);
    delta.y *= h>3 ? 1.39 : 1;
    const d2 = delta.lengthSq()/(r*r);
    if (d2<1) sunLoss += 1.37*Math.sqrt(1-d2);
  }
  const ambient = Math.round((exposure[i]>>4)*Math.exp(-skyLoss));
  // Damp strata below the terrace reflect less of the direct warm key.
  const damp = Math.min(1,Math.max(0,(26-p.y)/19));
  const sun = Math.round((exposure[i]&15)*Math.exp(-sunLoss)*(1-.39*damp));
  exposure[i] = ambient*16 + sun;
}
const result = [
  "// Generated by scripts/gate-slopes.mjs. One measured terrain shared by both tiers.",
  'export const gateHeights = "'+Buffer.from(profile).toString("base64")+'";',
  'export const gateLight = "'+exposure.toString("base64")+'";',
  'export const gateRoots = "'+Buffer.concat(data).toString("base64")+'";',
  "export const gatePineCount = "+trees.length+";",
  "",
];
writeFileSync(process.argv[2] ?? target,result.join("\n"));
