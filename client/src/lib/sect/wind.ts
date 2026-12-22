/** The gust passes the blossom tree, travels along the pond and down the
 * canyon. Callers can lag the shared clock slightly for different inertia. */
export const WIND_PERIOD = 12.8;
export const WIND_GLSL = /* glsl */ `
float sectGust(vec3 p, float time) {
  vec2 offset = p.xz - vec2(-90., -221.);
  float phase = mod(time - dot(offset, vec2(-.1, 1.)) / 8.25, ${WIND_PERIOD});
  return smoothstep(.1, 1., phase) * (1. - smoothstep(1., 2.7, phase));
}
`;
