import { ImageLoader, RepeatWrapping, Texture } from "three";
import { WorkerBitmapLoader } from "./bitmap-decode";

function scan() {
  return { tFinishScan: { value: null as Texture | null }, uFinishScan: { value: 0 } };
}
const maps = { stone: scan(), joinery: scan() };
const files = { stone: "jointed-stone.webp?v=86294923cf15", joinery: "joinery.webp?v=27e69c682369" };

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

export function disposeFinishMaps() {
  for (const map of Object.values(maps)) {
    const t = map.tFinishScan.value;
    t?.dispose();
    if (typeof ImageBitmap !== "undefined" && t?.image instanceof ImageBitmap) t.image.close();
    map.tFinishScan.value = null;
    map.uFinishScan.value = 0;
  }
}
