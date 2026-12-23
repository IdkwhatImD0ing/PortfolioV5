// The browser's half of the rock maker: runs the shaders and sends the results back. Driven by gpu.mjs.
const get = async (key) => await (await fetch(`/blob/${key}`)).arrayBuffer();
const put = (key, data) => fetch(`/blob/${key}`, { method: "POST", body: data });
const text = async (f) => await (await fetch(`/${f}`)).text();

const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
const L = adapter.limits;
const device = await adapter.requestDevice({
  requiredLimits: {
    maxBufferSize: L.maxBufferSize,
    maxStorageBufferBindingSize: L.maxStorageBufferBindingSize,
    maxStorageBuffersPerShaderStage: Math.min(10, L.maxStorageBuffersPerShaderStage),
  },
});
const problems = [];
device.onuncapturederror = (e) => problems.push(e.error.message);
device.lost.then((e) => problems.push(`device lost: ${e.message}`));
const S = GPUBufferUsage.STORAGE;
const buffer = (size, usage) => device.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage });
const upload = (data, usage = S) => {
  const b = buffer(data.byteLength, usage | GPUBufferUsage.COPY_DST);
  device.queue.writeBuffer(b, 0, data);
  return b;
};
const compile = async (code, label) => {
  const m = device.createShaderModule({ code, label });
  const bad = (await m.getCompilationInfo()).messages.filter((x) => x.type === "error");
  if (bad.length) throw new Error(`${label}: ` + bad.slice(0, 6).map((x) => `${x.lineNum}:${x.linePos} ${x.message}`).join("\n"));
  return m;
};
const FIELD = await text("field.wgsl");
const mesher = await compile(FIELD + (await text("mesh.wgsl")), "mesh");
const masker = await compile(FIELD + (await text("masks.wgsl")), "masks");
const seer = await compile(await text("see.wgsl"), "see");
const C = GPUShaderStage.COMPUTE;
const lay = (types) =>
  device.createBindGroupLayout({ entries: types.map((t, i) => t && { binding: i, visibility: C, buffer: { type: { u: "uniform", r: "read-only-storage", w: "storage" }[t] } }).filter(Boolean) });
const lField = lay(["r", "r", "r"]);
const lMesh = lay(["u", "w", "w", "w", "w"]);
const lMask = lay(["u", "r", "w", "r"]);
const lTops = lay(["u", 0, 0, "r", "u", "w"]);
const pipe = (module, entryPoint, l) => device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [lField, l] }), compute: { module, entryPoint } });
const [pCorners, pCells, pFaces, pMask, pHolds, pTops] = await Promise.all([pipe(mesher, "corners", lMesh), pipe(mesher, "cells", lMesh), pipe(mesher, "faces", lMesh), pipe(masker, "main", lMask), pipe(masker, "holds", lMask), pipe(masker, "tops", lTops)]);
const bindAll = (layout, buffers) => device.createBindGroup({ layout, entries: buffers.map((b, i) => b && { binding: i, resource: { buffer: b } }).filter(Boolean) });

let gField;
let reach;
let bodyCount = 0;
async function setup() {
  const [b, p, c, r] = await Promise.all(["bodies", "prims", "cuts", "reach"].map(get));
  gField = bindAll(lField, [upload(b), upload(p), upload(c)]);
  reach = upload(r);
  bodyCount = r.byteLength / 32;
}

