/**
 * Run `node scripts/bridge-paths.mjs` after changing the stairways in sect/world.py and repacking.
 * Extract the actual curves and pier dimensions once here. Scanning all the stone triangles while
 * the camera is moving would cost much more than building the trim from these short polylines.
 * Both texture tiers share the same geometry. Output is centimetres, angles in degrees, Y up.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const folder = new URL("../public/sect/full/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", folder)));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// No image decoder in Node. All we need are positions, triangle indices and the Blender names.
loader.register(({ json }) => {
  for (const mesh of json.meshes) for (const p of mesh.primitives) {
    delete p.material;
    p.attributes = { POSITION: p.attributes.POSITION };
  }
  return { name: "geometry-only" };
});

const key = (p) => p.toArray().join(",");
const cm = (m) => Math.round(m * 100);
const heading = (d) => Math.round(Math.atan2(d.z, d.x) * 180 / Math.PI);

// world._ribbon: only the parapets have a 40 cm wide top falling 60 cm outward.
// Each triangle on that slope joins a cross-section to one corner of the next or previous one.
function coping(a, b, c, edges, terraces) {
  // A rest pavilion's three straight parapets use one slanted prism each. Use its long,
  // high edge and the component of the fall perpendicular to that edge (corners are mitred).
  if (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.y - c.y - 0.6) < 0.015) {
    const along = b.clone().sub(a);
    if (along.length() > 6.5 && along.length() < 13) {
      const outward = c.clone().sub(a).setY(0);
      along.normalize();
      outward.addScaledVector(along, -along.dot(outward));
      if (Math.abs(outward.length() - 0.4) < 0.2) {
        terraces.push([a, b].map((p) => [cm(p.x), cm(p.y), cm(p.z), heading(outward)]));
      }
    }
  }
  if (Math.abs(Math.abs(a.y - b.y) - 0.6) > 0.015 || Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.4) > 0.015) return;
  const [high, low] = a.y > b.y ? [a, b] : [b, a];
  const id = key(high);
  if (!edges.has(id)) {
    const outward = low.clone().sub(high).setY(0).normalize();
    edges.set(id, { high, low, outward, third: [], adjacent: new Set() });
  }
  edges.get(id).third.push(key(c));
}

// Linear interpolation error on both sides of a 75 cm moulding, including turns and changes of grade.
function simplify(path) {
  const compact = [];
  function visit(i, j) {
    let split = -1, max = 0.03;
    for (let k = i + 1; k < j; k++) {
      const t = (k - i) / (j - i);
      const error = path[i].high.clone().lerp(path[j].high, t).distanceTo(path[k].high)
        + 0.75 * path[i].outward.clone().lerp(path[j].outward, t).distanceTo(path[k].outward);
      if (error > max) { split = k; max = error; }
    }
    if (split === -1) compact.push(path[i]);
    else { visit(i, split); visit(split, j); }
  }
  visit(0, path.length - 1);
  compact.push(path.at(-1));
  return compact.map(({ high: p, outward }) => [cm(p.x), cm(p.y), cm(p.z), heading(outward)]);
}

function rails(edges) {
  const corner = new Map(edges);
  for (const s of edges.values()) corner.set(key(s.low), s);
  for (const s of edges.values()) for (const third of s.third) {
    const b = corner.get(third);
    if (!b || b === s || b.outward.dot(s.outward) < 0.98) continue;
    s.adjacent.add(b);
    b.adjacent.add(s);
  }
  const visited = new Set(), paths = [];
  for (const start of edges.values()) {
    if (visited.has(start) || start.adjacent.size !== 1) continue;
    const path = [];
    for (let s = start; s; s = [...s.adjacent].find((n) => !visited.has(n))) {
      path.push(s);
      visited.add(s);
    }
    // Short, disconnected end walls by the gates are separate prisms.
    if (path.length >= 10) paths.push(simplify(path));
  }
  return paths;
}

// world._corbel_pier and _pier. Match opposite horizontal rectangles by centre so the collar
// fits the shaft's actual taper. A shaft can be more than 50 m tall, or a short one on bedrock.
function cap(a, b, c, caps) {
  if (Math.abs(a.y - b.y) + Math.abs(a.y - c.y) > 0.02) return;
  const [u, v, w] = [[a, b], [b, c], [c, a]].map(([start, end]) => ({ start, end, length: start.distanceTo(end) }))
    .sort((p, q) => p.length - q.length);
  const l = u.length, d = v.length;
  if (l < 3.35 || l > 8.05 || d > 10.7 || Math.abs(w.length - Math.hypot(l, d)) > 0.04) return;
  if (Math.abs(d / l - 1.55) > 0.06 && Math.abs(d / l - 1) > 0.02) return;
  const p = w.start.clone().lerp(w.end, 0.5);
  if (!caps.some((s) => s.p.distanceTo(p) < 0.03)) caps.push({ p, l, d, angle: heading(u.end.clone().sub(u.start)) });
}

async function extract(id) {
  const bytes = gunzipSync(readFileSync(new URL(id + ".glb.gz", folder)));
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  scene.updateMatrixWorld(true);
  const edges = new Map(), caps = [], terraces = [];
  scene.traverse(({ userData: { name }, geometry, matrixWorld }) => {
    if (!geometry || !/\.baked\.A\d+(\.detail\.rock)?\.c\d+$/.test(name)) return;
    const rock = name.includes(".rock.");
    const attr = geometry.attributes.position, index = geometry.index.array;
    const at = (i) => new Vector3().fromBufferAttribute(attr, i).applyMatrix4(matrixWorld);
    const p = Array.from({ length: attr.count }, (_, i) => at(i));
    for (let i = 0; i < index.length; i += 3) {
      const a = p[index[i]], b = p[index[i + 1]], c = p[index[i + 2]];
      if (rock) cap(a, b, c, caps);
      else {
        coping(a, b, c, edges, terraces);
        coping(b, c, a, edges, terraces);
        coping(c, a, b, edges, terraces);
      }
    }
  });
  const piers = [];
  for (const { p, l, d, angle } of caps) {
    if (Math.abs(l - 3.4) > 0.03 && Math.abs(l - 4) > 0.03) continue;
    const base = caps.find((b) => b.p.y < p.y - 2 && b.l > l && Math.hypot(p.x - b.p.x, p.z - b.p.z) < 0.03);
    if (base) piers.push([cm(p.x), cm(p.y), cm(p.z), angle, cm(l), cm(d), cm(base.l), cm(p.y - base.p.y)]);
  }
  return { paths: [...rails(edges), ...terraces], piers };
}

const sections = {};
for (const { id } of manifest.chunks) {
  const { paths, piers } = await extract(id);
  if (paths.length || piers.length) {
    sections[id] = { rev: manifest.rev[id + ".glb.gz"], paths, piers };
    console.log(id, paths.length, "runs,", piers.length, "supports");
  }
}
writeFileSync(new URL("../src/lib/sect/bridge-paths.json", import.meta.url), JSON.stringify(sections) + "\n");
