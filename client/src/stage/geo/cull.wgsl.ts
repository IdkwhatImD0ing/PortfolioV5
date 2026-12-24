import { COMMON } from "../wgsl/common";
import { CLUSTER_TRIS, CLUSTER_VERTS, FADE_BACK_S, FADE_S, FADE_SHADE_S, FADED, GEO_STRUCTS, POSED } from "./layout";

/** Slots of the counters buffer. */
const COUNTERS = /* wgsl */ `
const C_CHUNKS = 0u; const C_SOLID = 1u; const C_LEAF = 2u; const C_REJECTED = 3u;
const C_SOLID_IDX = 4u; const C_LEAF_IDX = 5u;
// Where the first round stopped, so the second draws only what it added.
const C_SOLID_FROM = 6u; const C_LEAF_FROM = 7u; const C_SOLID_IDX_FROM = 8u; const C_LEAF_IDX_FROM = 9u;
struct Caps { chunks: u32, visible: u32, indices: u32, instances: u32, hidden: u32, /** 1: the view has jumped, nothing fades */ cut: u32, /** seconds since the last frame */ dt: f32, /** 1: the flight goes backwards */ back: u32, /** corners of triangles for solid things; the leaves' come after them */ solid: u32 }
// One dispatch takes at most 65535 groups along a side; the runs of a wide view are more, so they go in rows. The last row is
// filled up with idle groups, so a row is short: with rows of 65535 the next cluster after that cost 0.2 ms.
const ROW = 2048u;
`;

const HEAD = /* wgsl */ `
${COMMON}
${GEO_STRUCTS}
${FADED}
${COUNTERS}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> meshes: array<Mesh>;
@group(0) @binding(2) var<storage, read> instances: array<Instance>;
@group(0) @binding(3) var<storage, read> clusters: array<Cluster>;
@group(0) @binding(4) var<uniform> caps: Caps;
@group(0) @binding(5) var<uniform> movers: Movers;
${POSED}
fn outside(c: vec3f, r: f32) -> bool {
  for (var i = 0u; i < 6u; i++) {
    if (dot(view.planes[i].xyz, c) + view.planes[i].w < -r) { return true; }
  }
  return false;
}
`;

/** Every instance: on this part of the path? in view? then which level of detail? Writes runs of up to 64 clusters. */
export const CULL_INSTANCES = /* wgsl */ `
${HEAD}
@group(1) @binding(0) var<storage, read_write> chunks: array<vec4u>;
@group(1) @binding(1) var<storage, read_write> counters: array<atomic<u32>>;
/** How much of every instance is there, 0 to 1. The lens moves it on once a frame; the shadow maps go by it. */
@group(1) @binding(2) var<storage, read_write> there: array<f32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= caps.instances) { return; }
  let rest = instances[id.x];
  // Its last frame counts in full: one make of a thing ends at frame n, the next begins at n + 1, and the flight stops between.
  let at = view.tune.x;
  let last = rest.range >> 16u;
  let due = at >= f32(rest.range & 0xffffu) && (at < f32(last) + 1.0 || last == 65535u);
  var much = f32(due);
  if (caps.cut == 0u) {
    much = there[id.x];
    if (view.flags.x == 0u) { much = sat(much + select(-caps.dt, caps.dt, due) / select(select(${FADE_S}, ${FADE_BACK_S}, caps.back != 0u), ${FADE_SHADE_S}, (rest.flags & 4u) != 0u)); }
  }
  if (view.flags.x == 0u) { there[id.x] = much; }
  if (much <= 0.0) { return; }
  let inst = posed(rest);
  let must = view.flags.w & 0xffffu;
  let mustNot = view.flags.w >> 16u;
  if ((inst.flags & must) != must || (inst.flags & mustNot) != 0u) { return; }
  let mesh = meshes[inst.mesh];
  if (mesh.lods == 0u) { return; }
  let c = place(inst, mesh.sphere.xyz);
  let r = mesh.sphere.w * inst.scale;
  if (outside(c, r)) { return; }
  let dist = max(distance(view.lodEye.xyz, c) - r, 0.5);
  // A shadow map has pixels of its own size: detail finer than those is work for nothing.
  let px = min(view.lodEye.w / dist, view.tune.w) * inst.scale;
  if (r / inst.scale * 2.0 * px < view.tune.z) { return; }
  var pick = 0u;
  for (var i = 1u; i < mesh.lods; i++) {
    if (mesh.lod[i].error * px <= view.tune.y) { pick = i; }
  }
  let lod = mesh.lod[pick];
  let n = (lod.clusters + 63u) / 64u;
  let at0 = atomicAdd(&counters[C_CHUNKS], n);
  let who = id.x | (fadeByte(much, !due) << 24u);
  for (var i = 0u; i < n; i++) {
    if (at0 + i >= caps.chunks) { return; }
    chunks[at0 + i] = vec4u(who, lod.firstCluster + i * 64u, min(64u, lod.clusters - i * 64u), mesh.flags);
  }
}
`;

