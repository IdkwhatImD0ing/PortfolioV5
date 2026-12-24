/** The square of world the cloud maps cover, metres. Beyond it the sea is open and made on the fly. */
export const CLOUD_BOX = { x: -1612, z: -2524, size: 3072 } as const;

/**
 * Read by the surface lighting too: does the sun reach p past far rock (x) and through the cloud (y)? z is x for light
 * that has already bounced about, w is x with the wide edge a far mountain's shadow has on something as soft as cloud.
 */
export const SUN_LOOKUP = /* wgsl */ `
fn sunReach(tex: texture_2d<f32>, s: sampler, p: vec3f) -> vec4f {
  let uv = (p.xz - vec2f(${CLOUD_BOX.x}.0, ${CLOUD_BOX.z}.0)) / ${CLOUD_BOX.size}.0;
  if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { return vec4f(1.0); }
  let h = textureSampleLevel(tex, s, uv, 0.0).rg;
  // A low sun crosses many metres of cloud for each metre one stands below its top.
  let slant = 0.032 / max(env.sunDir.y, 0.07);
  return vec4f(smoothstep(-2.5, 2.5, p.y - h.x), exp(-max(h.y - p.y, 0.0) * slant), smoothstep(-34.0, 4.0, p.y - h.x), smoothstep(-20.0, 13.0, p.y - h.x));
}
`;
