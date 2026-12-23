/**
 * One wind for the whole sect. Gusts are fronts that travel with it over the land: grass bends, then the banner behind it
 * lifts, then the petals behind that are carried off. Everything that the wind moves asks here, so it all agrees.
 */

/** Metres a second at which a gust runs over the land. */
export const GUST_SPEED = 7.5;

/** Needs COMMON (valueNoise). `wind`: the env's or Air's wind: direction xz, strength, seconds. */
export const WIND = /* wgsl */ `
/** Unit vector of the way it blows. */
fn windWay(wind: vec4f) -> vec2f { return normalize(wind.xy + vec2f(1e-5, 0.0)); }
/** How hard it blows at a place (world xz) at a time, around 1: 0.25 in a lull, 1.7 at the head of a gust. */
fn gustAt(p: vec2f, t: f32, way: vec2f) -> f32 {
  let along = dot(p, way) - ${GUST_SPEED.toFixed(1)} * t; let across = dot(p, vec2f(-way.y, way.x));
  let front = valueNoise(vec3f(along / 62.0, across / 110.0, 3.7 + t * 0.013));
  let puff = valueNoise(vec3f(along / 19.0, across / 34.0, 11.3 + t * 0.05));
  return 0.25 + 1.45 * smoothstep(0.30, 0.86, front * 0.68 + puff * 0.32);
}
`;

const fract = (v: number) => v - Math.floor(v);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** COMMON's valueNoise, for the page's side. Not to the last digit: sines of large numbers differ from card to card. */
export function valueNoise(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [ux, uy, uz] = [x - ix, y - iy, z - iz].map((f) => f * f * (3 - 2 * f));
  const n = ix + iy * 57 + iz * 113;
  const h = (k: number) => fract(Math.sin((n + k) * 0.0174533) * 43758.5453);
  const a = mix(mix(h(0), h(1), ux), mix(h(57), h(58), ux), uy);
  const b = mix(mix(h(113), h(114), ux), mix(h(170), h(171), ux), uy);
  return mix(a, b, uz);
}
/** gustAt on the page's side. */
export function gustAt(x: number, z: number, t: number, way: readonly [number, number]): number {
  const along = x * way[0] + z * way[1] - GUST_SPEED * t;
  const across = -x * way[1] + z * way[0];
  const front = valueNoise(along / 62, across / 110, 3.7 + t * 0.013);
  const puff = valueNoise(along / 19, across / 34, 11.3 + t * 0.05);
  const v = Math.max(0, Math.min(1, (front * 0.68 + puff * 0.32 - 0.3) / 0.56));
  return 0.25 + 1.45 * v * v * (3 - 2 * v);
}
