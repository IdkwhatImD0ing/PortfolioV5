/**
 * Extract world-space shadow casters and terrain for the local Blender pass.
 * The baked scene packs are available even on checkouts without the master file.
 * Only read the shipping geometry, never a previous edition of the new meshes.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { Vector3 } from "three";

const root = new URL("../public/sect/full/", import.meta.url);
const output = new URL("../../blender/xianxia-sect/out/craft/", import.meta.url);
const meta = JSON.parse(readFileSync(new URL("meta.json", root)));
mkdirSync(output, { recursive: true });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(({ json }) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    delete p.material;
    p.attributes = { POSITION: p.attributes.POSITION };
  }
  return { name: "shape-only" };
});

const ids = process.argv.slice(2);
for (const id of ids.length ? ids : meta.areas.map(a => a.id)) {
  if (!meta.areas.some(a => a.id === id)) throw Error("Unknown area " + id);
  const file = gunzipSync(readFileSync(new URL(id + ".glb.gz", root)));
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), "");
  scene.updateMatrixWorld(true);
  let v = 0, f = 0;
  const all = [];
  scene.traverse(n => {
    if (!n.isMesh) return;
    const name = n.userData.name || n.name;
    if (/craft/i.test(name)) return;
    if (n.isInstancedMesh || !n.geometry.index) throw Error("Unexpected layout " + name);
    all.push([n, /detail\.?rock/.test(name) ? 1 : /detail\.?ground/.test(name) ? 2 : 0]);
    v += n.geometry.attributes.position.count;
    f += n.geometry.index.count / 3;
  });
  const data = Buffer.alloc(8 + 12 * (v + f) + f);
  data.writeUInt32LE(v, 0);
  data.writeUInt32LE(f, 4);
  const pts = new Float32Array(data.buffer, 8, 3 * v);
  const ix = new Uint32Array(data.buffer, 8 + 12 * v, 3 * f);
  const kind = new Uint8Array(data.buffer, 8 + 12 * (v + f));
  let a = 0, b = 0;
  const point = new Vector3();
  for (const [node, tag] of all) {
    const g = node.geometry, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld);
      pts[(a + i) * 3] = point.x;
      pts[(a + i) * 3 + 1] = -point.z;
      pts[(a + i) * 3 + 2] = point.y;
    }
    for (let i = 0; i < g.index.count; i++) ix[b + i] = a + g.index.getX(i);
    kind.fill(tag, b / 3, (b + g.index.count) / 3);
    a += p.count;
    b += g.index.count;
  }
  if (!kind.includes(1) && id !== "arena") throw Error("No terrain " + id);
  writeFileSync(new URL(id + ".ref", output), data);
  console.log(id, v, "vertices,", f, "triangles");
}
