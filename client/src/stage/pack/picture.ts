/** Unpacks a picture as it is: no colour change, no alpha worked into the colours. In a worker, or on the page itself. */
export function unpackPicture(blob: Blob, size: number): Promise<ImageBitmap> {
  return createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none", resizeWidth: size, resizeHeight: size, resizeQuality: "high" });
}
