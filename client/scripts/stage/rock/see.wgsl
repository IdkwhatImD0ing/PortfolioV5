// Which triangles can be seen from a place: draw their numbers, then tick off every number that shows.
struct Eye { m: mat4x4f, size: u32, first: u32, spare0: u32, spare1: u32 }
@group(0) @binding(0) var<uniform> eye: Eye;
@group(0) @binding(1) var<storage, read> pos: array<f32>;
@group(0) @binding(2) var<storage, read> index: array<u32>;
struct Out { @builtin(position) at: vec4f, @location(0) @interpolate(flat, either) id: u32 }
@vertex fn vs(@builtin(vertex_index) i: u32) -> Out {
  let v = index[i] * 3u;
  return Out(eye.m * vec4f(pos[v], pos[v + 1u], pos[v + 2u], 1.0), i / 3u + 1u);
}
@fragment fn fs(o: Out) -> @location(0) u32 { return o.id; }

@group(0) @binding(3) var picture: texture_2d<u32>;
@group(0) @binding(4) var<storage, read_write> seen: array<atomic<u32>>;
@compute @workgroup_size(8, 8) fn tick(@builtin(global_invocation_id) id: vec3u) {
  let t = textureLoad(picture, id.xy, 0).x;
  if (t > 0u) { atomicOr(&seen[(t - 1u) >> 5u], 1u << ((t - 1u) & 31u)); }
}
