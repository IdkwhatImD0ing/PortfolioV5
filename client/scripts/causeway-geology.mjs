/**
 * Recreate the hillside visibility and cross-shadow after changing a bed.
 * Run using Node 22.18+ after scripts/craft-reference.mjs. The generated
 * file holds one byte per rock vertex. The fitted plans stay in source.
 */
import { writeFileSync } from "node:fs";
import { DoubleSide, Ray } from "three";
import { cutBeds, SHELF } from "../src/lib/sect/causeway-beds.ts";
import { disk, occluders, rev, vertexLight } from "./causeway-rays.mjs";

// Tallest leaders avoid the cantilevers. Scrub occupies the damp joints
// between them. Root heights follow each tier's actual chipped capstones.
// Trees include the lateral displacement of the highest crown.
const trees = [
  [-62.3,-76.7,4.8,-1.47,1.12],
  [-54.9,-80.3,3.2,.91,.64],
  [-48.1,-78.4,4.52,-.91,.23],
  [-63.4,-96.2,5.89,-1.07,-.92],
  [-59.8,-106.2,4.2,.81,.67],
  [-46.9,-92.1,4.6,-.68,.51],
  [-36.2,-87.5,4.2,.94,1.14],
  [-33.4,-103.1,4.91,.64,.51],
];
const scrub = [
  [-67.1,-81.9,1.34], [-64.5,-80.4,1.51], [-64.7,-78.6,1.62], [-62.6,-77.3,.95],
  [-61.7,-76,1.04], [-60.7,-77.5,1.4], [-60.9,-74.9,1.46], [-62.1,-72.1,1.22],
  [-63.7,-72.5,.97], [-60.2,-72.9,1.25], [-56.7,-73.2,1.56], [-55.7,-73.9,1.1],
  [-54.8,-75.2,1.36], [-54.2,-75.9,1.48], [-52.6,-75.1,1.25], [-49.4,-76.9,1.41],
  [-47.4,-77.2,.91], [-46.2,-76.8,.85], [-45.5,-77,1.24], [-43.9,-77.9,1.12],
  [-43.1,-77.4,1.22], [-41.4,-77.2,.78], [-39.7,-77.5,.7], [-37.8,-79.5,1.27],
  [-36.7,-82.8,1.52], [-36.4,-84.4,1.31], [-35.7,-86.4,1.44], [-34.2,-88.4,1.33],
  [-35.5,-93.9,1.64], [-34.3,-96.2,1.8], [-33.6,-97.7,1.43], [-36.3,-97.6,1.68],
  [-38.5,-95.8,1.7], [-40.1,-94.6,1.44], [-41.8,-94.3,.82], [-43.1,-93,1.24],
  [-45.2,-92.3,1.63], [-45.7,-90.5,2], [-44.1,-88.4,1.12], [-44.8,-84.2,.94],
  [-45.3,-83.2,1.37], [-45.7,-81.9,1.13], [-46.7,-82.8,1.72], [-47.3,-84.7,.98],
  [-48.1,-82.7,1.19], [-48.5,-80.8,1.32], [-49.8,-80.7,1.55], [-51.3,-79.5,.93],
  [-50.7,-83.3,1.4], [-51.8,-83.9,1.23], [-55.4,-81.1,1.7], [-55.2,-82.7,1.57],
  [-53.1,-85.4,1.63], [-54.1,-87.8,1.51], [-55.1,-88.8,1.71], [-55.9,-90.2,1.62],
  [-58.5,-91.9,1.24], [-60.5,-91.1,1.76], [-62.3,-89.5,1.58], [-63.4,-87.4,1.62],
  [-58.1,-82.7,1.5], [-58.6,-84.2,1.66], [-60.7,-86.4,1.57], [-63,-86.4,1.84],
  [-65,-89.9,2.04], [-63.3,-92.2,1.71], [-64.1,-96.3,1.6], [-62.5,-94.8,1.82],
  [-66.7,-100.5,1.71], [-66.3,-102.2,1.92], [-69.4,-103.1,2.3], [-71.6,-98.2,2.14],
  [-74.2,-96.3,1.66], [-69.8,-93,1.49], [-69.7,-91.1,2.12], [-70.8,-91.9,1.57],
  [-68.7,-109.9,1.78], [-65.7,-108,1.86], [-65.7,-110.7,2.16], [-63.4,-109.1,1.86],
  [-61.4,-110.7,1.74], [-60.7,-104.1,1.99], [-57.4,-105.7,1.64], [-58.7,-102.6,1.4],
  [-58.4,-98.1,1.61], [-56.2,-97.2,2.13], [-54.8,-96.1,1.35], [-53.6,-95.8,1.03],
  [-49.7,-95.3,2.16], [-47.8,-97.6,1.8], [-45.8,-99.9,1.58], [-43.6,-99.7,1.97],
];

function roots(tree, lower, points) {
  const ray = new Ray();
  return points.map(([x, z, h, dx = 0, dz = 0]) => {
    ray.origin.set(x, 38.5, z);
    ray.direction.set(0,-1,0);
    const height = t => {
      const hit = t.raycastFirst(ray, DoubleSide, 0, 19);
      if (!hit) throw Error("No rooting surface at " + x + " " + z);
      return +hit.point.y.toFixed(2);
    };
    const y = height(tree), yl = height(lower);
    if (Math.abs(y - yl) > .45) console.warn("Check a lip", x, z, y, yl);
    ray.origin.set(x + dx * .36, y + h * .72, z + dz * .36);
    let light = 0;
    for (const sun of disk) {
      ray.direction.copy(sun);
      if (!tree.raycastFirst(ray, DoubleSide, .012, 183)) light++;
    }
    return [x, y, yl, z, h, +(light / disk.length).toFixed(2), dx, dz];
  });
}

const detail = cutBeds(SHELF, false), low = cutBeds(SHELF, true);
const tree = occluders([detail]), lower = occluders([low]);
const shelf = {
  gate: rev["gate.glb.gz"], mirror: rev["mirror.glb.gz"],
  trees: roots(tree, lower, trees), scrub: roots(tree, lower, scrub),
  detail: vertexLight(detail, tree), low: vertexLight(low, lower),
};
writeFileSync(new URL("../src/lib/sect/causeway-rock-light.json", import.meta.url), JSON.stringify({ shelf }) + "\n");
