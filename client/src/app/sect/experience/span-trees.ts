import type { Mesh, Object3D } from "three";
import { pairedTrees, trimTrees, type TreePair } from "./packed-trees";
import type { TreeSite } from "./library-trees";
import type { SliceOptions } from "./prepare";
import { assembleGarden } from "./reflect/arrival";

// The lip beneath the suspension bridge is shared by two streamed
// forests. The first corner of each cut identifies the packed card.
// Its planting position (last three numbers) identifies the independent
// canopy instance, whose centre may be several metres from the corner.
export const ARENA_CARDS = [
  [12708,-127.876,152.513,-444.853,-130.696,152.829,-445.663],
  [12720,-132.768,153.123,-454.947,-130.893,153.78,-452.588],
  [12732,-133.833,153.433,-450.511,-131.359,153.979,-451.406],
  [12744,-126.842,154.147,-452.548,-129.065,154.427,-450.828],
  [12756,-128.817,154.106,-453.272,-128.931,154.394,-450.362],
  [12768,-126.966,153.309,-454.43,-128.348,153.584,-456.416],
  [12780,-118.992,153.226,-450.18,-119.484,153.536,-447.808],
  [13596,-131.827,153.195,-453.003,-131.892,153.646,-450.218],
  [13608,-131.062,153.713,-446.208,-129.521,154.183,-447.822],
  [13668,-156.876,156.143,-475.611,-156.693,156.565,-473.859],
  [13680,-151.58,156.443,-467.73,-152.687,156.819,-470.723],
  [13692,-152.801,156.919,-469.768,-153.006,157.146,-467.62],
  [13704,-149.76,156.639,-466.841,-152.863,157.144,-467.845],
  [13968,-156.648,155.398,-476.149,-156.692,156.41,-474.058],
  [13980,-150.484,148.448,-469.861,-148.326,148.468,-469.881],
  [13992,-146.078,147.652,-471.402,-149.977,148.562,-471.569],
  [14004,-153.152,147.156,-479.572,-152.583,148.645,-476.236],
  [14016,-153.897,147.393,-477.131,-153.638,148.752,-474.329],
  [14028,-158.944,148.697,-465.693,-160.013,148.923,-467.817],
  [14040,-161.012,148.221,-464.959,-160.347,148.927,-466.989],
  [14052,-160.247,148.614,-466.282,-160.007,148.872,-464.024],
  [14064,-160.237,148.397,-466.934,-159.632,148.868,-463.774],
  [14076,-152.408,154.271,-458.629,-151.045,154.685,-455.87],
  [14088,-155.045,154.281,-465.662,-154.794,154.966,-461.989],
];
export const MISSION_CARDS = [
  [31980,-149.333,155.731,-473.865,-151.664,156.237,-472.067],
];

// Sun visibility at the crown was measured against the stone and the
// intervening pillars. On the high exposed ledge the warm light gets
// through the needles. The trees in the cleft only see the blue sky.
// Use the actual contact height on each tier and keep the tips level.
export function arenaBank(low: boolean): TreeSite[] {
  return [
    [-119.964,153.49,-456.448,5.07, .39,-1.17,.76],
    [-128.119,153.99,-454.919,4.81,-.84,-1.45,.91],
    [-124.937,154.08,-445.016,4.47,-.57,1.27,0],
    [-120.118,low ? 154.77 : 153.64,-449.225,low ? 4.29 : 5.42,.39,-.94,0],
    [-116.573,152.83,-452,4.67,1.67,.43,0],
    [-116.41,152.68,-453.539,7.34,1.12,-1.9,.19],
    [-121.392,low ? 154.69 : 153.94,-445.419,low ? 7.34 : 8.09,-2.02,1.57,0],
    [-119.731,low ? 154.22 : 154.12,-444.782,4.09,.25,1.18,0],
    [-118.881,low ? 155.52 : 155.08,-446.471,3.71,.92,-.48,0],
  ];
}

// Some pairs of crossed panels have coincident roots. Keep a single
// fork at those sites. The two upper arms grow apart over open water.
export function arenaLip(low: boolean): TreeSite[] {
  return [
    [-130.696,152.83,-445.663,5.61,-1.32,1.14,0],
    [-130.893,low ? 156.37 : 153.78,-452.588,low ? 3.15 : 5.74,-.71,-1.38,.56],
    [-131.359,low ? 156.41 : 155.65,-451.406,low ? 2.45 : 3.21,.52,.88,.33],
    [-129.065,154.43,-450.828,5.26,1.03,-.78,.16],
    [-128.348,low ? 156.81 : 154.61,-456.416,low ? 2.11 : 4.31,.34,-1.09,1],
    [-119.484,low ? 155.62 : 155.39,-447.808,3.09,-.85,-.37,0],
    [-129.521,154.18,-447.822,4.37,-.21,.94,0],
    [-156.692,156.41,-474.058,5.12,-.81,-1.34,.95],
    [-152.687,156.82,-470.723,5.77,.92,-1.25,.94],
    [-152.863,157.14,-467.845,5.34,-.78,1.93,.91],
    [-148.326,148.47,-469.881,4.26,1.15,.23,0],
    [-149.977,low ? 152.88 : 152.42,-471.569,low ? 4.27 : 4.73,1.21,-.44,.34],
    [-152.583,low ? 152.73 : 152.77,-476.236,4.63,.55,-1.32,.42],
    [-160.013,148.92,-467.817,7.12,-1.91,-1.12,.59],
    [-159.632,148.87,-463.774,7.5,-1.03,1.36,.83],
    [-151.045,154.68,-455.87,5.83,1.23,1.61,1],
    [-154.794,154.97,-461.989,6.44,-1.62,.58,.67],
  ];
}

