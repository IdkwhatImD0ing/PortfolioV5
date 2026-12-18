/** Shared CPU visibility rays. The bakes use Blender's axes in the .ref inputs
 * and Three's Y-up coordinates everywhere else, including the generated stones. */
import { readFileSync } from "node:fs";
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";

const scene = new URL("../public/sect/full/", import.meta.url);
const refs = new URL("../../blender/xianxia-sect/out/craft/", import.meta.url);
const read = (dir, file) => JSON.parse(readFileSync(new URL(file, dir)));
const { areas, sun } = read(scene, "meta.json");
export const { rev } = read(scene, "manifest.json");

// Ignore small details like tile ridges well below the sampling footprint. Stream
// each reference in turn, retaining a single triangle soup of the large occluders.
export function occluders(extra = []) {
  const chunks = [];
  let total = 0;
  for (const { id } of areas) {
    const file = readFileSync(new URL(id + ".ref", refs));
    const np = file.readUInt32LE(0), nf = file.readUInt32LE(4);
    const p = new Float32Array(file.buffer, file.byteOffset + 8, np * 3);
    const ix = new Uint32Array(file.buffer, file.byteOffset + 8 + np * 12, nf * 3);
    const tri = [];
    for (let j = 0; j < ix.length; j += 3) {
      const a = 3 * ix[j], b = 3 * ix[j + 1], c = 3 * ix[j + 2];
      const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
      const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
      const i = y * w - z * v, k = z * u - x * w, l = x * v - y * u;
      if (i * i + k * k + l * l < 0.12 ** 2) continue;
      tri.push(p[a], p[a + 2], -p[a + 1], p[b], p[b + 2], -p[b + 1], p[c], p[c + 2], -p[c + 1]);
    }
    chunks.push(new Float32Array(tri));
    total += tri.length;
  }
  for (const { position: p, index } of extra) {
    const tri = new Float32Array(3 * index.length);
    index.forEach((v, i) => {
      tri[3 * i] = p[3 * v];
      tri[3 * i + 1] = p[3 * v + 1];
      tri[3 * i + 2] = p[3 * v + 2];
    });
    chunks.push(tri);
    total += tri.length;
  }
  const pos = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    pos.set(chunk, offset);
    offset += chunk.length;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  console.log("Casting against", total / 9, "structural triangles");
  return new MeshBVH(geo);
}

const rayCount = 48;
export const sky = Array.from({ length: rayCount }, (_, i) => {
  // Cosine-weighted Fibonacci disc, in the face's local tangent frame.
  const r = Math.sqrt((i + 0.5) / rayCount), a = i * 2.399963229729;
  return new Vector3(Math.sqrt(1 - r * r), r * Math.sin(a), r * Math.cos(a));
});
export const key = new Vector3(...sun.direction).normalize();
const tx = new Vector3(key.z, 0, -key.x).normalize();
const ty = new Vector3().crossVectors(key, tx);
export const disk = Array.from({ length: 13 }, (_, i) => {
  const r = Math.sqrt(i / 12) * sun.angleDeg * Math.PI / 360, a = i * 2.399963229729;
  return key.clone().addScaledVector(tx, r * Math.sin(a)).addScaledVector(ty, r * Math.cos(a)).normalize();
});

/** Upper nibble stores sky access, lower nibble stores the sun's visibility
 * times the angle of incidence. Both scale with the range of the landscape. */
export function vertexLight(shape, tree, reach = 21, scatter = 6.3, sunLimit = 183) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(shape.position, 3));
  g.setIndex(new BufferAttribute(shape.index, 1));
  g.computeVertexNormals();
  const ray = new Ray();
  const n = new Vector3(), t = new Vector3(), b = new Vector3();
  const count = g.attributes.position.count;
  const light = Buffer.alloc(count);
  for (let i = 0; i < count; i++) {
    n.fromBufferAttribute(g.attributes.normal, i);
    t.set(0, 1, 0);
    if (Math.abs(n.y) > .92) t.set(0, 0, 1);
    t.cross(n).normalize();
    b.crossVectors(n, t);
    ray.origin.fromBufferAttribute(g.attributes.position, i).addScaledVector(n, .036);
    let ambient = 0, sun = 0;
    for (const d of sky) {
      const v = ray.direction.copy(n).multiplyScalar(d.x).addScaledVector(t, d.z).addScaledVector(b, d.y);
      const distance = tree.raycastFirst(ray, DoubleSide, .012, reach)?.distance ?? Infinity;
      ambient += (.68 + .54 * v.y) * (1 - Math.exp(-distance / scatter));
    }
    const cosine = n.dot(key);
    if (cosine > 0) for (const d of disk) {
      ray.direction.copy(d);
      if (!tree.raycastFirst(ray, DoubleSide, .012, sunLimit)) sun += cosine;
    }
    light[i] = Math.min(15, Math.round(ambient * 15 / sky.length)) * 16
      + Math.min(15, Math.round(sun * 15 / disk.length));
  }
  console.log(count, "vertices", shape.index.length / 3, "faces,", light.filter(v => v & 15).length, "sunlit");
  return light.toString("base64");
}
