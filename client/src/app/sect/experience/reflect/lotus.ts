import type { Mesh, Object3D } from "three";
import { lotusPads } from "@/lib/sect/pond-lotus";
import { seededRandom } from "@/lib/sect/travel";
import type { GardenMesh, Tint } from "./garden-mesh";

// Shore stones and pads must be picked as part of their pond. Keep the
// rest of the garden off the hotspot and out of its picking BVH.
const banks = new WeakMap<Object3D, Mesh[]>();

export function registerShore(root: Object3D, meshes?: Mesh[]) {
  if (meshes) banks.set(root, meshes);
}

export function attachShore(root: Object3D, mesh: Mesh) {
  mesh.name = "sect.garden.shore";
  root.add(mesh);
  banks.get(root)?.push(mesh);
  banks.delete(root);
}

const colors: Tint[] = [
  [0.086, 0.20, 0.067], [0.106, 0.173, 0.042], [0.134, 0.246, 0.086],
  [0.164, 0.22, 0.069], [0.073, 0.142, 0.038],
];

export function* lotus(mesh: GardenMesh, low: boolean) {
  const random = seededRandom(5226);
  const sides = low ? 9 : 19;
  for (const [k, pad] of lotusPads().entries()) {
    const { x, z, radius, angle } = pad;
    const y = 69.82 + 0.031 + random() * 0.031;
    const hue = colors[Math.floor(random() * colors.length)];
    const l = 0.65 + 0.64 * random();
    const cup = mesh.vertex(x, y, z, hue, l * 0.7, 0, 1, 0, 0, 1);
    for (let i = 0; i <= sides; ++i) {
      const a = angle + (Math.PI * 2 - 0.27) * i / sides;
      const r = radius * (0.94 + random() * 0.11);
      const dx = Math.cos(a), dz = Math.sin(a);
      const h = y + r * (0.097 + 0.063 * Math.cos(a * 2.0) + 0.047 * random());
      mesh.vertex(x + r * dx, h, z + 0.91 * r * dz, hue,
        l * (i % 2 ? 0.96 : 1.17), -0.15 * dx, 1, -0.16 * dz, 0, 1);
      if (i > 0) mesh.index.push(cup, cup + i + 1, cup + i);
    }
    if (k % 16 === 0) yield;
  }
}
