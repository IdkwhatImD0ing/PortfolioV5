/**
 * Bake the fracture lighting and the perched woodland once, on CPU.
 * Node 22.18+ after scripts/craft-reference.mjs. The optional argument writes
 * an intermediate sample outside the live tree for local lighting studies.
 * Use --divide for the outer shelves and steles, --basin for the hollow
 * under the sword, --ravines for the banks below the eastern groves, or
 * --outer for the folded ridge across the Library and the upper spur,
 * --cleft for the return view across the Cloud Bridge.
 */
import { writeFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { cutBeds } from "../src/lib/sect/causeway-beds.ts";
import { CLEFT, SHRINE_RIDGES } from "../src/lib/sect/causeway-spires.ts";
import { DIVIDE } from "../src/lib/sect/causeway-divide.ts";
import { BASIN } from "../src/lib/sect/causeway-basin.ts";
import { RAVINES } from "../src/lib/sect/causeway-ravines.ts";
import { OUTER } from "../src/lib/sect/causeway-outer.ts";
import { paveStones } from "../src/lib/sect/causeway-paving.ts";
import { STONES } from "../src/lib/sect/causeway-stones.ts";
import { disk, occluders, rev, vertexLight } from "./causeway-rays.mjs";

function rockFaces({ position, index }) {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(position, 3));
  geo.setIndex(new BufferAttribute(index.slice(), 1));
  return new MeshBVH(geo);
}

// Disperse seeds onto both actual sets of capstones. Discard a patch if its
// crowns or roots would be hidden behind a cliff, or if a smaller ledge on
// Low leaves nowhere for the roots. A few metres of shade are enough for
// shrubs, but the tallest leaders need several metres of clear sky.
function coppices(beds, detail, low, scene) {
  const surface = rockFaces(detail), coarse = rockFaces(low);
  const ray = new Ray(), direction = new Vector3();
  const roots = [];
  let seed = 0x236576;
  const rand = (min, max) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + (max - min) * seed / 4294967296;
  };
  const snap = u => Math.round(u * 8) / 8;
  function plant(x, y, z, h, pine, cap) {
    x = snap(x);
    z = snap(z);
    const reach = cap ? 8 : 2;
    ray.origin.set(x, y + reach, z);
    ray.direction.set(0, -1, 0);
    const hit = surface.raycastFirst(ray, DoubleSide, 0, 2 * reach);
    if (!hit || hit.face.normal.y < (pine ? .53 : .27)) return;
    const lower = coarse.raycastFirst(ray, DoubleSide, 0, 2 * reach);
    if (!lower || Math.abs(lower.point.y - hit.point.y) > h * .34) return;
    y = snap(hit.point.y);
    if (beds === RAVINES && x < -96 && z > -600) {
      if (y+h > 138 || h > 3.8) return;
      for (const [u,t,v] of STONES) {
        if (Math.hypot(x-u,y+h-t,z-v)<3.1) return;
      }
    }
    if (y > (beds === OUTER ? 365 : x < -370 ? 316 : x > 265 && x < 320 ? 219 : 185) || y < 49) return;
    if (beds === OUTER && Math.hypot(x-297,z+958.92)<11) return;
    if (beds === BASIN) {
      // Leave the tips hanging bare under the island. Keep the approach
      // clear where the high end of the first catenary meets the bluff.
      if (x > -68 && x < 1 && z > -497 && z < -440 && y > 55) return;
      if (z < -501 && z > -510 && x < -105 && x > -121 && h > 4.71) return;
      if (x > 43 && z < -364 && z > -401 && y+h > 94) return;
    }
    if (y + h > 189 && Math.hypot(x + 232, z + 400) < 18) return;
    if (y + h > 152 && Math.hypot(x - 234.54, z + 681.65) < 16) return;
    for (const q of roots) {
      const space = (q.h + h) * (q.pine && pine ? .33 : .225);
      if ((x-q.x) ** 2 + (z-q.z) ** 2 + (y-q.y) ** 2 * .31 < space ** 2) return;
    }
    ray.origin.set(x, y + .18, z);
    ray.direction.set(0, 1, 0);
    if (scene.raycastFirst(ray, DoubleSide, .02, h * 1.13)) return;
    ray.origin.y = y + h * .64;
    let exits = 0;
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      direction.set(Math.cos(a), .14, Math.sin(a)).normalize();
      ray.direction.copy(direction);
      if (!scene.raycastFirst(ray, DoubleSide, .015, 14)) exits++;
    }
    if (exits < 3) return;
    let open = 0;
    for (const d of disk) {
      ray.direction.copy(d);
      if (!scene.raycastFirst(ray, DoubleSide, .015, 310)) open++;
    }
    roots.push({ x, y, z, dy: snap(lower.point.y) - y, h, pine, light: open / disk.length });
  }

  // The green cap follows rock depth. Pines on the rise give way to scrub
  // and smaller hanging shrubs towards the crumbling outer lip.
  for (let pass = 0; pass < 3; pass++) {
    for (const [x, y, z, w, d, , turn] of beds) {
      const a = turn * Math.PI / 180;
      const s = Math.sin(a), c = Math.cos(a);
      const far = x < -338;
      const density = far ? [.021,.042,.035][pass] : [.045,.20,.43][pass];
      const fill = beds === OUTER ? .22 : beds === RAVINES ? .28 : beds === BASIN ? .36 : 1;
      const count = Math.ceil(density * Math.min(1140, w*d) * fill);
      for (let j = 0; j < count; j++) {
        const u = rand(-.96, .96) * w;
        const v = rand(pass === 2 ? .27 : -.86, .99) * d;
        const pine = !pass || pass === 1 && rand(0, 1) < .22;
        const height = far ? (pine ? rand(7,12.7) : rand(4.4,8)) :
          pine ? rand(4.9, 9.6) : pass === 1 ? rand(3.1, 6.8) : rand(2, 4.6);
        plant(x + c * u + s * v, y, z - s * u + c * v, height, pine, true);
      }
    }
  }

  // A holdfast in a weakened bed, followed by a loose colony along the seam.
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  for (let i = 0; i < detail.index.length; i += 3) {
    a.fromArray(detail.position, detail.index[i] * 3);
    b.fromArray(detail.position, detail.index[i + 1] * 3).sub(a);
    c.fromArray(detail.position, detail.index[i + 2] * 3).sub(a);
    n.crossVectors(b, c);
    const area = n.length();
    if (a.x < -338 && (a.y < 82 || rand(0, 1) < .81)) continue;
    if (area < .47 || n.y < .25 * area || n.y > .88 * area || rand(0, 1) > .22) continue;
    a.addScaledVector(b, .31).addScaledVector(c, .43);
    for (let k = 0; k < 4; k++) {
      plant(a.x + rand(-.63,.63), a.y, a.z + rand(-.67,.67), rand(1.83,3.52), false, false);
    }
  }

  // Avoid spending silhouette cards on distant low scrub behind the
  // overstorey at the far eastern boundary of the Library.
  if (beds === OUTER) for (let i=roots.length-1;i>=0;i--) {
    const { x,z,h } = roots[i];
    if ((x>330 || x>260 && z<-940 || z<-1200) && h<3.45) roots.splice(i,1);
  }
  // The return view across the Cloud Bridge resolves the larger clumps.
  // Leave the lower scrub out of the shared backdrop canopy.
  if (beds === CLEFT) for (let i=roots.length-1; i>=0; i--) {
    if (!roots[i].pine && roots[i].h < 4.33) roots.splice(i,1);
  }
  // World X,Y,Z at 1/8 m, Low's relative Y, height in dm and light.
  const bytes = Buffer.alloc(roots.length * 9);
  roots.forEach(({ x, y, z, h, dy, light, pine }, i) => {
    bytes.writeInt16LE(x * 8, i * 9);
    bytes.writeInt16LE(y * 8, i * 9 + 2);
    bytes.writeInt16LE(z * 8, i * 9 + 4);
    bytes[i * 9 + 6] = dy * 8 + 128;
    bytes[i * 9 + 7] = Math.round(h * 10) + (pine ? 128 : 0);
    bytes[i * 9 + 8] = Math.round(light * 255);
  });
  console.log(roots.filter(q => q.pine).length, "leaders in", roots.length, "rooted groups");
  return bytes.toString("base64");
}

