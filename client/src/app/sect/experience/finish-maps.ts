import { DepthTexture, ImageLoader, LessEqualCompare, RepeatWrapping, Texture } from "three";
import { WorkerBitmapLoader } from "./bitmap-decode";

function scan() {
  return { tFinishScan: { value: null as Texture | null }, uFinishScan: { value: 0 } };
}
const maps = { stone: scan(), joinery: scan(), split: scan(), lichen: scan() };
const files = {
  stone: "jointed-stone.webp?v=86294923cf15", joinery: "joinery.webp?v=27e69c682369",
  split: "split-stone.webp?v=51a789e2e2f9", lichen: "lichen.webp?v=9772e942d1a6",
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
  state.tFinishScan.value = texture;
  const accept = (image: ImageBitmap | HTMLImageElement) => {
    if (state.tFinishScan.value !== texture) {
      if ("close" in image) image.close();
      return;
    }
    texture.image = image;
    texture.needsUpdate = true;
    state.uFinishScan.value = 1;
  };
  const url = "/sect/fx/" + files[kind];
  const fail = () => console.warn("[sect] using baked surface without " + kind + " scan");
  if (typeof createImageBitmap === "undefined") new ImageLoader().load(url, accept, undefined, fail);
  else new WorkerBitmapLoader().setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" }).load(url, accept, undefined, fail);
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
    const t = map.tFinishScan.value;
    t?.dispose();
    if (typeof ImageBitmap !== "undefined" && t?.image instanceof ImageBitmap) t.image.close();
    map.tFinishScan.value = null;
    map.uFinishScan.value = 0;
  }
}
