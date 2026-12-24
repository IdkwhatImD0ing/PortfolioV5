import { SCREEN_HEAD } from "./light";
import { BREATH_FASTEST, touchWgsl } from "./touch";

/**
 * The pointer's breath, laid out once a picture on a small map a little larger than what one sees: how far it bends what is
 * rooted there, and how far it carries what floats. A crown of ten thousand corners then looks it up once a corner instead of
 * going through every stretch of the pointer's way. Only laid out while there is a stretch (env.touched.x).
 */
export const BREATH_MAP = { size: [192, 112] as const, larger: 1.25 };

export const BREATH = /* wgsl */ `
${SCREEN_HEAD}
${touchWgsl("env")}
/** Across and up on the picture: the swing, and the same a quarter of a beat later. */
@group(0) @binding(2) var dstSwing: texture_storage_2d<rgba16float, write>;
/** Across and up: metres off its way. */
@group(0) @binding(3) var dstDrift: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(textureDimensions(dstSwing));
  let q = (uv * 2.0 - 1.0) * vec2f(${BREATH_MAP.larger}, -${BREATH_MAP.larger}) / view.proj.xy;
  let ray = normalize(env.handRight.xyz * q.x + env.handUp.xyz * q.y + view.forward.xyz);
  var swing = vec4f(0.0); var drift = vec2f(0.0);
  for (var i = 0; i < i32(env.touched.x); i++) {
    // As on something a good way off; what is near feels less of it (handOn).
    let v = touchAt(i, env.breathEye[i].xyz + ray * 24.0, env.clock.x);
    if (v.w <= 0.0) { continue; }
    let on = vec2f(dot(v.xyz, env.handRight.xyz), dot(v.xyz, env.handUp.xyz)); let a = SWING_BEAT * v.w;
    swing += vec4f(on * sin(a), on * cos(a)) * swingLeft(v.w);
    drift += on * driftOf(v.w);
  }
  // It ends softly at its borders.
  let rim = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x) * smoothstep(0.0, 0.06, uv.y) * smoothstep(1.0, 0.94, uv.y);
  textureStore(dstSwing, id.xy, swing * rim);
  textureStore(dstDrift, id.xy, vec4f(drift * rim, 0.0, 0.0));
}
`;

/** Reads the map. Needs touchWgsl of the same uniform. */
export const breathWgsl = (of: string) => /* wgsl */ `
/** Where p lies on the map (0 to 1), and how much of the breath it feels there: what is at hand moves slower under the same pointer. */
fn handOn(p: vec3f, map: mat4x4f) -> vec3f {
  let c = map * vec4f(p, 1.0);
  if (c.w < 0.05) { return vec3f(0.0); }
  return vec3f(c.xy / c.w * vec2f(0.5, -0.5) + 0.5, min(c.w * ${(1.3 / BREATH_FASTEST).toFixed(3)}, 1.0));
}
fn handWay(v: vec2f) -> vec3f { return ${of}.handRight.xyz * v.x + ${of}.handUp.xyz * v.y; }
`;
