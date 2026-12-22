/**
 * Run after bridge-paths.mjs and craft-reference.mjs. The source's treads
 * and level landings are cut exactly where the rising path meets a riser.
 * Retain those cross sections and trace the afternoon sun and the visible
 * sky through the stonework. No source geometry is modified.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DoubleSide, Ray, Vector3 } from "three";
import {
  APRON_CUTS, entranceWall, LANDING_CUTS, railCurve, railPoint, stairAprons, stairKey, STEP_CUTS,
} from "../src/lib/sect/causeway-route.ts";
import { disk, occluders, rev, sky } from "./causeway-rays.mjs";

const dest = new URL("../src/lib/sect/", import.meta.url);
const plans = JSON.parse(readFileSync(new URL("bridge-paths.json", dest)));
// For each stair the uninterrupted parapet, including at the rest pavilion.
// On the other side the entrance to the pavilion divides the same flight in two.
const runs = { gate: [0], mirror: [0], library: [0], steles: [0, 3], scroll: [1], abode: [2, 4, 6] };
const cm = n => Math.round(n * 100);
const limit = n => Math.max(0, Math.min(1, n));

function treads(id, paths) {
  if (!runs[id]) return [];
  const file = new URL("../../blender/xianxia-sect/out/craft/" + id + ".ref", import.meta.url);
  const bytes = readFileSync(file);
  const nv = bytes.readUInt32LE(0), nf = bytes.readUInt32LE(4);
  const p = new Float32Array(bytes.buffer, bytes.byteOffset + 8, 3 * nv);
  const ix = new Uint32Array(bytes.buffer, p.byteOffset + p.byteLength, 3 * nf);
  const tags = new Uint8Array(bytes.buffer, ix.byteOffset + ix.byteLength, nf);
  const lines = runs[id].map(index => {
    const points = paths[index].map(railPoint);
    let distance = 0;
    const rail = points.slice(1).map((q, i) => {
      const a = points[i], dx = q.x - a.x, dz = q.z - a.z, dy = q.y - a.y;
      const length = Math.hypot(dx, dz);
      const segment = { ...a, dx, dz, dy, length, station: distance };
      distance += length;
      return segment;
    });
    return { rail, distance, hits: [] };
  });

  // A five-metre, level edge must land on the right wall at the height of
  // the stair (allowing for the 3 cm path simplification). A shared edge at
  // two elevations locates a riser. At one elevation it is a landing cut.
  function locate(a, b) {
    const x = p[a], y = p[a + 2], z = -p[a + 1];
    const nx = (x - p[b]) / 5, nz = (z + p[b + 1]) / 5;
    for (const { rail, hits } of lines) for (const q of rail) {
      if (Math.abs(q.x - x) + Math.abs(q.z - z) > q.length * 2 + .5) continue;
      if (Math.abs(q.y - y) > Math.abs(q.dy) + 1.6 || nx * q.nx + nz * q.nz < .89) continue;
      const t = limit(((x - q.x) * q.dx + (z - q.z) * q.dz) / (q.length * q.length));
      if (Math.hypot(x - q.x - t * q.dx, z - q.z - t * q.dz) > .10) continue;
      const dy = q.y + t * q.dy - y;
      if (dy < .51 || dy > 1.48) continue;
      const station = q.station + q.length * t;
      let hit = hits.find(h => Math.abs(h.station - station) < .008);
      if (!hit) {
        hit = { station, edges: [] };
        hits.push(hit);
      }
      // A 30 cm tread has a 5.009 m diagonal. Quantisation can put that
      // diagonal inside the same width tolerance. The true cross section
      // recurs at both elevations, with the same point on the opposite wall.
      const px = p[b], pz = -p[b + 1];
      const edge = hit.edges.find(e => Math.hypot(e.px - px, e.pz - pz) < .012);
      if (edge) {
        edge.low = Math.min(edge.low, y);
        edge.high = Math.max(edge.high, y);
        edge.count++;
      } else hit.edges.push({
        station, px, pz, x: (x + px) / 2, z: (z + pz) / 2, nx, nz, low: y, high: y, count: 1,
      });
      return true;
    }
    return false;
  }
  for (let i = 0; i < nf; i++) {
    if (tags[i] !== 0) continue;
    for (let j = 0; j < 3; j++) {
      const a = 3 * ix[3 * i + j], b = 3 * ix[3 * i + (j + 1) % 3];
      if (Math.abs(p[a + 2] - p[b + 2]) > .012) continue;
      const d2 = (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2;
      if (Math.abs(d2 - 25) < .12 && !locate(a, b)) locate(b, a);
    }
  }
  const tracks = lines.map(({ hits: candidates, distance }) => {
    function rank(e) {
      return e.count + 32 * (e.high - e.low) - 10 * Math.abs(Math.hypot(e.nx, e.nz) - 1);
    }
    const hits = candidates.map(h => h.edges.sort((a, b) => rank(b) - rank(a))[0])
      .sort((a, b) => a.station - b.station);
    if (!hits.length || hits[0].station > 1 || distance - hits.at(-1).station > 1) throw Error(id + " incomplete flight");
    if (hits[0].low > hits.at(-1).low) hits.reverse();
    const a = hits[0], b = hits[1];
    const turn = Math.sign(a.nx * (b.z - a.z) - a.nz * (b.x - a.x));
    const line = hits.filter((q, i) => {
      if (i && Math.abs(hits[i - 1].high - q.low) > .012) throw Error(id + " disconnected riser");
      if (q.high - q.low > .02 || i === 0 || i === hits.length - 1) return true;
      // Very short non-rising cuts within a tread would fold across a bevel.
      return Math.min(Math.abs(q.station - hits[i - 1].station),
        Math.abs(q.station - hits[i + 1].station)) > .142;
    });
    for (const q of line) {
      if (q.count < 2) throw Error(id + " unpaired cross section");
      const scale = turn / Math.hypot(q.nx, q.nz);
      q.nx *= scale; q.nz *= scale;
    }
    return line;
  });
  // The path up to the Abode changes rail runs within one uninterrupted
  // flight. Keep a single surface across that rail joint.
  const joined = [];
  for (const track of tracks.sort((a, b) => a[0].low - b[0].low)) {
    const a = joined.at(-1)?.at(-1), b = track[0];
    if (a && Math.hypot(b.x - a.x, b.z - a.z) < 1 && Math.abs(a.high - b.low) < .012) {
      joined.at(-1).push(...track);
    } else joined.push(track);
  }
  return joined;
}

// Trace against the extra depth of the new coping, with posts and lamps.
// Use solid silhouettes in this bake. The visible mesh has finer chamfers.
function shadowGeometry() {
  const position = [], index = [];
  function add(p, u, h, v) {
    position.push(p.x + p.nx * u - p.nz * v, p.y + h, p.z + p.nz * u + p.nx * v);
  }
  function join() {
    const start = position.length / 3 - 8;
    for (let i = 0; i < 4; i++) {
      const a = start + i, b = start + (i + 1) % 4;
      index.push(a, b, b + 4, a, b + 4, a + 4);
    }
  }
  for (const { paths } of Object.values(plans)) for (const path of paths) {
    const rail = railCurve(path);
    for (const [i, p] of rail.points.entries()) {
      add(p, -.072, .076, 0);
      add(p, .51, .012, 0);
      add(p, .47, -.57, 0);
      add(p, -.06, -.25, 0);
      if (i) join();
    }
    for (let i = 0; i <= rail.bays; i++) {
      const p = rail.at(.12 + i * rail.span);
      const lamp = i % 4 === 2 && i < rail.bays && path.length > 2;
      const levels = [[-.56, .34, .17], [.48, .37, .24]];
      if (lamp) levels.push([.65, .18, .18], [1.34, .23, .23], [1.46, .39, .39]);
      for (const [h, x, z] of levels) {
        add(p, .26 - x, h, -z); add(p, .26 + x, h, -z);
        add(p, .26 + x, h, z); add(p, .26 - x, h, z);
        if (h > 0) join();
      }
    }
  }
  return { position: new Float32Array(position), index: new Uint32Array(index) };
}

const scene = occluders([shadowGeometry()]);
const ray = new Ray();
function broadDisc(id) {
  const { x, y, z, radius } = stairKey(id);
  const center = new Vector3(x, y, z);
  const tx = new Vector3(z, 0, -x).normalize();
  const ty = new Vector3().crossVectors(center, tx);
  return Array.from({ length: 19 }, (_, i) => {
    const r = Math.sqrt(i / 18) * radius, a = i * 2.399963229729;
    return center.clone().addScaledVector(tx, r * Math.sin(a)).addScaledVector(ty, r * Math.cos(a)).normalize();
  });
}
let soft;
function exposure(x, y, z, nx = 0, nz = 0) {
  ray.origin.set(x, y, z);
  let sun = 0, ambient = 0, amber = 0;
  for (const d of disk) {
    ray.direction.copy(d);
    if (!scene.raycastFirst(ray, DoubleSide, .008, 180)) sun++;
  }
  for (const d of soft) {
    ray.direction.copy(d);
    if (!scene.raycastFirst(ray, DoubleSide, .008, 180)) amber++;
  }
  for (const d of sky) {
    if (!nx && !nz) ray.direction.set(d.y, d.x, d.z);
    else ray.direction.set(nx * d.x - nz * d.z, d.y, nz * d.x + nx * d.z);
    const hit = scene.raycastFirst(ray, DoubleSide, .008, 30);
    ambient += 1 - Math.exp(-(hit?.distance ?? 70) / 6.3);
  }
  // Three bits apiece for the sky dome and the broad key, two for the narrow sun.
  return Math.round(7 * ambient / sky.length) * 32 + Math.round(7 * amber / soft.length) * 4
    + Math.round(3 * sun / disk.length);
}

function railBake(path, approach = false) {
  const rail = railCurve(path, approach);
  const n = Math.ceil(rail.length / 1.05);
  const bytes = Buffer.alloc((n + 1) * 3);
  for (let i = 0; i <= n; i++) {
    const { x, y, z, nx, nz } = rail.at(i / n * rail.length);
    bytes[3 * i] = exposure(x + nx * .21, y + .18, z + nz * .21);
    bytes[3 * i + 1] = exposure(x + nx * .59, y - 1.29, z + nz * .59, nx, nz);
    bytes[3 * i + 2] = exposure(x - nx * .13, y - .57, z - nz * .13, -nx, -nz);
  }
  return bytes.toString("base64");
}

function flightBake(line) {
  const x = cm(line[0].x), y = cm(line[0].high), z = cm(line[0].z);
  const stride = 9 + STEP_CUTS.length;
  const bytes = Buffer.alloc(line.length * stride);
  for (const [i, q] of line.entries()) {
    const j = i * stride;
    bytes.writeInt16LE(cm(q.x) - x, j);
    bytes.writeInt16LE(cm(q.high) - y, j + 2);
    bytes.writeInt16LE(cm(q.z) - z, j + 4);
    bytes.writeInt16LE(cm(Math.atan2(q.nz, q.nx) * 180 / Math.PI), j + 6);
    const rise = Math.round(1000 * (q.high - q.low));
    if (rise > 250) throw Error("Riser exceeds 25 cm");
    bytes[j + 8] = rise;
    for (const [k, t] of STEP_CUTS.entries()) {
      const u = t * 2.41;
      bytes[j + 9 + k] = exposure(q.x + q.nx * u - q.nz * .067, q.high + .087, q.z + q.nz * u + q.nx * .067);
    }
  }
  return { x, y, z, rows: bytes.toString("base64") };
}

function entrance() {
  const bytes = Buffer.alloc(12 * 24 * 2 * STEP_CUTS.length);
  let j = 0;
  for (let flight = 0; flight < 12; flight++) for (let i = 0; i < 24; i++) {
    const y = 40 - 4.32 * flight - .18 * i, z = 46 + 7.48 * flight + .22 * (i + 1);
    for (const sign of [-1, 1]) for (const t of STEP_CUTS) {
      bytes[j++] = exposure(4.45 * sign + 2 * t, y + .085, z - .072);
    }
  }
  return bytes.toString("base64");
}

function aprons() {
  const bytes = [];
  for (let flight = 0; flight < 12; flight++) for (const strip of stairAprons(flight)) {
    for (const u of strip.side ? APRON_CUTS : LANDING_CUTS) {
      bytes.push(exposure(strip.x + u, 40 - 4.32 * flight + strip.h + .09, 46 + 7.48 * flight + strip.z));
    }
  }
  return Buffer.from(bytes).toString("base64");
}

const sections = {};
for (const [id, { paths, rev: revision }] of Object.entries(plans)) {
  soft = broadDisc(id);
  if (rev[id + ".glb.gz"] !== revision) throw Error("Refresh the bridge paths first: " + id);
  const stairs = treads(id, paths);
  console.log(id, stairs.length, "flights", stairs.reduce((n, q) => n + q.length, 0), "rows");
  const walls = paths.map(path => railBake(path));
  if (id === "gate") for (const s of [-1, 1]) walls.push(railBake(entranceWall(s), true));
  sections[id] = { revision, walls, stairs: stairs.map(flightBake) };
}
soft = broadDisc("gate");
const result = { sections, entrance: entrance(), aprons: aprons() };
writeFileSync(process.argv[2] ?? new URL("causeway-flights.json", dest), JSON.stringify(result) + "\n");
