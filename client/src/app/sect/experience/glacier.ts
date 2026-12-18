import { BufferAttribute, Mesh, type Object3D } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { island } from "./island-data";
import { islandStrata, SITE_BYTES } from "./island-strata";

export function glacierEnabled(rev?: Readonly<Record<string, string>>) {
  return rev?.["library.glb.gz"] === island.library &&
    rev["low/library.glb.gz"] === "cfac6934441f2af7" &&
    rev["backdrop.glb.gz"] === island.backdrop &&
    !(typeof window !== "undefined" && /[?&](?:glacier|icefire)=0\b/.test(window.location.search));
}

// Only the old spikes. Leave the carved cap, volcanic spurs, lava and
// basal rock intact. Other cuts in the library precede the island.
export function retireLibraryIce(root: Object3D) {
  const m = root.getObjectByName("librarybakedA0c0") ?? root.getObjectByName("library.baked.A0.c0");
  if (!(m instanceof Mesh) || m.geometry.attributes.position?.count !== 25775) return false;
  const g = m.geometry, index = g.index;
  if (!index || index.count < 55686 || index.count > 74394) return false;
  const from = index.count - 19098, to = index.count - 8136;
  let hash = 2166136261;
  for (let j = from; j < to; j++) hash = Math.imul(hash ^ index.array[j], 16777619);
  if (hash !== 640608920) return false;
  const src = index.array;
  const next = src.slice(0, src.length - (to - from));
  next.set(src.subarray(to), from);
  g.setIndex(new BufferAttribute(next, 1));
  return true;
}

// Reuse the original basalt family and the exact contact lighting for
// each of its corners. The ice is a continuous shell on both tiers.
export function* glacierStrata(sites: string, light: string, low: boolean) {
  let basalt = "", rays = "";
  for (let i = 0; i < sites.length / SITE_BYTES; i++) {
    const a = i * SITE_BYTES, kind = sites.charCodeAt(a + 3) >>> 5;
    if (kind === 1 || kind === 2) continue;
    basalt += sites.slice(a, a + SITE_BYTES);
    rays += light.slice(i * 36, i * 36 + 36);
  }
  const rock = yield* islandStrata(basalt, low, rays);
  const { vertices, points, high, low: mobile } = island.glacier;
  const { count, faces } = low ? mobile : high;
  const offset = rock.position.length / 3;
  const position = new Float32Array((offset + vertices) * 3);
  const color = new Uint8Array((offset + vertices) * 4);
  const index = new Uint16Array(rock.index.length + count);
  position.set(rock.position);
  color.set(rock.color);
  index.set(rock.index);
  // Each base64 block starts on a three-byte boundary. Keep the text
  // conversion in the same sliced preparation as the position decode.
  function* unpack(text: string) {
    const out = new Uint8Array(Math.floor(text.length * .75));
    let k = 0;
    for (let i = 0; i < text.length; i += 8192) {
      yield;
      const block = atob(text.slice(i, i + 8192));
      for (let j = 0; j < block.length; j++) out[k++] = block.charCodeAt(j);
    }
    return out.subarray(0, k);
  }
  const buffer = new Uint8Array(vertices * 8);
  MeshoptDecoder.decodeVertexBuffer(buffer, vertices, 8, yield* unpack(points));
  const grid = new DataView(buffer.buffer);
  for (let i = 0; i < vertices; i++) {
    if (!(i % 512)) yield;
    const j = offset + i;
    const x = grid.getUint16(i * 8, true), y = grid.getUint16(i * 8 + 2, true);
    const z = grid.getUint16(i * 8 + 4, true), f = grid.getUint16(i * 8 + 6, true);
    position[3*j] = 280 + (x & 8191) / 64;
    position[3*j+1] = 204 + (y & 8191) / 64;
    position[3*j+2] = -1048 + (z & 8191) / 64;
    color[4*j] = Math.round(255 * ((f >> 3) & 63) / 63);
    color[4*j+1] = Math.round(255 * ((z >> 13) | ((f & 7) << 3)) / 63);
    color[4*j+2] = Math.round(255 * (f >> 9) / 127);
    // 128..191 is the ice range. 0 and 255 mark the core and lava.
    color[4*j+3] = 128 + (x >> 13) + ((y >> 13) << 3);
  }
  const ice = index.subarray(rock.index.length);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer, ice.byteOffset), count, 2, yield* unpack(faces));
  for (let i = 0; i < count; i++) ice[i] += offset;
  return { position, color, index };
}
