import type { Texture } from "three";

/** Clones can share one decoded image, and disposal can follow an upload. */
const closedImages = new WeakSet<ImageBitmap>();

export function closeImage(img: ImageBitmap): void {
  if (closedImages.has(img)) return;
  closedImages.add(img);
  img.close();
}

/**
 * True once the texture's decoded image is closed (after its upload, or with its set). Its GPU copy
 * is then the only one: anything that would make three upload it again (needsUpdate, a new
 * anisotropy or filter, which three keeps as a separate GPU texture, or a draw after dispose())
 * would upload an empty image and draw black.
 */
export function imageClosed(tex: Texture): boolean {
  const img = tex.image as ImageBitmap | null | undefined;
  return img != null && closedImages.has(img);
}

/**
 * Only for immutable maps owned by one renderer. Close the decoded bitmap once three has
 * uploaded it and keep the size for shaders that need it. A new canvas loads a fresh image.
 */
export function releaseAfterUpload(tex: Texture): void {
  const img = tex.image;
  if (typeof ImageBitmap === "undefined" || !(img instanceof ImageBitmap)) return;
  tex.userData.size = [img.width, img.height];
  if (tex.userData.releaseHooked) return;
  tex.userData.releaseHooked = true;
  tex.onUpdate = () => {
    closeImage(img);
    tex.onUpdate = null;
  };
}
