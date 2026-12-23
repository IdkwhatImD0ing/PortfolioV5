/// <reference types="@webgpu/types" />
import { defineUniforms } from "../gpu/uniforms";
import { MAX_MOVERS } from "../scene/movers";

/**
 * How the geometry lies in GPU memory. The offline packer (scripts/stage/pack.mjs) writes exactly these
 * records, so loading is a copy.
 *
 * mesh -> levels of detail -> clusters of up to 64 vertices and 96 triangles. A mesh is placed by
 * instances. One compute pass picks each instance's level by its error in pixels, throws away every
 * cluster that is outside the view, faces away or is hidden, and writes an index buffer of what is left.
 * So the CPU issues two draws per view however much there is to see.
 */
export const VERTEX_BYTES = 24;
export const LIGHT_BYTES = 8;
export const CLUSTER_BYTES = 32;
export const MESH_BYTES = 176;
export const INSTANCE_BYTES = 80;
export const MAX_LODS = 6;
export const CLUSTER_VERTS = 64;
export const CLUSTER_TRIS = 96;

/** Mesh flags. */
export const MESH = {
  /** Two-sided, alpha-tested, moved by wind. Drawn by the leaf pipeline. */
  leaf: 1,
  /** Has its own baked light per vertex (else it reads the probe volume). */
  lit: 2,
  /** Wind bends it (masks.w is how much). */
  wind: 4,
  /** Cloth and other thin things: seen from both sides. */
  twoSided: 8,
  /**
   * Laid flat: where a vertex lies on a cloth that is worked out in the wind (scene/cloths.ts). windHeight and windStiff are
   * the cloth's width and length then, pad0 is 1 + its kind (0: it is only sewn on), pad1 the width of its free end as a
   * part of the tied one, and vertices with masks.w = 0 stay put.
   */
  cloth: 16,
  /** A link of a chain that shivers when the sword it holds is struck (scene/joins.ts, wgsl/answers.ts). */
  chain: 32,
} as const;

/** Instance flags. From bit 8 up: 1 + the number of the cloth it is, or is sewn on. */
export const INSTANCE = { castShadow: 1, hidden: 2, shadowOnly: 4, inMirror: 8 } as const;

/** Everything a pass needs to know about where it is looking from. One per camera, cascade or mirror. */
export const VIEW_FIELDS = {
  /** This frame, with the temporal pass's sub-pixel shift. */
  viewProj: "mat4x4f",
  invViewProj: "mat4x4f",
  /** The same without the shift, now and one frame ago. */
  stillViewProj: "mat4x4f",
  prevViewProj: "mat4x4f",
  view: "mat4x4f",
  prevView: "mat4x4f",
  planes: "array<vec4f,6>",
  eye: "vec4f",
  /** where the eye was a frame ago */
  eyeBefore: "vec4f",
  size: "vec4f",
  lodEye: "vec4f",
  forward: "vec4f",
  jitter: "vec4f",
  /** kind (0 lens, 1 parallel), occlusion on, hi-z mips, instance flags that must be set */
  flags: "vec4u",
  /** path position (camera frame), lod threshold in px, smallest thing in px, most px a metre counts for (a shadow map's own detail) */
  tune: "vec4f",
  /** x and y scale of the projection, now and one frame ago */
  proj: "vec4f",
} as const;
export const viewBlock = () => defineUniforms("View", VIEW_FIELDS);
export const VIEW_STRIDE = 768;

