import {
  BufferAttribute, BufferGeometry, DoubleSide, ImageLoader, Mesh, MeshBasicMaterial,
  type Object3D, SRGBColorSpace, Texture,
} from "three";
import { seededRandom } from "@/lib/sect/travel";
import { WorkerBitmapLoader } from "./bitmap-decode";
import { backdropTile, packedAtlasEnabled } from "./island-atlas";
import { patchMaterial } from "./materials";

/** The backdrop provides a pair of side profiles during the small crown
 * texture's download, or for the whole flight on a failed image request. */
export function backdropTrees(scenes: readonly Object3D[]): Texture | null {
  let atlas: Texture | null = null;
  for (const scene of scenes) {
    scene.traverse(o => {
      if (atlas || !(o instanceof Mesh)) return;
      const mat = o.material;
      if (mat instanceof MeshBasicMaterial && mat.name === "trees.cards.backdrop") atlas = mat.map;
    });
    if (atlas) break;
  }
  return atlas;
}

export const CROWN_URL = "/sect/fx/causeway-crowns.webp?v=bbd190927a62";

/** Keep one shader with one sampler. When the image arrives it takes the
 * place of the shared backdrop texture. The new map belongs to this set. */
function summitProfiles(leaves: MeshBasicMaterial) {
  const prior = leaves.onBeforeCompile, key = leaves.customProgramCacheKey();
  const ready = { value: 0 };
  leaves.customProgramCacheKey = () => key + "|crowns";
  leaves.onBeforeCompile = (shader, renderer) => {
    prior.call(leaves, shader, renderer);
    shader.uniforms.uCrowns = ready;
    shader.vertexShader = "attribute vec2 crownUv;\nuniform float uCrowns;\n" + shader.vertexShader.replace(
      "#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = mix(vMapUv,crownUv,uCrowns);",
    );
  };
  if (typeof window === "undefined") return;
  const cancel = new AbortController();
  leaves.addEventListener("dispose", () => cancel.abort());
  const accept = (image: ImageBitmap | HTMLImageElement) => {
    if (cancel.signal.aborted) {
      if ("close" in image) image.close();
      return;
    }
    const map = new Texture(image);
    map.name = "sect.causeway.crowns";
    map.flipY = false;
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 2;
    map.needsUpdate = true;
    leaves.map = map;
    ready.value = 1;
  };
  if (typeof createImageBitmap === "undefined") new ImageLoader().load(CROWN_URL, accept);
  else {
    const loader = new WorkerBitmapLoader();
    loader.signal = cancel.signal;
    loader.setOptions({ premultiplyAlpha: "none" }).load(CROWN_URL, accept);
  }
}

// The two side views in scripts/causeway-crowns.mjs share a root. A shear
// in each view's depth direction carries both through the same bent leader.
const profiles = [
  [1.21, -.24, .11], [1.1, -.05, -.05], [1.41, .19, -.46],
  [1.38, .2, -.02], [1.15, .12, .10],
  [1.92, .085, .066], [1.7, -.047, -.02], [2.19, .37, .24],
];

