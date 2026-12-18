import { DepthTexture, LessEqualCompare, RepeatWrapping, Texture } from "three";
import { loadFinishTexture } from "./finish-image";

function scan() {
  return { tFinishScan: { value: null as Texture | null }, uFinishScan: { value: 0 } };
}
const maps = {
  vessel: scan(), vesselProbe: scan(), fireMask: scan(),
  jianProbe: scan(), temper: scan(),
  brocade: scan(),
  gateCourt: scan(),
  courtProbe: scan(),
  courtLight: scan(),
  plaqueProbe: scan(),
  mission: scan(),
  scriptureLow: scan(),
  scriptureInk: scan(),
  slipProbe: scan(),
  stone: scan(), joinery: scan(), split: scan(), lichen: scan(),
  guardian: scan(), causeway: scan(), flight: scan(), drum: scan(), plinth: scan(), ridge: scan(), scripture: scan(), summit: scan(), moonlight: scan(),
};
const files = {
  vessel: "forge-cast.webp?v=41f199e9a7d3",
  vesselProbe: "forge-radiance.webp?v=9652a36a324d",
  jianProbe: "arena-radiance.webp?v=6517c6c18b2b",
  temper: "temper.webp?v=dc68c25c865c",
  brocade: "brocade.webp?v=28109716d3b1",
  courtProbe: "court-radiance.webp?v=25e4da8bb083",
  courtLight: "duel-light.webp?v=e3d0e7963a14",
  plaqueProbe: "plaque-radiance.webp?v=077225e0ad4a",
  mission: "mission-jade.webp?v=750ff6081a78",
  slipProbe: "slip-radiance.webp?v=81b86233856a",
  fireMask: "fire-mask.webp?v=eccba2e7849f",
  causeway: "causeway-relief.webp?v=9b558b82fcdc",
  flight: "causeway-flight.webp?v=34afb44fe53a",
  stone: "jointed-stone.webp?v=86294923cf15", joinery: "joinery.webp?v=27e69c682369",
  split: "split-stone.webp?v=51a789e2e2f9", lichen: "lichen.webp?v=9772e942d1a6",
  gateCourt: "gate-runoff.webp?v=718bd692feaa",
  guardian: "gate-carving.webp?v=f22a3d9408e4",
  drum: "gate-drum.webp?v=e0f9e6dc983e",
  plinth: "gate-coping.webp?v=945e8015e04c",
  ridge: "ridge-light.webp?v=97e787ad95b7",
  scripture: "scripture.webp?v=e4a4a218911d",
  scriptureLow: "scripture-low.webp?v=f6ad0a168db7",
  scriptureInk: "scripture-ink.webp?v=79f9d3391f68",
  summit: "summit-ink.webp?v=83bada62644a",
  moonlight: "summit-pools.webp?v=101c58ccff79",
};

/** One linear data texture per material, shared across all sets, including both reflection passes. */
export function finishScan(kind: keyof typeof maps) {
  const state = maps[kind];
  if (state.tFinishScan.value || typeof window === "undefined") return state;
  const texture = new Texture();
  texture.name = "sect.finish." + kind;
  texture.flipY = false;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  const url = "/sect/fx/" + files[kind];
  const fail = () => console.warn("[sect] using baked surface without " + kind + " scan");
  loadFinishTexture(url, texture, state.tFinishScan, state.uFinishScan, fail);
  return state;
}

// A shadow sampler must always see a comparison texture, including while
// the first live map is still compiling and on tiers without live shadows.
let dummyDepth: DepthTexture | null = null;
export function emptySunMap() {
  if (!dummyDepth) {
    dummyDepth = new DepthTexture(1, 1);
    dummyDepth.compareFunction = LessEqualCompare;
    dummyDepth.needsUpdate = true;
  }
  return dummyDepth;
}

export function disposeFinishMaps() {
  dummyDepth?.dispose();
  dummyDepth = null;
  for (const map of Object.values(maps)) {
    map.tFinishScan.value?.dispose();
    map.tFinishScan.value = null;
    map.uFinishScan.value = 0;
  }
}
