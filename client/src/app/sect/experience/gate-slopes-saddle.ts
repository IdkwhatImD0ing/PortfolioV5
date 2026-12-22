import type { Bed } from "@/lib/sect/causeway-beds";

/** A 28 m vertical wall beneath the pines crosses the Gate and Mirror
 * pack boundary. Continue the lip around the full western point, then
 * set the centre beds back inside the small cove. Broad tapered shelves
 * take the same reduced cut on both tiers. */
export const SADDLE: readonly Bed[] = [
  [-235.1,30.35,-170,9.1,4.7,24,-81,2.7,2,3,.3],
  [-230.1,31.4,-160.4,9.45,5.1,29,-21,1.9,2,4,.25],
  [-222.6,29.7,-164.5,9.1,4.4,26,38,2.7,2,3,.29],
  [-213.9,30.3,-169.4,10.3,4.1,27,4,1.4,2,3,.18],
  [-201.7,31.4,-169.5,9.4,3.78,26,-9,2.4,2,3,.21],
  [-191.5,29.2,-163.4,9.8,4.51,25,-43,1.9,2,3,.35],
  [-226.3,19.6,-156.3,9.16,3.5,18,25,1.8,1,3,.21],
  [-211.8,18.3,-165.6,9.3,3.7,18,13,2.65,2,2,.23],
  // The lower forest ends in a thin lip near zero. Carry it down through
  // the stratus to the solid cloud floor at -60 m, even on Low.
  [-286,-1.5,-152,11.36,5.71,67,4,-6,1,2,.47],
  [-271,.99,-155,11.25,6.1,70,32,-6,2,2,.52],
  [-256,2.74,-164,10.52,5.23,66,14,-3,1,2,.68],
];

export function saddleBackdrop(rev?: Readonly<Record<string,string>>) {
  return rev?.["backdrop.glb.gz"]==="b9cf5644c6db8fb6" &&
    rev["gate.glb.gz"]==="5be51197ad5c3cb1" && rev["low/gate.glb.gz"]==="40349eae47e215e8" &&
    rev["mirror.glb.gz"]==="0824c1bcdb5dea2e" && rev["low/mirror.glb.gz"]==="ec48abc02476a314" &&
    !(typeof window!=="undefined" && /[?&]gateSaddle=0\b/.test(window.location?.search ?? ""));
}
