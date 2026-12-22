/**
 * Bake directional visibility, sky access and soil height for the stone bridge piers.
 * Run after craft-reference.mjs and bridge-paths.mjs. Inputs are metres in Blender
 * coordinates and the shipped, centimetre-precision list of supports, respectively.
 * A bridge runs through three lighting zones. Its static shelter must survive the
 * handover between the two stops' shadow maps, and the view through the pond.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DoubleSide, Ray } from "three";
import { disk, occluders, rev, sky } from "./causeway-rays.mjs";

const dest = new URL("../src/lib/sect/", import.meta.url);
const routes = JSON.parse(readFileSync(new URL("bridge-paths.json", dest)));
const tree = occluders();
const ray = new Ray();
const trace = (limit) => tree.raycastFirst(ray, DoubleSide, 0.002, limit)?.distance ?? Infinity;

const columns = 5;
// World-space side lighting. At the arch, centre the ray cone on each
// outward normal. The vault's span follows a bend in plan as well as grade.
function sideLight(nx, nz) {
  let direct = 0;
  for (const d of disk) {
    ray.direction.copy(d);
    if (trace(196) === Infinity) direct++;
  }
  let ambient = 0, total = 0;
  for (const d of sky) {
    ray.direction.set(nx * d.x - nz * d.z, d.y, nz * d.x + nx * d.z);
    const w = 1 + 0.72 * d.y;
    ambient += w * (1 - Math.exp(-trace(44) / 13));
    total += w;
  }
  return [Math.round(255 * direct / disk.length), Math.round(255 * ambient / total)];
}

function bake([cx, cy, cz, angle, width, depth, foot, height]) {
  const drop = height / 100;
  const rows = Math.ceil(drop / 1.45) + 1;
  const light = Buffer.alloc(rows * columns * 4 * 2);
  const soil = [];
  let index = 0;
  for (let side = 0; side < 4; side++) {
    const a = angle * Math.PI / 180 + side * Math.PI / 2;
    const nx = Math.cos(a), nz = Math.sin(a);
    const u = (side % 2 ? width : depth) / 200, reach = (side % 2 ? depth : width) / 200;
    for (let j = 0; j < columns; j++) {
      const s = 2 * j / (columns - 1) - 1;
      const at = (t, offset) => {
        const scale = 1 + (foot / width - 1) * t;
        const d = scale * reach + offset, along = scale * u * s;
        ray.origin.set(cx / 100 + d * nx - along * nz, cy / 100 - drop * t, cz / 100 + d * nz + along * nx);
      };
      // The underlying bench is irregular. Record it outside the widening shoe.
      at(1, 0.6);
      const high = Math.min(drop * 0.45, 14);
      ray.origin.y += high;
      ray.direction.set(0, -1, 0);
      const ground = high - trace(high + 4);
      soil.push(Math.round(100 * Math.max(-3, ground)));
      for (let i = 0; i < rows; i++) {
        at(i / (rows - 1), 0.146);
        const [sun, ambient] = sideLight(nx, nz);
        light[index++] = sun;
        light[index++] = ambient;
      }
    }
  }
  return { rows, soil, light: light.toString("base64") };
}

// The library-to-steles link has one stone vault instead of a corbel pier.
// Extract section pairs from world.py's arch prisms. Below the abutments,
// that core tapers to a knife edge 43 metres from the deck.
function vault() {
  const ref = readFileSync(new URL("../../blender/xianxia-sect/out/craft/steles.ref", import.meta.url));
  const np = ref.readUInt32LE(0), nf = ref.readUInt32LE(4);
  const p = new Float32Array(ref.buffer, ref.byteOffset + 8, np * 3);
  const ix = new Uint32Array(ref.buffer, p.byteOffset + p.byteLength, nf * 3);
  const tags = new Uint8Array(ref.buffer, ix.byteOffset + ix.byteLength, nf);
  const edges = [];
  for (let i = 0; i < nf; i++) {
    if (tags[i] !== 1) continue;
    for (let j = 0; j < 3; j++) {
      let a = 3 * ix[3 * i + j], b = 3 * ix[3 * i + (j + 1) % 3];
      if (p[a + 2] < p[b + 2]) [a, b] = [b, a];
      const x = p[a], y = p[a + 2], z = -p[a + 1], base = p[b + 2];
      if (x < 54 || x > 69 || z < -842 || z > -822 || y < 174.6 || y > 175 || y - base < .8) continue;
      if (Math.hypot(p[b] - x, p[b + 1] + z) > .02) continue;
      if (!edges.some(v => Math.hypot(v.x - x, v.z - z) < .05)) edges.push({ x, y, z, base });
    }
  }
  const cm = m => Math.round(m * 100);
  const profile = [];
  for (const a of edges.sort((a, b) => b.z - a.z)) {
    const b = edges.find(q => q.x > a.x && Math.abs(q.base - a.base) < .04
      && Math.abs(Math.hypot(a.x - q.x, a.z - q.z) - 5.64) < .04);
    if (!b) continue;
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    const theta = Math.atan2(b.z - a.z, b.x - a.x);
    const strip = [cm(x), cm(a.y), cm(z), cm(theta * 180 / Math.PI), cm(a.base)];
    for (const s of [-1, 1]) {
      const nx = s * Math.cos(theta), nz = s * Math.sin(theta);
      ray.origin.set(x + 3 * nx, (a.y + a.base) / 2, z + 3 * nz);
      strip.push(...sideLight(nx, nz));
    }
    profile.push(strip);
  }
  if (profile.length !== 23) throw Error("Check the span of world.py's steles vault");
  const abutments = [profile[0], profile.at(-1)].map(([x, y, z, angle, base], i) => {
    const heading = angle / 100 + (i ? 90 : -90);
    const size = [x, y - 238, z, heading, 322, 580, 385, y - base + 87];
    return { size, sample: bake(size) };
  });
  return { profile, abutments };
}

const sections = {};
for (const [id, { rev: revision, piers }] of Object.entries(routes)) {
  if (rev[id + ".glb.gz"] !== revision) throw Error("Refresh the bridge paths first: " + id);
  sections[id] = { revision, samples: piers.map(bake) };
  console.log(id, piers.length);
}
const result = { columns, sections, vault: vault() };
writeFileSync(process.argv[2] ?? new URL("causeway-light.json", dest), JSON.stringify(result) + "\n");
