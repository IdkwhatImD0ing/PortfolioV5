import { SCREEN_HEAD } from "../light";
import { touchWgsl } from "../touch";

/**
 * Where the visitor's hand has been in the sea of cloud: the pointer draws a furrow, a tap sinks a hollow. Cloud is slow, so
 * these stretches live longer than the breath that bends a tree, in a list of their own. They are laid out once a picture as
 * a map of how far the top of the sea has sunk, and everything that asks for that top (topAt in clouds.ts) sees it. While
 * nobody touches the cloud nothing is laid out and nothing asks (env.touched.z).
 *
 * The map is the picture itself, laid on a level plane at the height of the sea where the hand is (env.touched.w) and a little
 * larger than what one sees. A hand is as wide on the picture near and far, so it has as many cells everywhere.
 */
export const FURROWS = 24;
/** Seconds until the cloud has closed again. */
export const FURROW_S = 5.5;
/** The map: cells across and down, and how much larger than the picture it is. */
export const DENT_MAP = { size: [320, 192] as const, larger: 1.25 };
export const FURROW_ROW = 12;

/** Where a place of the world (x, z) lies on that map, 0 to 1 both ways; outside of it nothing is dented. */
export const DENT_AT = /* wgsl */ `
fn dentUv(p: vec2f) -> vec2f {
  let c = view.stillViewProj * vec4f(p.x, env.touched.w, p.y, 1.0);
  if (c.w < 0.05) { return vec2f(-1.0); }
  return c.xy / c.w * vec2f(0.5, -0.5) / ${DENT_MAP.larger} + 0.5;
}
`;

export const DENTS = /* wgsl */ `
${SCREEN_HEAD}
${touchWgsl("env")}
${DENT_AT}
/**
 * begin, end: a stretch of the pointer's way over the sea (x, z). when: its two seconds; half the furrow's width and its depth, metres.
 * look: which way the eye looked there (x, z), how much longer the hand's shadow is that way: from low down a round hollow
 * would be a line.
 */
struct Furrow { begin: vec2f, end: vec2f, when: vec4f, look: vec4f }
struct Job { count: vec4f, rows: array<Furrow, ${FURROWS}> }
@group(0) @binding(2) var<uniform> job: Job;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
fn squashed(v: vec2f, look: vec4f) -> vec2f { return v - look.xy * dot(v, look.xy) * (1.0 - 1.0 / look.z); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dst));
  // The ray through this cell, down (or up) to the plane.
  let q0 = (uv * 2.0 - 1.0) * vec2f(${DENT_MAP.larger}, -${DENT_MAP.larger}) / view.proj.xy;
  let ray = vec3f(view.view[0].x, view.view[1].x, view.view[2].x) * q0.x + vec3f(view.view[0].y, view.view[1].y, view.view[2].y) * q0.y + view.forward.xyz;
  let far0 = (env.touched.w - view.eye.y) / select(ray.y, -1e-6, abs(ray.y) < 1e-6);
  if (far0 < 0.0 || far0 > 6000.0) { textureStore(dst, id.xy, vec4f(0.0)); return; }
  let p = view.eye.xz + ray.xz * far0;
  let t = env.clock.x;
  // Metres the top has sunk, how steep the cloud may stand around here, and how far its lumps are carried along (x, z).
  var low = 0.0; var steep = 0.0; var along = vec2f(0.0);
  for (var i = 0; i < i32(job.count.x); i++) {
    let row = job.rows[i]; let wide = row.when.z;
    let way = squashed(row.end - row.begin, row.look); let long = max(length(way), 1e-3); let dir = way / long;
    let q = squashed(p - row.begin, row.look); let x = dot(q, dir); let off = q - dir * x;
    if (dot(off, off) > sq(wide * 4.5) || x < -wide * 4.5 || x > long + wide * 4.5) { continue; }
    let age = t - mix(row.when.x, row.when.y, clamp(x / long, 0.0, 1.0));
    if (age <= 0.0 || age >= ${FURROW_S.toFixed(1)}) { continue; }
    // It opens at once and widens as it fills from the sides.
    let r = wide * (1.0 + 0.09 * age); let s = length(off) / r;
    let share = smoothstep(-1.6, 1.6, x / r) - smoothstep(-1.6, 1.6, (x - long) / r);
    let left = 1.0 - smoothstep(0.9, ${FURROW_S.toFixed(1)}, age);
    low += row.when.w * share * exp(-1.1 * s * s) * smoothstep(0.0, 0.32, age) * left;
    // What was pushed out of it heaps up beside it a moment later and rolls outwards.
    let roll = 1.45 + 0.28 * age;
    low -= 0.5 * row.when.w * share * exp(-4.0 * sq(s - roll)) * smoothstep(0.08, 0.7, age) * left;
    steep = max(steep, 0.55 * smoothstep(4.4, 3.0, max(s, max(-x, x - long) / r)));
    let went = row.end - row.begin; let side = p - row.begin - went * (dot(p - row.begin, went) / max(dot(went, went), 1e-3));
    along += (went / max(length(went), 1e-3) * 0.9 + side / max(length(side), wide * 0.3) * 0.5 * s) * exp(-0.9 * s * s) * share * wide * 0.8 * smoothstep(0.0, 1.0, age) * left;
  }
  for (var i = 0; i < i32(env.touched.y); i++) {
    if (env.tapKind[i] != TAP_CLOUD) { continue; }
    let age = t - env.taps[i].w; let far = distance(env.taps[i].xyz, view.eye.xyz);
    let wide = clamp(far * 0.075, 9.0, 70.0); let deep = clamp(wide * 0.55, 6.0, 26.0);
    let d = p - env.taps[i].xz; let s = length(d) / wide;
    if (age <= 0.0 || s > 7.0) { continue; }
    low += deep * exp(-1.2 * s * s) * smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(1.0, 5.5, age));
    // Its rim runs outwards as a ring does on water, and a fainter one after it.
    let out0 = 0.9 + 0.95 * age; let out1 = out0 - 1.5;
    let gone = 1.0 - smoothstep(3.0, 6.6, age);
    low -= deep * 0.5 * exp(-5.0 * sq(s - out0)) * smoothstep(0.1, 0.7, age) * exp(-0.35 * age) * gone;
    low -= deep * 0.28 * exp(-5.0 * sq(s - out1)) * smoothstep(1.4, 2.4, age) * exp(-0.35 * age) * gone;
    steep = max(steep, 0.55 * smoothstep(7.0, 5.0, s));
    along += d / max(length(d), 1.0) * s * exp(-0.8 * s * s) * wide * 0.5 * smoothstep(0.0, 0.9, age) * (1.0 - smoothstep(1.0, 6.5, age));
  }
  // It ends softly at the borders of the map.
  let rim = smoothstep(0.0, 0.05, uv.x) * smoothstep(1.0, 0.95, uv.x) * smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.y) * smoothstep(6000.0, 3000.0, far0);
  textureStore(dst, id.xy, vec4f(low * rim, steep * rim, along * rim));
}
`;
