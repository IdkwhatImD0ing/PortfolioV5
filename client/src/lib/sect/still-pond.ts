import { glslFloat } from "./glsl";
import { WIND_GLSL, WIND_PERIOD } from "./wind";

// Metres from the Still Pond's centre, resampled every 1/64 turn from the outer
// ring of mirror.pond.basin divided by its 1.12 construction offset. Both GLBs
// share the profile. The infill, shoreline absorption and bed use the same edge.
export const BANK = {
  x: -96.15,
  z: -181.14,
  radii: [
    15.49, 15.26, 14.81, 14.38, 14.05, 13.78, 13.48, 13.12,
    12.95, 12.89, 12.92, 13.05, 13.16, 13.34, 13.65, 13.86,
    14.08, 14.34, 14.64, 14.98, 15.18, 15.54, 15.84, 15.95,
    15.94, 15.83, 15.97, 16.17, 15.93, 15.61, 15.55, 15.25,
    14.78, 14.54, 14.16, 13.65, 13.33, 13.12, 13, 12.98,
    13.01, 13.11, 13.18, 13.13, 13.03, 12.97, 12.92, 12.84,
    13, 13.29, 13.64, 13.92, 14.38, 14.91, 15.17, 15.35,
    15.68, 16.11, 16.25, 16.09, 15.8, 15.79, 15.77, 15.52,
  ],
} as const;

export function bankRadius(a: number): number {
  const n = BANK.radii.length;
  const t = (a * n) / (Math.PI * 2);
  const i = Math.floor(t);
  const j = ((i % n) + n) % n;
  return BANK.radii[j] + (BANK.radii[(j + 1) % n] - BANK.radii[j]) * (t - i);
}

// The framed camera at stop 217 sees the ring centre reflected at
// (-92.27, -184.49). Land just inside its western rim, clear of the lotus pads.
export const BLOSSOM_DROP = { x: -94.45, z: -185.05, period: WIND_PERIOD, contact: 6.4 };
const f = glslFloat;

// Shared by the blossom crown, the petal vertices and the water's two paths.
export const POND_EVENT = /* glsl */ `
${WIND_GLSL}
float pondAge( float time ) {
  return mod( time, ${f(BLOSSOM_DROP.period)} ) - ${f(BLOSSOM_DROP.contact)};
}
vec2 pondLanding( float time ) {
  float gust = floor( time / ${f(BLOSSOM_DROP.period)} );
  return vec2( ${f(BLOSSOM_DROP.x)}, ${f(BLOSSOM_DROP.z)} ) +
    vec2( 1.8 * sin( gust * 2.38 ), 1.6 * sin( gust * 1.93 ) );
}
`;

// An analytic local height field. Evaluate the radial derivative of
// h = A exp(-q² / w²) cos(k q) rather than storing a framebuffer or advancing
// a grid at display rate. The footprint expands and loses energy as it travels.
// Two independently timed contacts can superpose. The zero-clock pose is calm.
export const POND_FIELD = /* glsl */ `
${POND_EVENT}
uniform vec3 uPondTap;
uniform float uBankRadius[ ${BANK.radii.length} ];
uniform sampler2D tPondSoil;

float pondShore( vec2 wp ) {
  vec2 p = wp - vec2( ${f(BANK.x)}, ${f(BANK.z)} );
  float a = fract( atan( p.y, p.x + 1e-6 ) * 0.15915494 ) * 64.0;
  int i = int( a ) & 63;
  return mix( uBankRadius[i], uBankRadius[(i + 1) & 63], fract( a ) ) - length( p );
}

vec2 pondImpact( vec2 delta, float t, float scale ) {
  if ( t <= 0.0 || t >= 5.5 ) return vec2( 0.0 );
  float radius = length( delta );
  float q = radius - t * 1.26;
  float w = 0.52 + t * 0.22;
  float d = q / w;
  float k = 7.2 - 0.37 * t;
  float damping = smoothstep( 0.0, 0.12, t ) * ( 1.0 - smoothstep( 3.0, 5.5, t ) ) / ( 1.0 + 0.86 * t );
  float slope = exp( -d*d ) * ( -k * sin( k*q ) - 2.0 * d / w * cos( k*q ) );
  return delta / max( radius, 0.06 ) * ( scale * damping * slope );
}

// A shallow sand and pebble shelf seen through the same normal as the sky.
// The bake already represents the deep return. Only trace the additional
// refracted path near the rim, with absorption along the path through water.
vec3 pondBed( vec3 deep, vec2 wp, vec3 v, vec3 n, float shore, float pixel ) {
  float shoal = 1.0 - smoothstep( 0.55, 5.0, shore );
  vec3 tint = vec3( 0.003, 0.013, 0.012 );
  if ( shoal < 0.001 ) return deep + tint;
  vec3 ray = refract( v, n, 0.7502 );
  float path = clamp( 0.11 + 0.32 * shore, 0.08, 1.38 ) / max( -ray.y, 0.45 );
  vec2 p = wp + ray.xz * path;
  float lod = max( 0.0, log2( max( pixel * 65.0, 1.0 ) ) );
  float sand = textureLod( tPondSoil, p * 0.36, lod ).r;
  float grit = textureLod( tPondSoil, p * 0.87, lod + 1.0 ).r;
  float mottling = textureLod( tPondSoil, p * 0.062, max( lod - 2.0, 0.0 ) ).r;
  vec3 bed = mix( vec3( 0.033, 0.049, 0.025 ), vec3( 0.24, 0.184, 0.10 ),
    smoothstep( 0.27, 0.76, 0.54 * sand + 0.46 * mottling ) );
  bed *= 0.38 + 1.12 * grit;
  vec3 transmission = exp( -vec3( 1.81, 0.89, 0.69 ) * path );
  return mix( deep + tint, bed, transmission * shoal * smoothstep( -0.12, 0.57, shore ) );
}
`;
