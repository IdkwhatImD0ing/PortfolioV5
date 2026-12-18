import type { BufferGeometry, IUniform, Mesh, MeshBasicMaterial, Object3D } from "three";
import { seededRandom } from "@/lib/sect/travel";
import { understoryBed, understoryEnabled, vergeDistance } from "@/lib/sect/understory-field";
import type { SliceOptions } from "./prepare";
import { assembleGarden } from "./reflect/arrival";
import { crown, jade, tuft, willow, type Random, type Root } from "./reflect/garden-leaves";
import { GardenMesh, type Tint } from "./reflect/garden-mesh";
import { limestone } from "./reflect/garden-stone";
import { gardenSprigs } from "./reflect/sprigs";
import { seatOutcrops, type Outcrop } from "./understory-contact";

const gate = understoryBed("gate")!;
const sedge: Tint = [.211,.222,.061];
const bracken: Tint = [.123,.199,.059];
const laurel: Tint = [.074,.127,.067];
const rose: Tint = [.58,.247,.233];
const stone: Tint[] = [[.172,.162,.152],[.191,.176,.162],[.219,.193,.157],[.164,.163,.157]];

// Low ledges on the flat shoulder of the Gate island. Follow the exposed
// bedding on either side. Leave the middle of each meadow open. A broken
// continuation of the western ledge runs below the departure stairs.
// X, Z, strike in radians, half length, exposed height, shrub canopy.
// The last value marks a few clumps of flowering azalea in the gaps.
const beds: Outcrop[] = [
  [36.6, 16.4, -.94, 2.46, 2.12, 1.61],
  [33.8, 19.2, -.71, 1.23, .62, 0],
  [29.3, 24.9, -.45, 1.15, .48, 1.12, true],
  [26.9, 24.4, -.72, .58, .21, 0],
  [25.2, 5.4, -.38, .86, .43, .93],
  [31.2, .2, -.74, 1.54, .78, 1.12],
  [35.8, -4.9, .06, 2.33, 1.08, .50],
  [31.4, -18.5, .32, 1.58, .57, 1.26],
  [24.1, -25.6, -.46, .85, .35, 0],
  [14.4, -34.2, .08, 1.87, 1.12, 1.05, true],
  [-11.2, -31.8, .63, .68, .33, .64],
  [-15.7, -34.8, .41, 2.06, 1.83, 1.49, true],
  [-20.2, -37.1, .46, 1.18, .59, .77],
  [-25.5, -29.7, -.89, 1.29, .86, 0],
  [-29.1, -23, -1.19, .86, .31, .87],
  [-34.9, -6.3, .57, 2.39, 1.87, 1.68],
  [-26.4, -3.1, .31, .89, .32, .65],
  [-29.7, 14.2, .98, 1.94, 1.58, 1.23, true],
  [-32.6, 11.4, .64, 1.15, .58, 0],
  [-26.9, 19.2, 1.43, .91, .42, 1.03],
];

/** Tilted slabs breaking through the moss. A chipped chamfer separates
 * the jagged upright fractures from the long inclined face, with a dark
 * cut where the next, lower flake has pulled away from it. */
function slab(
  mesh: GardenMesh, p: Root, yaw: number, long: number, short: number,
  height: number, pitch: number, random: Random, low: boolean,
) {
  const tint = stone[Math.floor(random()*stone.length)];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const roll = (random()-.5)*.37, drift = .16*random()-.06;
  const n = low ? 7 : 11;
  const crack = Math.floor(random()*n);
  const rim = Array.from({length:n}, (_,i) => {
    const a = (i+.48*random())*Math.PI*2/n;
    const u = Math.cos(a), v = Math.sin(a);
    const r = (.84+.23*random())/Math.pow(u**4+v**4,.25);
    const split = i === crack ? .47 : .12*random();
    return {u:u*r, v:v*r, split, light:.79+.26*random()};
  });
  const layer = low ? [0,.81,1] : [0,.37,.84,1];
  for (const t of layer) {
    const start = mesh.count;
    for (const {u,v,split,light} of rim) {
      const cap = t === 1;
      const r = 1.04-t*.12-.16*Number(cap)-split+random()*.11;
      const x = u*r + drift*t, z = v*r + .16*t;
      const y = t*(.72+pitch*x+roll*z+.14*(random()-.5));
      // An almost vertical face can catch the rising sun. The exposed
      // bevel is lighter and its normal turns into that of the dip plane.
      const ny = cap ? 1 : t>.8 ? .67 : .05;
      const nx = cap ? -pitch*height/long : u;
      const nz = cap ? -roll*height/short : v;
      mesh.vertex(
        p.x + x*long*c - z*short*s, p.y + (t ? height*y : -.14), p.z + x*long*s + z*short*c,
        tint, (.27+.84*Math.sqrt(t))*light*(1-1.45*split), nx*c-nz*s, ny, nz*c+nx*s, .83,
      );
    }
    if (t) mesh.join(start-n,start,n);
  }
  const u = -pitch*height/long, v = -roll*height/short;
  const center = mesh.vertex(p.x,p.y+height*.78,p.z,tint,1.06,u*c-v*s,1,v*c+u*s,.89);
  for (let i=0; i<n; ++i) mesh.index.push(center-n+i,center,center-n+(i+1)%n);
}

