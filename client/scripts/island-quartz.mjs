/** Run from client with Node 24+ and the causeway .ref inputs present.
 * node scripts/island-quartz.mjs [output.ts]
 *
 * The cut stone is permanent, including during proxy swaps. Bake both tiers
 * against the High layout and the original terrain so a swap cannot pop the
 * shadows on an overhang. The rays use scene units (metres).
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DoubleSide, Matrix3, Matrix4, Ray, Vector3 } from "three";
import { joineryFixture } from "../src/app/sect/experience/joinery.fixture.ts";
import { disk, key, occluders, rev, sky } from "./causeway-rays.mjs";

// Resolve just these application imports for Node's native TypeScript loader.
const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (id === "@/lib/sect/travel" || id === "./travel") id = new URL("lib/sect/travel.ts", src).href;
    if (id === "./island-atlas" || id === "./island-beds") id += ".ts";
    return next(id, context);
  },
});
const { jointRelief } = await import("../src/lib/sect/karst.ts");
const { pendantShape, cragTransform } = await import("../src/app/sect/experience/island-joints.ts");
hooks.deregister();

const slab = pendantShape(false);
const beds = jointRelief().filter(c => c.pendant);
function stones(east) {
  const batch = beds.filter(c => (c.x > 0) === east);
  const p = slab.attributes.position, n = slab.attributes.normal;
  const position = new Float32Array(3 * p.count * batch.length);
  const normal = new Float32Array(position.length);
  const index = new Uint32Array(slab.index.count * batch.length);
  const m = new Matrix4(), nm = new Matrix3(), v = new Vector3();
  const matrices = new Float32Array(16 * batch.length);
  batch.forEach((c, i) => {
    cragTransform(m, c, i);
    m.toArray(matrices, i * 16);
    m.fromArray(matrices, i * 16);
    nm.getNormalMatrix(m);
    for (let j = 0; j < p.count; j++) {
      const offset = (i * p.count + j) * 3;
      v.fromBufferAttribute(p, j).applyMatrix4(m).toArray(position, offset);
      v.fromBufferAttribute(n, j).applyNormalMatrix(nm).toArray(normal, offset);
    }
    slab.index.array.forEach((u, j) => {
      index[i * slab.index.count + j] = i * p.count + u;
    });
  });
  const stamp = createHash("sha256").update(p.array).update(n.array)
    .update(slab.index.array).update(matrices).digest("hex");
  return { position, normal, index, stamp };
}

const east = stones(true), west = stones(false);
const distant = await joineryFixture("", "backdrop", (name, _, node) =>
  name === "baked.vc" && !node.startsWith("proxy."));
const landscape = distant.parts.map(({ mesh }) => {
  const p = mesh.geometry.attributes.position, v = new Vector3();
  const position = new Float32Array(3 * p.count);
  mesh.updateMatrix();
  for (let j = 0; j < p.count; j++) {
    v.fromBufferAttribute(p, j).applyMatrix4(mesh.matrix).toArray(position, j * 3);
  }
  return { position, index: mesh.geometry.index.array };
});
const tree = occluders([east, west, ...landscape]);

function light({ position, normal }) {
  const ray = new Ray(), bounce = new Ray(undefined, key);
  const n = new Vector3(), tangent = new Vector3(), bitangent = new Vector3();
  const samples = Buffer.alloc(position.length / 3);
  for (let i = 0; i < samples.length; i++) {
    // Use the same equal-weight normals as the live rock. Area-weighted
    // normals point inside the wall on the thin shelf below the upper bed.
    n.fromArray(normal, i * 3);
    tangent.set(0, 1, 0);
    if (Math.abs(n.y) > .92) tangent.set(0, 0, 1);
    tangent.cross(n).normalize();
    bitangent.crossVectors(n, tangent);
    ray.origin.fromArray(position, i * 3).addScaledVector(n, .042);
    let ambient = 0, sunlight = 0, reflected = 0;
    for (const d of sky) {
      const v = ray.direction.copy(n).multiplyScalar(d.x)
        .addScaledVector(tangent, d.z).addScaledVector(bitangent, d.y);
      const hit = tree.raycastFirst(ray, DoubleSide, .012, 27);
      const distance = hit?.distance ?? Infinity;
      ambient += (.61 + .55 * v.y) * (1 - Math.exp(-distance / 7.5));
      if (!hit || distance > 15 || hit.face.normal.dot(v) >= 0) continue;
      // One diffuse return from lit stone opposite the gap. The solar
      // centre is enough here as the reflected source is already broad.
      const facing = hit.face.normal.dot(key);
      if (facing <= 0) continue;
      bounce.origin.copy(hit.point).addScaledVector(hit.face.normal, .045);
      if (!tree.raycastFirst(bounce, DoubleSide, .012, 340)) {
        reflected += facing * Math.exp(-distance / 11);
      }
    }
    const cosine = n.dot(key);
    if (cosine > 0) for (const d of disk) {
      ray.direction.copy(d);
      if (!tree.raycastFirst(ray, DoubleSide, .012, 340)) sunlight += cosine;
    }
    const warm = sunlight / disk.length + .27 * reflected / sky.length;
    samples[i] = Math.min(15, Math.round(15 * ambient / sky.length)) * 16
      + Math.min(15, Math.round(15 * Math.sqrt(warm)));
  }
  console.log(samples.length, "samples,", samples.filter(v => v & 15).length, "with sun or bounce");
  return samples.toString("base64");
}

const output = process.argv[2] ?? "src/app/sect/experience/island-quartz-light.ts";
const source = [
  "// Generated with node scripts/island-quartz.mjs against backdrop " + rev["backdrop.glb.gz"] + ".",
  "export const QUARTZ_HASH = " + JSON.stringify({ east: east.stamp, west: west.stamp }) + ";",
  "export const QUARTZ_LIGHT = {",
  '  east: "' + light(east) + '",',
  '  west: "' + light(west) + '",',
  "};",
  "",
];
writeFileSync(output, source.join("\n"));
