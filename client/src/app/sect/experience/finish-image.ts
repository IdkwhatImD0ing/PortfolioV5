import { ImageLoader, type Texture } from "three";
import { WorkerBitmapLoader } from "./bitmap-decode";
import type { GpuQueue } from "./gpu-queue";
import { closeImage, imageClosed, releaseAfterUpload } from "./texture-image";

// Compilation discovers the optional maps, but their decoded images can
// arrive long before the first draw. In the initial flight the four Arena
// uniforms all became visible on the same frame. Feed these through the
// ordinary paced queue at rest, after entry and ahead of distant packs.
const pending = new Map<Texture, () => boolean>();

export function primeFinishes(queue: Pick<GpuQueue, "view" | "primeTexture">): void {
  if (pending.size === 0 || queue.view() !== "resting") return;
  for (const [tex, current] of pending) {
    pending.delete(tex);
    if (!current() || imageClosed(tex)) continue;
    // A flight may start after scheduling this job. Leave the usual
    // first-draw path intact if the visitor is already moving.
    void queue.primeTexture(tex, {
      priority: 1.5,
      alive: () => current() && !imageClosed(tex) && queue.view() === "resting",
    });
    break;
  }
}

/** Only for the small, optional linear WebP maps. A failed request or
 * abandoned bitmap job during startup used to disable the material for
 * the entire visit. Give it one ordinary image load. Never re-request
 * maps for a disposed renderer, or for a retired quality tier.
 */
export function loadFinishImage(
  url: string,
  current: () => boolean,
  accept: (image: ImageBitmap | HTMLImageElement) => void,
  fail: () => void,
  signal?: AbortSignal,
) {
  const plain = () => {
    if (current()) new ImageLoader().load(url, accept, undefined, () => {
      if (current()) fail();
    });
  };
  if (typeof createImageBitmap === "undefined") plain();
  else {
    const loader = new WorkerBitmapLoader();
    loader.signal = signal ?? null;
    loader.setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" }).load(url, accept, undefined, plain);
  }
}

/** Gate lighting and finish scans are immutable shader uniforms shared by all passes of one
 * canvas. Chunk eviction leaves their GPU copies intact. Replacing the canvas retires the maps. */
export function loadFinishTexture(
  url: string,
  texture: Texture,
  slot: { value: Texture | null },
  ready: { value: number },
  fail: () => void,
) {
  slot.value = texture;
  const abort = new AbortController();
  const current = () => !abort.signal.aborted && slot.value === texture;
  const dispose = () => {
    texture.removeEventListener("dispose", dispose);
    pending.delete(texture);
    abort.abort();
    texture.onUpdate = null;
    // The canvas may go away between decoding and the first draw.
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) closeImage(texture.image);
  };
  texture.addEventListener("dispose", dispose);
  loadFinishImage(url, current, image => {
    if (!current()) {
      if ("close" in image) closeImage(image);
      return;
    }
    texture.image = image;
    releaseAfterUpload(texture);
    texture.needsUpdate = true;
    ready.value = 1;
    if (texture.name.startsWith("sect.finish.") &&
        !/[?&]primeFinish=0\b/.test(typeof window === "undefined" ? "" : window.location?.search ?? "")) pending.set(texture, current);
  }, fail, abort.signal);
}