function plant(rock: GardenMesh, leaves: GardenMesh, bed: Outcrop, low: boolean) {
  const [x,z,yaw,r,h,bush,bloom] = bed;
  const seed = Math.round(2734*x + 7941*z);
  const shape = seededRandom(seed), rubble = seededRandom(seed+3), grow = seededRandom(seed+7);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (a: number, b: number) => ({
    x: x + c*a - s*b, y: gate.y-.026, z: z + s*a + c*b,
  });
  const width = (.35+.31*shape())*r;
  const side = shape() < .5 ? -1 : 1;
  const pitch = (.28+.24*rubble())*(rubble()<.5 ? -1 : 1);
  slab(rock, at(0,0), yaw,r,width*.91,h,pitch,rubble,low);
  if (r>1.14) {
    slab(rock, at(-.23*r,side*width), yaw+.12,r*.81,width*.45,h*.78,pitch,rubble,low);
    if (!low) slab(rock, at(.45*r,-side*.79*width), yaw-.17,r*.62,width*.48,h*.47,pitch,rubble,true);
  }

  // Offset the lower courses along the same seam. Many of the small
  // fragments are buried deep enough to show only a corner in the grass.
  const count = low ? Math.round(r*1.1) : 3 + Math.round(r*1.6);
  for (let i=0; i<count; ++i) {
    const a = i === 0 ? 1.23 : (i%2 ? -1 : 1)*(.72+1.42*shape());
    const b = i === 0 ? -.47 : (2*shape()-1)*1.8;
    const long = r*(i === 0 ? .51 : .089+.27*shape());
    const p = at(r*a, b*width);
    limestone(rock, {
      ...p, long, short:long*(.38+.57*shape()), yaw:yaw+.76*(shape()-.5),
      top: long*(.45+.39*shape()),
    }, gate.y-.045, true, rubble, .78);
  }

  // Roots nestle between the blocks. Keep the taller, darker growth
  // behind the spread of fronds along the exposed side of the ledge.
  if (bush) {
    const root = at(-.67*r,side*width);
    const hue = bloom ? jade : grow() < .54 ? laurel : willow;
    crown(leaves, root, bush, bush*(.92+.46*grow()), hue, low, grow, bloom ? rose : undefined);
    tuft(leaves, root, bush*.89, low ? 4 : 8, jade, grow);
    if (bush > .79) {
      const offset = at(.21*r, side*(width+.64*bush));
      crown(leaves, offset, bush*.81, bush*.72, hue, low, grow, undefined, !bloom);
    }
    if (!low && bush > 1.19) {
      const offset = at(-1.26*r,side*(width+.44*bush));
      crown(leaves, offset, bush*.71, bush*.49, willow, low, grow);
    }
  }
  const tufts = (low ? 3 : 7) + Math.floor(r*(low ? 1.8 : 4));
  for (let i=0; i<tufts; i++) {
    const d = 3.4*shape()-1.7;
    const f = i%3 ? -side : side;
    const p = at(d*r,f*(width*(.67+.91*shape())+shape()*.91));
    if (vergeDistance(gate,p.x,p.z) < .92) continue;
    const fern = f !== side && grow() < .79;
    const scale = (.35+grow()*.78)*(1.23-.34*Math.abs(d));
    tuft(leaves, p, scale, low ? 4 : 7, fern ? bracken : grow()<.37 ? sedge : willow, grow, fern);
    if (!low && fern && i%2) {
      const q = { x:p.x+.67*f, y:p.y, z:p.z+.48*grow() };
      tuft(leaves, q, scale*.72, 6, jade, grow, true);
    }
  }
}

function* rockery(root: Object3D, time: IUniform<number>, low: boolean, contact: boolean) {
  const sprigs = yield* gardenSprigs();
  const rock = new GardenMesh(), leaves = new GardenMesh(sprigs);
  let masonry: Mesh<BufferGeometry, MeshBasicMaterial> | undefined;
  try {
    for (const bed of beds) {
      plant(rock, leaves, bed, low);
      yield;
    }
    masonry = yield* rock.build("gate", time, low);
    const plants = yield* leaves.build("gate", time, low);
    if (masonry && plants) {
      masonry.name = "sect.gate.rockery";
      plants.name = "sect.gate.undergrowth";
      // Low lacks the live sun shadow. Keep some of the lee side in
      // cool skylight instead of letting the cut faces turn gold.
      if (low) {
        masonry.material.color.setRGB(.63,.69,.74);
        plants.material.color.setRGB(.71,.76,.72);
      }
      if (contact) seatOutcrops(root,low,beds);
      root.add(masonry, plants);
    }
  } finally {
    // A cancelled slice may interrupt either build before the owner
    // receives both meshes. The normal chunk disposal covers the rest.
    if (!masonry?.parent) {
      masonry?.geometry.dispose();
      masonry?.material.dispose();
      sprigs.dispose();
    }
  }
}

/** The survey depends on the current baked lawn height and stair runs. */
export async function addGateUnderstory(
  root: Object3D, time: IUniform<number>, low: boolean, revision: string | undefined,
  slice: SliceOptions = {}, search = typeof window === "undefined" ? "" : window.location.search,
) {
  if (revision !== "5be51197ad5c3cb1" && revision !== "40349eae47e215e8") return;
  if (!understoryEnabled(search) || /[?&]rockery=0\b/.test(search)) return;
  await assembleGarden(rockery(root, time, low, !/[?&]rockfoot=0\b/.test(search)), slice);
}