const CLUSTER_TEST = /* wgsl */ `
@group(1) @binding(0) var<storage, read> source: array<vec4u>;
@group(1) @binding(1) var<storage, read_write> counters: array<atomic<u32>>;
@group(1) @binding(2) var<storage, read_write> visible: array<Visible>;
@group(1) @binding(3) var<storage, read_write> rejected: array<vec4u>;
@group(1) @binding(4) var hiz: texture_2d<f32>;

/** Is this ball fully behind what the depth pyramid holds? v is the matching world-to-camera matrix. */
fn hidden(c: vec3f, r: f32, v: mat4x4f, p: vec2f) -> bool {
  let q = v * vec4f(c, 1.0);
  let z = -q.z;
  let near = view.forward.w;
  if (z < r + near) { return false; }
  let cr = vec3f(q.xy, z) * r;
  let czr2 = z * z - r * r;
  let vx = sqrt(q.x * q.x + czr2);
  let vy = sqrt(q.y * q.y + czr2);
  let lo = vec2f((vx * q.x - cr.z) / (vx * z + cr.x), (vy * q.y - cr.z) / (vy * z + cr.y)) * p;
  let hi = vec2f((vx * q.x + cr.z) / (vx * z - cr.x), (vy * q.y + cr.z) / (vy * z - cr.y)) * p;
  let a = sat3(vec3f(vec2f(lo.x, -hi.y) * 0.5 + 0.5, 0.0)).xy;
  let b = sat3(vec3f(vec2f(hi.x, -lo.y) * 0.5 + 0.5, 0.0)).xy;
  let base = vec2f(textureDimensions(hiz, 0));
  let span = (b - a) * base;
  let mip = min(u32(ceil(log2(max(max(span.x, span.y), 1.0)))), view.flags.z - 1u);
  let dim = textureDimensions(hiz, mip);
  let t0 = min(vec2u(a * vec2f(dim)), dim - 1u);
  let t1 = min(vec2u(b * vec2f(dim)), dim - 1u);
  let d = min(min(textureLoad(hiz, t0, mip).r, textureLoad(hiz, vec2u(t1.x, t0.y), mip).r),
              min(textureLoad(hiz, vec2u(t0.x, t1.y), mip).r, textureLoad(hiz, t1, mip).r));
  return near / (z - r) < d;
}
fn emit(instance: u32, cluster: u32, leaf: bool) {
  if (leaf) {
    let at = atomicAdd(&counters[C_LEAF], 1u);
    if (at < caps.visible) { visible[caps.visible + at] = Visible(instance, cluster); }
  } else {
    let at = atomicAdd(&counters[C_SOLID], 1u);
    if (at < caps.visible) { visible[at] = Visible(instance, cluster); }
  }
}
`;

/** Round one: every cluster of the picked levels, against the view and last frame's depth pyramid. */
export const CULL_CLUSTERS = /* wgsl */ `
${HEAD}
${CLUSTER_TEST}
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) i: u32) {
  let at = wg.y * ROW + wg.x;
  if (at >= min(atomicLoad(&counters[C_CHUNKS]), caps.chunks)) { return; }
  let run = source[at];
  if (i >= run.z) { return; }
  let id = run.y + i;
  let k = clusters[id];
  let inst = posed(instances[run.x & 0xffffffu]);
  let c = place(inst, k.center);
  let r = k.radius * inst.scale;
  if (outside(c, r)) { return; }
  let leaf = (run.w & 1u) != 0u;
  if ((run.w & 9u) == 0u) {
    let axis = normalize(turn(inst, unpack4x8snorm(k.cone).xyz));
    let cutoff = f32(k.counts >> 16u) / 65535.0 * 2.0 - 1.0;
    if (cutoff < 1.0) {
      if (view.flags.x == 1u) {
        if (dot(view.forward.xyz, axis) >= cutoff) { return; }
      } else {
        let d = c - view.eye.xyz;
        if (dot(d, axis) >= cutoff * length(d) + r) { return; }
      }
    }
  }
  if (view.flags.y != 0u && hidden(c, r, view.prevView, view.proj.zw)) {
    let slot = atomicAdd(&counters[C_REJECTED], 1u);
    if (slot < caps.hidden) { rejected[slot] = vec4u(run.x, id, u32(leaf), 0u); }
    return;
  }
  emit(run.x, id, leaf);
}
`;