export const GEO_STRUCTS = /* wgsl */ `
${viewBlock().wgsl}
struct Vertex { a: u32, b: u32, n: u32, uv: u32, masks: u32, tint: u32 }
struct Cluster { center: vec3f, radius: f32, cone: u32, firstVertex: u32, firstTri: u32, counts: u32 }
struct Lod { firstCluster: u32, clusters: u32, error: f32, pad: f32 }
struct Mesh {
  origin: vec3f, step: f32,
  sphere: vec4f,
  uvMin: vec2f, uvStep: vec2f,
  lods: u32, flags: u32, firstVertex: u32, firstLight: u32,
  windHeight: f32, windStiff: f32, pad0: f32, pad1: f32,
  lod: array<Lod, ${MAX_LODS}>,
}
struct Instance {
  m0: vec4f, m1: vec4f, m2: vec4f,
  mesh: u32, flags: u32, tint: u32, range: u32,
  phase: f32, scale: f32, wet: f32,
  /** 1 + its mover (scene/movers.ts), 0 for all that stands still */
  mover: f32,
}
/** instance: its number in the low 24 bits, how far it has faded in or out in the high eight (FADED) */
struct Visible { instance: u32, cluster: u32 }
fn place(i: Instance, p: vec3f) -> vec3f { let v = vec4f(p, 1.0); return vec3f(dot(i.m0, v), dot(i.m1, v), dot(i.m2, v)); }
fn turn(i: Instance, n: vec3f) -> vec3f { return vec3f(dot(i.m0.xyz, n), dot(i.m1.xyz, n), dot(i.m2.xyz, n)); }
/** Rows of the movers' table: where they are now, then where they were a frame ago. */
struct Movers { rows: array<mat3x4f, ${MAX_MOVERS * 2}> }
fn carried(i: Instance, m: mat3x4f) -> Instance {
  var o = i;
  o.m0 = m[0].x * i.m0 + m[0].y * i.m1 + m[0].z * i.m2 + vec4f(0.0, 0.0, 0.0, m[0].w);
  o.m1 = m[1].x * i.m0 + m[1].y * i.m1 + m[1].z * i.m2 + vec4f(0.0, 0.0, 0.0, m[1].w);
  o.m2 = m[2].x * i.m0 + m[2].y * i.m1 + m[2].z * i.m2 + vec4f(0.0, 0.0, 0.0, m[2].w);
  return o;
}
fn unpackPos(m: Mesh, v: Vertex) -> vec3f {
  return m.origin + m.step * vec3f(f32(v.a & 0xffffu), f32(v.a >> 16u), f32(v.b & 0xffffu));
}
fn unpackNormal(v: Vertex) -> vec3f { return octDecode(vec2f(f32(v.n & 0xfffu), f32((v.n >> 12u) & 0xfffu)) / 4095.0); }
`;

/**
 * Things come and go by fading, never at a blow. What is on its way is let through pixel by pixel, by the same throw of the
 * dice for the one that comes and the one that goes: where a new make takes over from an old one, each pixel has one of the
 * two and never both or none. The temporal pass makes a smooth change of it. The byte: 0 whole, else how much of it is
 * there (1 to 127) and, in the top bit, whether it is leaving.
 */
export const FADE_S = 0.9;
/** On the way back: the frames where things come and go are chosen for the way there, and backwards a mountain would stand half in the air. */
export const FADE_BACK_S = 0.22;
/** What only throws a shadow turns a whole hillside dark: slower, like a cloud before the sun. */
export const FADE_SHADE_S = 2.6;
export const FADED = /* wgsl */ `
fn fadeByte(there: f32, leaving: bool) -> u32 {
  if (there >= 1.0) { return 0u; }
  let k = clamp(u32(round((select(there, 1.0 - there, leaving)) * 128.0)), 1u, 127u);
  return select(k, (128u - k) | 128u, leaving);
}
/** Is this pixel (or this texel of a shadow map) one of those the thing has not taken yet, or has given up already? */
fn faded(clip: vec2f, byte: u32, frame: u32) -> bool {
  if (byte == 0u) { return false; }
  let dice = ign(clip.yx + 41.0, frame);
  let part = f32(byte & 127u) / 128.0;
  return select(dice >= part, dice < 1.0 - part, (byte & 128u) != 0u);
}
`;

/** `posed`: an instance where it is now. For shaders that have bound `movers`. */
export const POSED = /* wgsl */ `
fn posed(i: Instance) -> Instance { if (i.mover < 0.5) { return i; } return carried(i, movers.rows[u32(i.mover) - 1u]); }
fn posedBefore(i: Instance) -> Instance { if (i.mover < 0.5) { return i; } return carried(i, movers.rows[${MAX_MOVERS - 1}u + u32(i.mover)]); }
`;
