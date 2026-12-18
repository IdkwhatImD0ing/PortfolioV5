import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import measurements from "@/lib/sect/causeway-rims.json";
import { upperWalls } from "./causeway-fells";
import { distantArena } from "./causeway-duel";
import { type DetailUniforms, prepareBakedMaterial } from "./materials";

export type CausewayBackdrop = {
  proxies: ReadonlyMap<string, Mesh[]>;
  rev?: Readonly<Record<string, string>>;
};

const { colours, rims } = measurements;

/** Decimated copies of the loaded cliffs from scripts/causeway-rims.mjs.
 * The original backdrop holds only the smooth foundation underneath each
 * terrace. Preserve the front, crest and shaded ledges in the same proxy
 * group so the detailed escarpment replaces these in one visibility change. */
export function* distantCliffs(
  root: Object3D, backdrop: CausewayBackdrop, detail?: DetailUniforms | null,
) {
  if (!backdrop.rev) return;
  const palette = atob(colours);
  const pending: { id: string; group: Mesh[]; geometry: BufferGeometry }[] = [];
  for (const [id, rim] of Object.entries(rims)) {
    const group = backdrop.proxies.get(id);
    if (!group || backdrop.rev[id + ".glb.gz"] !== rim.revision) continue;
    yield;
    const { anchor, bands, columns, offset, stride } = rim;
    const [x,y,z] = anchor;
    const raw = atob(rim.vertices);
    const rows = bands.length, count = columns * rows;
    const position = new Float32Array(count * 3);
    const color = new Uint8Array(count * 4);
    const index = new Uint16Array(columns * (rows - 1) * 6);
    let k = 0;
    for (let i = 0; i < columns; i++) {
      const a = i * Math.PI * 2 / columns;
      const c = Math.cos(a), s = Math.sin(a);
      for (let j = 0; j < rows; j++) {
        const p = i * rows + j, b = 4 * p;
        const v = (bands[j] + raw.charCodeAt(b + 2) - 128) * .125;
        const r = offset + raw.charCodeAt(b) * .125 + v * stride;
        const h = (raw.charCodeAt(b + 1) - 128) / 24;
        position[p*3] = x + c*r - s*h;
        position[p*3 + 1] = y - v;
        position[p*3 + 2] = z + s*r + c*h;
        const shade = raw.charCodeAt(b + 3) * 3;
        color[b] = palette.charCodeAt(shade);
        color[b + 1] = palette.charCodeAt(shade + 1);
        color[b + 2] = palette.charCodeAt(shade + 2);
        color[b + 3] = 255;
        if (!j) continue;
        const q = ((i + 1) % columns) * rows + j;
        index[k++] = p - 1;
        index[k++] = q - 1;
        index[k++] = q;
        index[k++] = p - 1;
        index[k++] = q;
        index[k++] = p;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("color", new BufferAttribute(color, 4, true));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.computeBoundingBox();
    geometry.boundingSphere = geometry.boundingBox!.getBoundingSphere(new Sphere());
    pending.push({ id, group, geometry });
  }

  // The abode alone was baked with its own blue hour key light.
  function makeMaterial(id: string) {
    const material = new MeshBasicMaterial({ name: "baked.craft." + id + ".rock", vertexColors: true });
    material.userData.detail = "rock";
    material.userData.baked = true;
    prepareBakedMaterial(material, detail);
    return material;
  }
  let shared: MeshBasicMaterial | undefined;
  for (const { id, group, geometry } of pending) {
    const material = id === "abode" ? makeMaterial(id) : (shared ??= makeMaterial("rim"));
    const mesh = new Mesh(geometry, material);
    mesh.name = "sect.causeway.rim." + id;
    mesh.matrixAutoUpdate = false;
    mesh.userData.proxyOf = id;
    group.push(mesh);
    root.add(mesh);
  }
  yield* upperWalls(root, backdrop, detail);
  yield* distantArena(root,backdrop);
}