/** Round two: what last frame's depth hid, against the depth just drawn. Nothing pops in late. */
export const CULL_REJECTED = /* wgsl */ `
${HEAD}
${CLUSTER_TEST}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= min(atomicLoad(&counters[C_REJECTED]), caps.hidden)) { return; }
  let job = source[g.x];
  let k = clusters[job.y];
  let inst = posed(instances[job.x & 0xffffffu]);
  if (hidden(place(inst, k.center), k.radius * inst.scale, view.view, view.proj.xy)) { return; }
  emit(job.x, job.y, job.z != 0u);
}
`;

/** Turns the counts into the arguments of the next indirect dispatches and draws. */
export const ARGS = /* wgsl */ `
${COUNTERS}
@group(0) @binding(0) var<storage, read_write> c: array<u32>;
@group(0) @binding(1) var<storage, read_write> a: array<u32>;
@group(0) @binding(2) var<uniform> caps: Caps;
fn dispatch(at: u32, n: u32) { a[at] = min(n, ROW); a[at + 1u] = (n + ROW - 1u) / ROW; a[at + 2u] = 1u; }
@compute @workgroup_size(1) fn chunks() {
  let n = min(c[C_CHUNKS], caps.chunks);
  dispatch(0u, n);
}
@compute @workgroup_size(1) fn triangles() {
  dispatch(4u, min(c[C_SOLID], caps.visible) - min(c[C_SOLID_FROM], caps.visible));
  dispatch(8u, min(c[C_LEAF], caps.visible) - min(c[C_LEAF_FROM], caps.visible));
}
@compute @workgroup_size(1) fn draws() {
  let leaves = caps.indices - caps.solid;
  let s = min(c[C_SOLID_IDX], caps.solid); let sf = min(c[C_SOLID_IDX_FROM], caps.solid);
  let l = min(c[C_LEAF_IDX], leaves); let lf = min(c[C_LEAF_IDX_FROM], leaves);
  a[16] = s - sf; a[17] = 1u; a[18] = sf; a[19] = 0u; a[20] = 0u;
  a[24] = l - lf; a[25] = 1u; a[26] = caps.solid + lf; a[27] = 0u; a[28] = 0u;
}
@compute @workgroup_size(1) fn second() {
  c[C_SOLID_FROM] = c[C_SOLID]; c[C_LEAF_FROM] = c[C_LEAF];
  c[C_SOLID_IDX_FROM] = c[C_SOLID_IDX]; c[C_LEAF_IDX_FROM] = c[C_LEAF_IDX];
  dispatch(12u, (min(c[C_REJECTED], caps.hidden) + 63u) / 64u);
}
`;