export const MISSION_LIP: readonly TreeSite[] = [
  [-151.664,156.24,-472.067,4.97,1.09,-1.67,.78],
];

// After the railing transplant, these paired shrubs are completely
// inside the new closed crags. On each tier, the world box of every
// trunk and leaf (plus 12 cm) fits in the union of the solid stones.
// Both the matrix and a point on the trunk must still match the pack.
const buriedArena: TreePair[] = [
  ["green.v0.low.shade",399,720,[
    [24,-116.191,123.49,-452.851],
    [25,-113.917,123.218,-453.589],
    [26,-114.746,123.376,-453.555],
    [29,-123.909,143.433,-442.363],
  ]],
  ["green.v0.low.sun0",399,720,[[0,-131.986,123.757,-458.027]]],
  ["green.v1.low.shade",514,960,[[24,-113.761,121.503,-454.546]]],
  ["green.v2.low.shade",527,960,[[18,-115.107,121.951,-454.571],[19,-119.296,121.237,-461.604]]],
  ["green.v3.low.shade",407,720,[[13,-114.188,123.139,-453.837]]],
  ["scrub.v0.low.shade",516,960,[[22,-129.356,123.468,-461.108],[24,-130.873,123.522,-460.945]]],
  ["scrub.v0.low.sun3",516,960,[[2,-133.032,123.457,-459.173]]],
  ["scrub.v1.low.shade",535,960,[
    [21,-133.178,130.809,-450.207],
    [22,-115.754,123.134,-454.198],
    [23,-128.38,123.401,-460.802],
    [24,-131.076,123.497,-459.952],
    [27,-152.271,148.598,-475.088],
  ]],
  ["scrub.v1.low.sun1",535,960,[[3,-133.464,123.476,-458.664]]],
];
const buriedMission: TreePair[] = [
  ["green.v0.low.shade",399,720,[[3,-151.72,146.511,-471.958],[5,-151.28,148.495,-471.709]]],
];

const planted = new WeakSet<Object3D>();
const cleared = new WeakSet<Object3D>();
export function hasArenaTrees(root: Object3D) { return planted.has(root); }

function* replaceTrees(root: Object3D, id: "arena" | "mission") {
  if (planted.has(root) || cleared.has(root)) return;
  const near = root.getObjectByName("treesnear"+id);
  if (!near || near.children.length!==3) return;
  const [wood,leaf] = near.children as Mesh[];
  if (!wood.isMesh || !leaf.isMesh || Array.isArray(wood.material) || Array.isArray(leaf.material) ||
      wood.material.name!=="trees.mesh."+id || leaf.material.name!=="trees.needle.leaf."+id) return;
  root.updateMatrixWorld(true);
  const buried = pairedTrees(root,id,id==="arena" ? buriedArena : buriedMission,"shrub",300);
  if (id==="mission") {
    if (buried) {
      buried();
      cleared.add(root);
    }
    return;
  }
  const pairs = pairedTrees(root,"arena",[
    ["v0.shade",2112,4044,[[2,-116.628,152.669,-452.17],[3,-119.109,152.962,-446.44]]],
  ]);
  if (!pairs) return;
  const stems = yield* trimTrees(wood,57839,103452,[
    [553,1790,945,3435,-120.151,153.37,-456.381],
    [4133,3892,7815,7350,-116.644,152.438,-453.589],
    [9971,6674,18840,12780,-120.217,153.418,-449.037],
  ]);
  if (!stems) return;
  yield;
  const tips = yield* trimTrees(leaf,30360,60720,[
    [0,1140,0,2280,-119.81,155.68,-458.194],
    [2280,2280,4560,4560,-116.185,155.992,-451.403],
    [5700,4560,11400,9120,-118.892,157.312,-450.343],
  ]);
  if (!tips) return;
  stems();
  tips();
  pairs();
  buried?.();
  planted.add(root);
}

/** Before the spatial merge, while each shell still has its matching
 * wood prototype. The lower trees by the arena landing stay in place. */
export function pruneSpanTrees(root: Object3D, slice: SliceOptions, id: "arena" | "mission" = "arena") {
  return assembleGarden(replaceTrees(root,id),slice);
}