function summit(ridges) {
  const detail = ridges.map(beds => cutBeds(beds, false));
  const low = ridges.map(beds => cutBeds(beds, true));
  const scene = occluders(detail), reduced = occluders(low);
  // Each mountain seeds its own grove. Packing in the same order as the
  // geometry preserves one mesh per material across both landscapes.
  const join = rows => Buffer.concat(rows.map(row => Buffer.from(row, "base64"))).toString("base64");
  return {
    detail: join(detail.map(shape => vertexLight(shape, scene, 56, 17, 318))),
    low: join(low.map(shape => vertexLight(shape, reduced, 56, 17, 318))),
    roots: join(ridges.map((beds, i) => coppices(beds, detail[i], low[i], scene))),
  };
}

const outer = process.argv[2] === "--divide";
const basin = process.argv[2] === "--basin";
const banks = process.argv[2] === "--ravines";
const fold = process.argv[2] === "--outer";
const east = process.argv[2] === "--cleft";
const name = east ? "cleft" : outer ? "divide" : basin ? "basin" : banks ? "ravines" : fold ? "outer" : "spire";
const file = new URL("../src/lib/sect/causeway-" + name + "-light.json", import.meta.url);
function hollow(beds) {
  // This bank only appears across the ravine. Both tiers use the same
  // joints, one set of light samples and one rooted edge.
  let shape = cutBeds(beds,true);
  if (beds === RAVINES) {
    const work = paveStones(shape,STONES);
    let step = work.next();
    while (!step.done) step = work.next();
    shape = step.value;
  }
  const scene = occluders([shape]);
  return {
    ...(beds === CLEFT ? { gate: rev["gate.glb.gz"], forge: rev["forge.glb.gz"] }
      : beds === OUTER ? { revision: rev["backdrop.glb.gz"] } : { arena: rev["arena.glb.gz"] }),
    light: vertexLight(shape,scene,56,17,318),
    roots: coppices(beds,shape,shape,scene),
  };
}
const data = east ? hollow(CLEFT) : basin || banks || fold ? hollow(fold ? OUTER : banks ? RAVINES : BASIN)
  : { revision: rev["backdrop.glb.gz"], shrine: summit(outer ? [DIVIDE] : SHRINE_RIDGES) };
writeFileSync(process.argv[east || outer || basin || banks || fold ? 3 : 2] ?? file, JSON.stringify(data) + "\n");