/** Every triangle of the visible clusters: drops the ones that face away or cover no pixel, writes the index buffer. */
export const CULL_TRIANGLES = /* wgsl */ `
${HEAD}
@group(1) @binding(0) var<storage, read> visible: array<Visible>;
@group(1) @binding(1) var<storage, read_write> counters: array<atomic<u32>>;
@group(1) @binding(2) var<storage, read_write> indices: array<u32>;
@group(1) @binding(3) var<storage, read> vertices: array<Vertex>;
@group(1) @binding(4) var<storage, read> tris: array<u32>;
override LEAF: bool = false;
var<workgroup> clip: array<vec4f, ${CLUSTER_VERTS}>;
var<workgroup> kept: array<u32, ${CLUSTER_TRIS}>;
var<workgroup> n: atomic<u32>;
var<workgroup> base: u32;
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) i: u32) {
  let slot = select(atomicLoad(&counters[C_SOLID_FROM]), caps.visible + atomicLoad(&counters[C_LEAF_FROM]), LEAF) + wg.y * ROW + wg.x;
  // The last row of groups is rarely full.
  let live = slot < select(min(atomicLoad(&counters[C_SOLID]), caps.visible), caps.visible + min(atomicLoad(&counters[C_LEAF]), caps.visible), LEAF);
  let job = visible[slot];
  let k = clusters[job.cluster];
  let inst = posed(instances[job.instance & 0xffffffu]);
  let mesh = meshes[inst.mesh];
  let both = (mesh.flags & 8u) != 0u;
  let nv = select(0u, k.counts & 0xffu, live);
  let nt = select(0u, (k.counts >> 8u) & 0xffu, live);
  if (!LEAF && i < nv) {
    clip[i] = view.viewProj * vec4f(place(inst, unpackPos(mesh, vertices[k.firstVertex + i])), 1.0);
  }
  workgroupBarrier();
  for (var t = i; t < nt; t += 64u) {
    let tri = tris[k.firstTri + t];
    // Where cloth is (MESH.cloth) only the vertex shader knows; its balls are large enough for wherever it blows.
    if (!LEAF && (mesh.flags & 16u) == 0u) {
      let a = clip[tri & 0xffu]; let b = clip[(tri >> 8u) & 0xffu]; let c = clip[(tri >> 16u) & 0xffu];
      // The sign of this determinant is the side we see, also for triangles that cross the lens.
      let facing = determinant(mat3x3f(a.xyw, b.xyw, c.xyw));
      if (!both && facing * view.jitter.w <= 0.0) { continue; }
      if (min(a.w, min(b.w, c.w)) > 0.0) {
        let pa = a.xy / a.w; let pb = b.xy / b.w; let pc = c.xy / c.w;
        let lo = min(pa, min(pb, pc)); let hi = max(pa, max(pb, pc));
        if (any(lo > vec2f(1.0)) || any(hi < vec2f(-1.0))) { continue; }
        let slo = (lo * 0.5 + 0.5) * view.size.xy; let shi = (hi * 0.5 + 0.5) * view.size.xy;
        // No pixel centre between the edges: nothing would be drawn.
        if (any(round(slo - 0.004) == round(shi + 0.004))) { continue; }
      }
    }
    kept[atomicAdd(&n, 1u)] = tri;
  }
  workgroupBarrier();
  if (i == 0u) {
    let count = atomicLoad(&n) * 3u;
    if (LEAF) { base = atomicAdd(&counters[C_LEAF_IDX], count); } else { base = atomicAdd(&counters[C_SOLID_IDX], count); }
  }
  let start = workgroupUniformLoad(&base);
  let count = atomicLoad(&n);
  if (start + count * 3u > select(caps.solid, caps.indices - caps.solid, LEAF)) { return; }
  let shift = select(0u, caps.solid, LEAF);
  for (var t = i; t < count; t += 64u) {
    let tri = kept[t];
    let at = shift + start + t * 3u;
    indices[at] = (slot << 7u) | (tri & 0xffu);
    indices[at + 1u] = (slot << 7u) | ((tri >> 8u) & 0xffu);
    indices[at + 2u] = (slot << 7u) | ((tri >> 16u) & 0xffu);
  }
}
`;

export const HIZ_FIRST = /* wgsl */ `
@group(0) @binding(0) var src: texture_depth_2d;
@group(0) @binding(1) var dst: texture_storage_2d<r32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let out = textureDimensions(dst);
  if (any(id.xy >= out)) { return; }
  // The pyramid is a power of two, so one texel can cover up to three depth pixels a side: keep the farthest of all.
  let size = textureDimensions(src);
  let a = id.xy * size / out;
  let b = max((id.xy + 1u) * size + out - 1u, vec2u(1u)) / out;
  var d = 1.0;
  for (var y = a.y; y < min(b.y, size.y); y++) { for (var x = a.x; x < min(b.x, size.x); x++) { d = min(d, textureLoad(src, vec2u(x, y), 0)); } }
  textureStore(dst, id.xy, vec4f(d, 0.0, 0.0, 0.0));
}
`;
export const HIZ_NEXT = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<r32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(dst))) { return; }
  let top = textureDimensions(src) - 1u;
  let p = id.xy * 2u;
  let d = min(min(textureLoad(src, min(p, top), 0).r, textureLoad(src, min(p + vec2u(1u, 0u), top), 0).r),
              min(textureLoad(src, min(p + vec2u(0u, 1u), top), 0).r, textureLoad(src, min(p + vec2u(1u, 1u), top), 0).r));
  textureStore(dst, id.xy, vec4f(d, 0.0, 0.0, 0.0));
}
`;
