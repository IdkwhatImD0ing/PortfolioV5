/**
 * Add Blender vertex-coloured geometry to both texture tiers of an existing sect pack.
 * From the repository root:
 *   node client/scripts/install-craft.mjs --target client/public/sect/full --chunk gate --model gate.bin --rock cliffs.bin
 *   node client/scripts/bridge-paths.mjs
 *
 * Each option replaces only that mesh. Omit --rock or --model to keep a previous one.
 * For the gate, --sprays points to the placement data from craft_sprays.py.
 * --source defaults to --target. To try a separate output folder, pass the original
 * pack as --source. Only the two changed GLBs and manifest are written there.
 * Blender input (little endian): uint32 vertex and triangle counts, float32 XYZ
 * (web coordinates, Y up), float32 linear RGB, uint32 triangle indices, in blocks.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { endianness } from "node:os";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { MeshoptEncoder } from "meshoptimizer/encoder";

const compression = "KHR_meshopt_compression";
const align = (n) => Math.ceil(n / 4) * 4;
const fingerprint = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);

// 16 bytes per spray in its parent node's extras. The loader already keeps
// extras, so both tiers get the aligned branch tips with no extra request.
function encodeSprays(file) {
  const src = readFileSync(file);
  assert(src.length > 0 && src.length % 40 === 0);
  const data = Buffer.alloc(src.length / 40 * 16);
  for (let i = 0, j = 0; i < src.length; i += 40, j += 16) {
    for (let k = 0; k < 10; k++) {
      const v = src.readFloatLE(i + k * 4);
      assert(Number.isFinite(v));
      if (k < 6) data.writeInt16LE(Math.round(v * (k < 3 ? 256 : 4096)), j + k*2);
      else data[j + k + 6] = Math.round(Math.sqrt(Math.max(0, Math.min(1, v))) * 255);
    }
  }
  return data.toString("base64");
}

function encode(file) {
  const raw = readFileSync(file);
  const vertices = raw.readUInt32LE(0), triangles = raw.readUInt32LE(4);
  assert(vertices > 0 && triangles > 0 && raw.length === 8 + vertices * 24 + triangles * 12, `Invalid craft header or size in ${file}`);
  const xyz = new Float32Array(raw.buffer, raw.byteOffset + 8, vertices * 3);
  const rgb = new Float32Array(raw.buffer, raw.byteOffset + 8 + vertices * 12, vertices * 3);
  const indices = new Uint32Array(raw.buffer, raw.byteOffset + 8 + vertices * 24, triangles * 3);
  assert(xyz.every(Number.isFinite) && rgb.every(Number.isFinite), `Non-finite vertex in ${file}`);
  assert(indices.every((v) => v < vertices), `Index out of bounds in ${file}`);

  // Reorder triangles for short strips and vertices in order of first use.
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] >= count) continue;
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], xyz[i * 3 + c]);
      hi[c] = Math.max(hi[c], xyz[i * 3 + c]);
    }
  }
  const translation = lo.map((x, c) => (hi[c] + x) / 2);
  const scale = lo.map((x, c) => (hi[c] - x) / 2 || 1);
  // VEC3 shorts use an 8-byte stride. RGBA has an opaque alpha and its own buffer,
  // so prepare.ts can free the CPU copy of the colours immediately after upload.
  const pos = new Int16Array(count * 4), color = new Uint8Array(count * 4);
  for (let i = 0; i < remap.length; i++) {
    const v = remap[i];
    if (v >= count) continue;
    for (let c = 0; c < 3; c++) {
      pos[v * 4 + c] = Math.round(((xyz[i * 3 + c] - translation[c]) / scale[c]) * 32767);
      color[v * 4 + c] = Math.round(Math.max(0, Math.min(1, rgb[i * 3 + c])) * 255);
    }
    color[v * 4 + 3] = 255;
  }
  function stream(values, stride, accessor) {
    const bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength);
    const mode = accessor.type === "SCALAR" ? "TRIANGLES" : "ATTRIBUTES";
    const data = MeshoptEncoder.encodeGltfBuffer(bytes, accessor.count, stride, mode, 1);
    return { data, stride, accessor };
  }
  const short = count <= 65535;
  const min = lo.map((x, c) => x === hi[c] ? 0 : -32767);
  const max = min.map((x) => -x);
  return {
    translation, scale,
    streams: [
      stream(pos, 8, { type: "VEC3", componentType: 5122, normalized: true, count, min, max }),
      stream(color, 4, { type: "VEC4", componentType: 5121, normalized: true, count }),
      stream(short ? new Uint16Array(indices) : indices, short ? 2 : 4, { type: "SCALAR", componentType: short ? 5123 : 5125, count: indices.length }),
    ],
  };
}

// Peel off only our own contiguous tail. Keep its encoded streams so replacing one
// mesh never requantizes the other or touches any of the original bake's buffers.
function detach(g, bin, names) {
  const saved = new Map();
  const roots = g.scenes[g.scene].nodes;
  while (names.includes(g.materials.at(-1)?.name)) {
    const { name } = g.materials.pop();
    assert(!saved.has(name) && roots.pop() === g.nodes.length - 1);
    const node = g.nodes.pop();
    assert(node.name === name && node.mesh === g.meshes.length - 1);
    const [primitive] = g.meshes.pop().primitives;
    assert(primitive.material === g.materials.length);
    const streams = [];
    for (const id of [primitive.indices, primitive.attributes.COLOR_0, primitive.attributes.POSITION]) {
      assert.equal(id, g.accessors.length - 1);
      const accessor = g.accessors.pop();
      assert.equal(accessor.bufferView, g.bufferViews.length - 1);
      const view = g.bufferViews.pop(), ext = view.extensions[compression];
      assert.equal(align(ext.byteOffset + ext.byteLength), g.buffers[0].byteLength);
      assert.equal(align(view.byteOffset + view.byteLength), g.buffers[1].byteLength);
      g.buffers[0].byteLength = ext.byteOffset;
      g.buffers[1].byteLength = view.byteOffset;
      const data = bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength);
      streams.unshift({ data, stride: ext.byteStride, accessor });
    }
    saved.set(name, { translation: node.translation, scale: node.scale, streams, sprays: node.extras?.pineSprays });
  }
  assert(!g.materials.some((m) => names.includes(m.name)), "Unexpected craft layout. Use an original --source pack.");
  return saved;
}

function append(g, parts, name, mesh) {
  const [position, color, indices] = mesh.streams.map(({ data, stride, accessor }) => {
    const attr = accessor.type !== "SCALAR";
    const ext = {
      buffer: 0, byteOffset: g.buffers[0].byteLength, byteLength: data.length,
      mode: attr ? "ATTRIBUTES" : "TRIANGLES", byteStride: stride, count: accessor.count,
    };
    const view = {
      buffer: 1, byteOffset: g.buffers[1].byteLength, byteLength: stride * accessor.count,
      target: attr ? 34962 : 34963, ...(attr && { byteStride: stride }), extensions: { [compression]: ext },
    };
    parts.push(data, Buffer.alloc(align(data.length) - data.length));
    g.buffers[0].byteLength += align(data.length);
    g.buffers[1].byteLength += align(view.byteLength);
    const bufferView = g.bufferViews.push(view) - 1;
    return g.accessors.push({ ...accessor, bufferView }) - 1;
  });
  const material = g.materials.push({
    name, extras: { baked: true, ...(name.endsWith(".rock") && { detail: "rock" }) },
    doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0 }, extensions: { KHR_materials_unlit: {} },
  }) - 1;
  const primitive = { attributes: { POSITION: position, COLOR_0: color }, mode: 4, material, indices };
  const index = g.meshes.push({ name, primitives: [primitive] }) - 1;
  const node = { name, mesh: index, translation: mesh.translation, scale: mesh.scale };
  if (mesh.sprays) node.extras = { pineSprays: mesh.sprays };
  g.scenes[g.scene].nodes.push(g.nodes.push(node) - 1);
}

function install(raw, additions) {
  const glb = gunzipSync(raw);
  const jsonEnd = 20 + glb.readUInt32LE(12);
  assert(glb.toString("ascii", 0, 4) === "glTF" && glb.readUInt32LE(4) === 2 && glb.readUInt32LE(8) === glb.length);
  assert.equal(glb.toString("ascii", 16, 20), "JSON");
  assert.equal(glb.toString("ascii", jsonEnd + 4, jsonEnd + 8), "BIN\0");
  const g = JSON.parse(glb.subarray(20, jsonEnd));
  const bin = glb.subarray(jsonEnd + 8);
  assert.equal(bin.length, g.buffers[0].byteLength);
  assert(g.buffers[1]?.extensions?.[compression]?.fallback && g.extensionsRequired.includes("KHR_mesh_quantization"));
  const saved = detach(g, bin, Object.keys(additions));
  const parts = [bin.subarray(0, g.buffers[0].byteLength)];
  let delta = 0;
  for (const [name, next] of Object.entries(additions)) {
    const previous = saved.get(name);
    if (next) delta += (next.streams[2].accessor.count - (previous?.streams[2].accessor.count ?? 0)) / 3;
    if (next || previous) append(g, parts, name, next || previous);
  }
  const json = Buffer.from(JSON.stringify(g));
  const size = align(json.length);
  const header = Buffer.alloc(28 + size, 0x20);
  glb.copy(header, 0, 0, 20);
  header.writeUInt32LE(header.length + g.buffers[0].byteLength, 8);
  header.writeUInt32LE(size, 12);
  json.copy(header, 20);
  header.writeUInt32LE(g.buffers[0].byteLength, 20 + size);
  header.write("BIN\0", 24 + size);
  return { data: gzipSync(Buffer.concat([header, ...parts]), { level: 9 }), delta };
}

const options = Object.fromEntries(["chunk", "model", "rock", "source", "target", "sprays"].map((k) => [k, { type: "string" }]));
const { chunk, model, rock, target, source = target, sprays } = parseArgs({ options }).values;
assert(!sprays || (chunk === "gate" && model), "Sprays attach to the gate model");
assert(chunk && target && (model || rock), "Pass --chunk ID --target PACK [--source PACK] [--model FILE] [--rock FILE]");
assert.equal(endianness(), "LE");
const manifest = JSON.parse(readFileSync(join(source, "manifest.json")));
const area = manifest.chunks.find((c) => c.id === chunk);
assert(area && area.files.includes(`${chunk}.glb.gz`) && area.filesLow?.includes(`low/${chunk}.glb.gz`), `Missing tiers for ${chunk}`);
await MeshoptEncoder.ready;
const additions = {
  [`baked.craft.${chunk}`]: model && { ...encode(model), sprays: sprays && encodeSprays(sprays) },
  [`baked.craft.${chunk}.rock`]: rock && encode(rock),
};
const updates = new Map();
let delta;
for (const [file, key] of [[`${chunk}.glb.gz`, "bytes"], [`low/${chunk}.glb.gz`, "bytesLow"]]) {
  const raw = readFileSync(join(source, file));
  assert.equal(fingerprint(raw), manifest.rev[file], `Stale manifest entry for ${file}`);
  const result = install(raw, additions);
  delta ??= result.delta;
  assert.equal(delta, result.delta, "Tier triangle counts disagree");
  updates.set(file, result.data);
  area[key] += result.data.length - raw.length;
  manifest.rev[file] = fingerprint(result.data);
  console.log(`${file} ${raw.length} -> ${result.data.length} bytes (${manifest.rev[file]})`);
}
area.tris += delta;
console.log(`${chunk} now has ${area.tris} triangles (change ${delta})`);
// A separate existing destination can already contain other updated areas.
const path = join(target, "manifest.json");
const output = existsSync(path) ? JSON.parse(readFileSync(path)) : manifest;
const entry = output.chunks.find((c) => c.id === chunk);
assert(entry && entry.files.join() === area.files.join() && entry.filesLow.join() === area.filesLow.join());
for (const key of ["bytes", "bytesLow", "tris"]) entry[key] = area[key];
for (const file of updates.keys()) output.rev[file] = manifest.rev[file];
updates.set("manifest.json", JSON.stringify(output, null, 1));
// Finish both encodes and all writes before replacing any live files, manifest last.
for (const [file, bytes] of updates) {
  const dest = join(target, file);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest + ".part", bytes);
}
for (const file of updates.keys()) {
  const dest = join(target, file);
  renameSync(dest + ".part", dest);
}
