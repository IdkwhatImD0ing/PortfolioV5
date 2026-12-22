import { BufferAttribute, BufferGeometry, Mesh, type Material, type Object3D } from "three";
import { fallDistance, fallSeconds } from "@/lib/sect/waterfall";
import { glacierEnabled } from "./glacier";

// The original pair lives in formation_water, many seconds after the
// island comes into view. Keep the outflow with the permanently drawn
// glacier. Every tier uses the same sheet shader, clock and fog pass.
const HEIGHT = 386.32;
const layers = [
  // offset along the cleft, lip width, initial speed, side slip,
  // widening in the wind, seed, fraction carried as fine spray
  [-1.07, 7.49, 3.43, -.15, .22, 1.247, 0],
  [ 2.91, 3.97, 2.34,  .34, .34, 1.722, .41],
  [-3.68, 2.53, 3.71, -.52, .43, 1.551, .63],
  [  .25, 11.4, 2.83,  .23, .91, 1.386, 1],
] as const;

function meltwater(material: Material, low: boolean) {
  const rows = low ? 36 : 72, lanes = low ? 3 : 6;
  const vertices = layers.length * (rows + 1) * (lanes + 1);
  const position = new Float32Array(3 * vertices);
  const uv = new Float32Array(2 * vertices);
  const color = new Float32Array(3 * vertices);
  const fall = new Float32Array(4 * vertices);
  const index = new Uint16Array(layers.length * rows * lanes * 6);
  const duration = fallSeconds(HEIGHT);
  let v = 0, k = 0;
  for (const [offset, width, launch, drift, fan, seed, spray] of layers) {
    for (let j = 0; j <= rows; j++) {
      const age = duration * j / rows;
      const d = j === 0 ? 0 : j === rows ? HEIGHT : fallDistance(age);
      // Air drag quickly takes up the horizontal momentum of the crest.
      const run = 3.6 * (1 - Math.exp(-age / 3.6));
      const span = width * (.81 + .19 * Math.exp(-age)) + fan * age * 2.1;
      for (let i = 0; i <= lanes; i++, v++) {
        const u = i / lanes;
        const side = (u - .5) * span;
        const corrugation = Math.sin(offset * 1.57 + u * 8.82) * (.21 + .09 * run);
        // The first row sits inside the underside of the surveyed ice
        // cap. Each lobe curls out at its own depth and launch speed.
        position[3*v] = 355.76 + run * launch + corrugation + .087 * side;
        position[3*v+1] = 282.91 - d;
        position[3*v+2] = -989.9 + offset + side + drift * run * .52;
        uv[2*v] = u;
        uv[2*v+1] = d / HEIGHT;
        // Exported sheets store their seed in a normalized color. Values
        // over one identify the four procedural layers, including at
        // their windblown edge outside the bounds of the original mesh.
        color[3*v] = seed;
        color[3*v+1] = .5;
        color[3*v+2] = spray;
        fall[4*v] = (u - .5) * width;
        fall[4*v+1] = d;
        fall[4*v+2] = HEIGHT;
        fall[4*v+3] = width;
        if (i && j) {
          const a = v - lanes - 2, b = a + 1;
          index[k++] = a; index[k++] = v - 1; index[k++] = b;
          index[k++] = b; index[k++] = v - 1; index[k++] = v;
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setAttribute("color", new BufferAttribute(color, 3));
  g.setAttribute("aFall", new BufferAttribute(fall, 4));
  g.setAttribute("aPour", new BufferAttribute(new Float32Array(vertices), 1));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeBoundingSphere();
  if (g.boundingSphere) g.boundingSphere.radius += 6;
  const mesh = new Mesh(g, material);
  mesh.name = "sect.island.melt";
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function installMeltwater(
  id: string, roots: readonly Object3D[], main: Object3D | null, material: Material,
  low: boolean, rev?: Readonly<Record<string, string>>,
) {
  if ((id !== "global" && id !== "formation") || !glacierEnabled(rev) ||
      rev?.["formation_water.glb.gz"] !== "a71839cfa5631965" ||
      (typeof window !== "undefined" && /[?&]melt=0\b/.test(window.location.search))) return;
  if (id === "global") {
    if (!main || main.getObjectByName("sect.island.melt")) return;
    const mesh = meltwater(material, low);
    main.add(mesh);
    return mesh;
  }
  // A failed decorative file leaves two corner quads in its place.
  // Suppress only this revision's ice sheets, including the fallback.
  for (const root of roots) root.traverse(o => {
    if (!(o instanceof Mesh) || o.material !== material) return;
    const name = o.name.replaceAll(".", "");
    if (name === "waterformationsheetnear" || name === "sceneryislandfall003sheet" ||
        name === "sceneryislandfall003sheet001") o.visible = false;
  });
}
