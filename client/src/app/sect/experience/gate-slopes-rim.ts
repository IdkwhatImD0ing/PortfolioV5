import type { Bed } from "@/lib/sect/causeway-beds";

/** Outside the Mirror balustrade, thin pieces of the old lawn project
 * over the painted wall. Continue the rock across the weak joints from
 * the south-west corner round to the trees. Leave open soil at the rail. */
export const RIM: readonly Bed[] = [
  [-98.6,69.46,-130.72,3.13,1.49,2.76,-4.22,.19,1,1,.27],
  [-106.7,69.99,-131.54,4.24,1.49,2.65,-4.7,.13,1,1,.2],
  [-114.27,70.7,-132.93,4.54,1.38,4.33,-26.08,.19,1,1,.16],
  // Two ribs per slab step down at the weak joint above the grass.
  [-119.79,70.15,-135.48,3.74,1.82,4.08,-32.26,-.04,2,1,.21],
  [-124.84,69.93,-137.81,4.14,1.68,3.43,-24.67,-.16,2,1,.22],
  [-133.91,69.87,-145.2,4.69,1.23,2.28,-37.37,-.03,1,1,.16],
  [-142.73,70.4,-155.9,9.88,2.24,3.18,-58.02,-.23,2,1,.27],
];

export function mirrorRim(rev?: Readonly<Record<string,string>>) {
  return rev?.["mirror.glb.gz"]==="0824c1bcdb5dea2e" && rev["low/mirror.glb.gz"]==="ec48abc02476a314" &&
    !(typeof window!=="undefined" && /[?&]mirrorRim=0\b/.test(window.location?.search ?? ""));
}
