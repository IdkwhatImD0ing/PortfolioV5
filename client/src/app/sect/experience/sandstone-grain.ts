import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat, UnsignedByteType } from "three";
import { jointedStone } from "./sandstone-grain-light";

let texture: DataTexture | undefined;

/** One immutable field shared by Low cliffs, like the ground and cloud
 * textures. Decoding only on first use avoids a texture request on entry. */
export function stoneGrain() {
  if (texture) return texture;
  const packed = atob(jointedStone);
  const data = new Uint8Array(2*packed.length);
  for (let i=0; i<packed.length; i++) {
    const v = packed.charCodeAt(i);
    data[2*i] = (v >> 4)*17;
    data[2*i+1] = (v & 15)*17;
  }
  const map = new DataTexture(data,64,64,RGFormat,UnsignedByteType);
  map.name = "sect.sandstone.low";
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  texture = map;
  return map;
}