export function* clingingPines(data: string, low: boolean, atlas: Texture) {
  const forest = atob(data);
  const count = forest.length / 9;
  const read = (i: number) => (forest.charCodeAt(i) << 16 | forest.charCodeAt(i + 1) << 24) >> 16;
  // Looking down from the floating stones exposes the tops of a small
  // number of bushes. Set inclined sprays around each of those roots.
  const clips = (i: number) => {
    const x = read(i) / 8, z = read(i + 4) / 8;
    return x > -124 && x < -98 && z > -596 && z < -547 ? 13 : 2;
  };
  let total = 0;
  for (let i = 0; i < count; i++) total += clips(i*9);
  const position = new Float32Array(total * 4 * 3);
  const color = new Uint8Array(total * 4 * 3);
  const coords = new Float32Array(total * 4 * 2);
  const crowns = new Uint16Array(total * 4 * 2);
  const index = new Uint16Array(total * 6);
  const packed = packedAtlasEnabled();
  const random = seededRandom(12631);
  let v = 0, f = 0;
  for (let i = 0; i < count; i++) {
    if ((i & 127) === 0) yield;
    const q = i * 9;
    const x = read(q) / 8, z = read(q + 4) / 8;
    const dy = low ? forest.charCodeAt(q + 6) - 128 : 0;
    const height = forest.charCodeAt(q + 7);
    const h = (height & 127) * .1, pine = height >= 128;
    const y = (read(q + 2) + dy) / 8 - h * (pine ? .093 : .21);
    const sun = forest.charCodeAt(q + 8) / 255;
    const turn = random() * Math.PI;
    const profile = pine ? Math.floor(random() * 5) : h > 4.1 ? 6 : h > 2.7 ? 5 : 7;
    const [width, bend, fall] = profiles[profile];
    const radius = h * width * (.41 + random() * .17);
    const gain = .82 + random() * .36;
    // The dilated edges of neighbouring 64 px cells are outside this crop.
    const kind = pine ? "pine" : h > 4 ? "tree" : "shrub";
    const sample = random();
    const views = clips(q);
    for (let k = 0; k < views; k++) {
      const near = views > 2;
      const a = turn + (near ? 2.39996 : Math.PI*.5)*k;
      const wind = near ? .5 + .5*Math.cos(turn+6.13*i+2.414*k) : 0;
      const spread = near ? radius*(.31+.3*wind) : radius;
      const dx = Math.cos(a) * spread, dz = Math.sin(a) * spread;
      const reach = near ? h*(.93-.026*k+.15*wind) : h;
      const across = h * (near ? .17 + .064*k : k ? -bend : fall);
      const shiftX = -Math.sin(a) * across, shiftZ = Math.cos(a) * across;
      const slot = near ? 10+(profile+k)%6 : profile*2+k;
      const cell = backdropTile(kind, sample, k%2, packed);
      const s = cell % 32, t = Math.floor(cell / 32);
      index[f++] = v;
      index[f++] = v + 1;
      index[f++] = v + 2;
      index[f++] = v;
      index[f++] = v + 2;
      index[f++] = v + 3;
      for (let j = 0; j < 4; j++) {
        const tip = j > 1, right = j === 1 || j === 2;
        const exposure = gain * (tip ? near ? .67+.31*wind : 1 : pine ? .48 : .27);
        position[3*v] = x + (right ? dx : -dx) + (tip ? shiftX : 0);
        position[3*v+1] = y + (tip ? reach : 0);
        position[3*v+2] = z + (right ? dz : -dz) + (tip ? shiftZ : 0);
        color[3*v] = exposure * (113 + 91 * sun);
        color[3*v+1] = exposure * (136 + 77 * sun);
        color[3*v+2] = exposure * (116 + 42 * sun);
        coords[2*v] = (64 * s + (right ? 63 : 1)) / 2048;
        coords[2*v+1] = (64 * t + (tip ? 1 : 63)) / 1344;
        crowns[2*v] = (slot % 4) * 16384 + (right ? 16128 : 256);
        crowns[2*v+1] = (slot >> 2) * 16384 + (tip ? 256 : 16128);
        v++;
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("color", new BufferAttribute(color, 3, true));
  g.setAttribute("uv", new BufferAttribute(coords, 2));
  g.setAttribute("crownUv", new BufferAttribute(crowns, 2, true));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeBoundingSphere();
  const leaves = new MeshBasicMaterial({
    name: "trees.cards.shrine", map: atlas, side: DoubleSide, vertexColors: true, alphaTest: .34,
  });
  patchMaterial(leaves, { lit: false, exposure: 1 });
  summitProfiles(leaves);
  const mesh = new Mesh(g, leaves);
  mesh.name = "sect.causeway.grove";
  // These sites post-date the imported shell bank. Keep their own geometry.
  mesh.userData.sectVeg = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