const MAX_POINTS = 90000;
const MAX_QUADS = 110000;
const lanes = Array.from({ length: 3 }, () => ({
  job: buffer(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
  value: buffer(65 ** 3 * 4, S),
  points: buffer(MAX_POINTS * 16, S | GPUBufferUsage.COPY_SRC),
  quads: buffer(MAX_QUADS * 16, S | GPUBufferUsage.COPY_SRC),
  count: buffer(8, S | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
  back: buffer(16 + (MAX_POINTS + MAX_QUADS) * 16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST),
}));
for (const l of lanes) l.group = bindAll(lMesh, [l.job, l.value, l.points, l.quads, l.count]);

/** Meshes a box of the body and posts points (x, y, z, cell number) and quads (four cell numbers). */
async function mesh({ body, low, cell, grid, key }) {
  const bricks = [];
  for (let z = 0; z < grid[2]; z += 64) for (let y = 0; y < grid[1]; y += 64) for (let x = 0; x < grid[0]; x += 64) bricks.push([x, y, z]);
  const pts = [];
  const qs = [];
  let next = 0;
  let over = 0;
  const run = async (l) => {
    while (next < bricks.length) {
      const base = bricks[next++];
      const u = new ArrayBuffer(48);
      new Float32Array(u).set([...low, cell], 0);
      new Uint32Array(u).set([...base, body, ...grid, 0], 4);
      device.queue.writeBuffer(l.job, 0, u);
      device.queue.writeBuffer(l.count, 0, new Uint32Array(2));
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setBindGroup(0, gField);
      pass.setBindGroup(1, l.group);
      pass.setPipeline(pCorners);
      pass.dispatchWorkgroups(17, 17, 17);
      pass.setPipeline(pCells);
      pass.dispatchWorkgroups(16, 16, 16);
      pass.setPipeline(pFaces);
      pass.dispatchWorkgroups(16, 16, 16);
      pass.end();
      enc.copyBufferToBuffer(l.count, 0, l.back, 0, 8);
      enc.copyBufferToBuffer(l.points, 0, l.back, 16, MAX_POINTS * 16);
      enc.copyBufferToBuffer(l.quads, 0, l.back, 16 + MAX_POINTS * 16, MAX_QUADS * 16);
      device.queue.submit([enc.finish()]);
      await l.back.mapAsync(GPUMapMode.READ, 0, 16);
      const [np, nq] = new Uint32Array(l.back.getMappedRange(0, 16).slice(0));
      l.back.unmap();
      if (np > MAX_POINTS || nq > MAX_QUADS) over++;
      if (!np) continue;
      await l.back.mapAsync(GPUMapMode.READ);
      pts.push(new Uint8Array(l.back.getMappedRange(16, Math.min(np, MAX_POINTS) * 16).slice(0)));
      if (nq) qs.push(new Uint8Array(l.back.getMappedRange(16 + MAX_POINTS * 16, Math.min(nq, MAX_QUADS) * 16).slice(0)));
      l.back.unmap();
    }
  };
  await Promise.all(lanes.map(run));
  await put(`${key}-points`, new Blob(pts));
  await put(`${key}-quads`, new Blob(qs));
  return { bricks: bricks.length, over, points: pts.reduce((s, a) => s + a.length / 16, 0), quads: qs.reduce((s, a) => s + a.length / 16, 0), problems: problems.splice(0) };
}

/** Points in (x, y, z, packed normal) with a body each; shelter, wear, growth, water and tone out. */
async function masks({ key, onlySoil }) {
  const [v, who] = await Promise.all([get(`${key}-verts`), get(`${key}-who`)]);
  const n = v.byteLength / 16;
  const w = new Uint32Array(who);
  const start = new Uint32Array(n * 4);
  for (let i = 0; i < n; i++) start[i * 4] = w[i];
  const verts = upload(v);
  const made = upload(start, S | GPUBufferUsage.COPY_SRC);
  const STEP = 64 * 192;
  for (let first = 0, k = 0; first < n; first += STEP, k++) {
    const ask = upload(new Uint32Array([n, first, bodyCount, 0]), GPUBufferUsage.UNIFORM);
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setBindGroup(0, gField);
    pass.setBindGroup(1, bindAll(lMask, [ask, verts, made, reach]));
    pass.setPipeline(onlySoil ? pHolds : pMask);
    pass.dispatchWorkgroups(Math.ceil(Math.min(STEP, n - first) / 64));
    pass.end();
    device.queue.submit([enc.finish()]);
    if (k % 2 === 1) await device.queue.onSubmittedWorkDone();
  }
  await put(`${key}-masks`, await read(made, n * 16));
  verts.destroy();
  made.destroy();
  return { n, problems: problems.splice(0) };
}
async function read(b, size) {
  const back = buffer(size, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
  const enc = device.createCommandEncoder();
  enc.copyBufferToBuffer(b, 0, back, 0, size);
  device.queue.submit([enc.finish()]);
  await back.mapAsync(GPUMapMode.READ);
  const out = back.getMappedRange().slice(0);
  back.destroy();
  return out;
}

/** Top surface over a square: height and body for each texel. */
async function tops({ key, low, step, size, top, bottom }) {
  const TILE = 40;
  const ask = upload(new Uint32Array([0, 0, bodyCount, 0]), GPUBufferUsage.UNIFORM);
  const all = new Float32Array(size * size * 2);
  const heights = buffer(TILE * TILE * 8, S | GPUBufferUsage.COPY_SRC);
  for (let y = 0; y < size; y += TILE)
    for (let x = 0; x < size; x += TILE) {
      const u = new ArrayBuffer(32);
      new Float32Array(u).set([low[0] + x * step, low[1] + y * step, step], 0);
      new Uint32Array(u)[3] = TILE;
      new Float32Array(u).set([top, bottom], 4);
      const sheet = upload(new Uint8Array(u), GPUBufferUsage.UNIFORM);
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setBindGroup(0, gField);
      pass.setBindGroup(1, device.createBindGroup({ layout: lTops, entries: [[0, ask], [3, reach], [4, sheet], [5, heights]].map(([binding, b]) => ({ binding, resource: { buffer: b } })) }));
      pass.setPipeline(pTops);
      pass.dispatchWorkgroups(TILE / 8, TILE / 8);
      pass.end();
      device.queue.submit([enc.finish()]);
      const got = new Float32Array(await read(heights, TILE * TILE * 8));
      for (let j = 0; j < TILE && y + j < size; j++)
        for (let i = 0; i < TILE && x + i < size; i++) all.set(got.subarray((j * TILE + i) * 2, (j * TILE + i) * 2 + 2), ((y + j) * size + x + i) * 2);
    }
  await put(`${key}-tops`, all);
  return { problems: problems.splice(0) };
}

/** Marks every triangle that shows from any of the places, looking all the way round. */
async function see({ key, places, size = 1536 }) {
  const [p, idx] = await Promise.all([get(`${key}-pos`), get(`${key}-idx`)]);
  const tris = idx.byteLength / 12;
  const pos = upload(p);
  const index = upload(idx);
  const seen = buffer(Math.ceil(tris / 32) * 4, S | GPUBufferUsage.COPY_SRC);
  const V = GPUShaderStage.VERTEX;
  const l0 = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | C, buffer: { type: "uniform" } }, { binding: 1, visibility: V, buffer: { type: "read-only-storage" } }, { binding: 2, visibility: V, buffer: { type: "read-only-storage" } }] });
  const l1 = device.createBindGroupLayout({ entries: [{ binding: 3, visibility: C, texture: { sampleType: "uint" } }, { binding: 4, visibility: C, buffer: { type: "storage" } }] });
  const draw = await device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({ bindGroupLayouts: [l0] }),
    vertex: { module: seer, entryPoint: "vs" },
    fragment: { module: seer, entryPoint: "fs", targets: [{ format: "r32uint" }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth32float", depthCompare: "greater", depthWriteEnabled: true },
  });
  const tick = await device.createComputePipelineAsync({ layout: device.createPipelineLayout({ bindGroupLayouts: [l1] }), compute: { module: seer, entryPoint: "tick" } });
  const color = device.createTexture({ size: [size, size], format: "r32uint", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const depth = device.createTexture({ size: [size, size], format: "depth32float", usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const gTick = device.createBindGroup({ layout: l1, entries: [{ binding: 3, resource: color.createView() }, { binding: 4, resource: { buffer: seen } }] });
  // Six looks: right, up and back axes of each.
  const LOOKS = [
    [[0, 0, -1], [0, 1, 0], [-1, 0, 0]], [[0, 0, 1], [0, 1, 0], [1, 0, 0]],
    [[1, 0, 0], [0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  ];
  const near = 0.3;
  for (const e of places) {
    for (const [x, y, z] of LOOKS) {
      const dot = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
      // Reversed depth without a far end: clip = (x, y, near, -z).
      const m = [x[0], y[0], 0, -z[0], x[1], y[1], 0, -z[1], x[2], y[2], 0, -z[2], dot(x), dot(y), near, -dot(z)];
      const eye = upload(new Float32Array([...m, 0, 0, 0, 0]), GPUBufferUsage.UNIFORM);
      const g0 = device.createBindGroup({ layout: l0, entries: [eye, pos, index].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
      const enc = device.createCommandEncoder();
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }], depthStencilAttachment: { view: depth.createView(), depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "discard" } });
      pass.setPipeline(draw);
      pass.setBindGroup(0, g0);
      pass.draw(tris * 3);
      pass.end();
      const c = enc.beginComputePass();
      c.setPipeline(tick);
      c.setBindGroup(0, gTick);
      c.dispatchWorkgroups(size / 8, size / 8);
      c.end();
      device.queue.submit([enc.finish()]);
    }
    await device.queue.onSubmittedWorkDone();
  }
  await put(`${key}-seen`, await read(seen, Math.ceil(tris / 32) * 4));
  for (const b of [pos, index, seen]) b.destroy();
  return { tris, problems: problems.splice(0) };
}
/** The bare function at any points, for finding out why something looks the way it does. */
async function probe({ key, body }) {
  const pts = await get(`${key}-pts`);
  const m = await compile(`${FIELD}
@group(1) @binding(0) var<uniform> who: vec4u;
@group(1) @binding(1) var<storage, read_write> pts: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&pts)) { return; }
  let s = stoneAt(who.x, pts[id.x].xyz);
  pts[id.x] = vec4f(s.f, s.depth, s.broken, f32(s.column & 1023u));
}`, "probe");
  const l = lay(["u", "w"]);
  const p = await pipe(m, "main", l);
  const b = upload(pts, S | GPUBufferUsage.COPY_SRC);
  const enc = device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(p);
  pass.setBindGroup(0, gField);
  pass.setBindGroup(1, bindAll(l, [upload(new Uint32Array([body, 0, 0, 0]), GPUBufferUsage.UNIFORM), b]));
  pass.dispatchWorkgroups(Math.ceil(pts.byteLength / 1024));
  pass.end();
  device.queue.submit([enc.finish()]);
  await put(`${key}-out`, await read(b, pts.byteLength));
  return { problems: problems.splice(0) };
}
window.rock = { probe, setup, mesh, masks, tops, see };
document.body.dataset.ready = "1";
