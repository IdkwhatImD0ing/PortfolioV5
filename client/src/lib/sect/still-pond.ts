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
/** Grid centred on BANK, with at least a metre of dry apron in every direction. */
export const POND_GRID = { width: 288, height: 256, samples: 8, rate: 28, range: 0.008 } as const;
const drift = { x: 1.8, z: 1.6, phaseX: 2.38, phaseZ: 1.93 };

export function pondLanding(gust: number) {
  return {
    x: BLOSSOM_DROP.x + drift.x * Math.sin(gust * drift.phaseX),
    z: BLOSSOM_DROP.z + drift.z * Math.sin(gust * drift.phaseZ),
  };
}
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
    vec2( ${f(drift.x)} * sin( gust * ${f(drift.phaseX)} ), ${f(drift.z)} * sin( gust * ${f(drift.phaseZ)} ) );
}
`;

// Both the water and its sloping basin darken the same strip at the shoreline.
const RADIUS_UNIFORM = `uniform float uBankRadius[ ${BANK.radii.length} ];`;
const SHORE = /* glsl */ `float pondShore( vec2 wp ) {
  vec2 p = wp - vec2( ${f(BANK.x)}, ${f(BANK.z)} );
  float a = fract( atan( p.y, p.x + 1e-6 ) * 0.15915494 ) * 64.0;
  int i = int( a ) & 63;
  return mix( uBankRadius[i], uBankRadius[(i + 1) & 63], fract( a ) ) - length( p );
}`;
export const POND_SHORE = `${RADIUS_UNIFORM}\n${SHORE}`;

// High and Medium share a bounded field. Low retains the travelling radial
// derivatives for the drop and tap without allocating a simulation.
export const POND_FIELD = /* glsl */ `
${POND_EVENT}
uniform vec3 uPondTap;
${RADIUS_UNIFORM}
uniform sampler2D tPondSoil;
uniform sampler2D tPondWaves;
uniform float uPondPhase;
const vec2 pondStep = vec2( 1.0 / ${f(POND_GRID.width)}, 1.0 / ${f(POND_GRID.height)} );

vec2 pondUv( vec2 wp ) {
  return ( wp - vec2( ${f(BANK.x)}, ${f(BANK.z)} ) ) * pondStep * ${f(POND_GRID.samples)} + 0.5;
}

${SHORE}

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

vec2 pondDisturbance( vec2 wp, float time ) {
  vec2 g = vec2( 0.0 );
  if ( uPondPhase < 0.0 ) {
    g = pondImpact( wp - pondLanding( time ), pondAge( time ), 0.0049 );
    g += pondImpact( wp - uPondTap.xy, time - uPondTap.z, 0.0078 );
  } else {
    vec2 uv = pondUv( wp );
    vec4 r = textureLod( tPondWaves, uv + vec2( pondStep.x, 0.0 ), 0.0 );
    vec4 l = textureLod( tPondWaves, uv - vec2( pondStep.x, 0.0 ), 0.0 );
    vec4 b = textureLod( tPondWaves, uv + vec2( 0.0, pondStep.y ), 0.0 );
    vec4 t = textureLod( tPondWaves, uv - vec2( 0.0, pondStep.y ), 0.0 );
    g = mix( vec2( r.x - l.x, b.x - t.x ), vec2( r.y - l.y, b.y - t.y ), uPondPhase );
    g *= ${f(0.5 * POND_GRID.samples * 255 / 127 * POND_GRID.range)};
    // Capillary rise around a pier or stone. Its edge leans into the water.
    float lip = 1.0 - smoothstep( 0.09, 0.50, ( r.a + l.a + b.a + t.a ) * 0.5 );
    g = g * 1.88 - 0.070 * lip * vec2( r.a - l.a, b.a - t.a );
  }
  return g;
}

// The wind roughens long, shifting lanes of water between sheltered
// patches. Short waves run across the lanes as a gust passes.
vec2 pondWind( vec2 wp, float time, float gust ) {
  vec2 p = wp - vec2( ${f(BANK.x)}, ${f(BANK.z)} );
  vec2 drift = vec2( 0.055, -0.21 ) * time;
  float lane = textureLod( tPondSoil, ( p + drift ) * vec2( 0.038, 0.021 ), 1.4 ).r;
  float chop = textureLod( tPondSoil, ( p - drift * 0.83 ) * vec2( 0.043, 0.115 ), 1.1 ).r;
  float speed = 0.76 + 0.77 * lane;
  vec2 q = p + vec2( 1.02 * lane, 0.35 * chop - lane * 0.62 );
  vec2 g = vec2( 0.94, 0.34 ) * cos( dot( q, vec2( 0.94, 0.34 ) ) * 2.6 - time * 1.1 );
  g += vec2( -0.42, 0.91 ) * cos( dot( q, vec2( -0.42, 0.91 ) ) * 3.9 - time * 1.4 ) * 0.7;
  g += vec2( 0.17, -0.98 ) * cos( dot( q, vec2( 0.17, -0.98 ) ) * 6.1 - time * 1.9 ) * 0.45;
  g += vec2( -0.83, -0.56 ) * cos( dot( q, vec2( -0.83, -0.56 ) ) * 7.7 + time * 1.6 ) * 0.35;
  float shortWave = cos( 13.1 * q.y - 3.17 * q.x - time * 4.3 + 4.7 * chop );
  // Short crossing waves catch the sky in the exposed lanes. Keep quiet
  // pockets between them so parts of the distant inscription read cleanly.
  float rough = smoothstep( 0.39, 0.68, 0.44 * lane + 0.56 * chop );
  float glint = cos( 18.4 * q.y + 6.7 * q.x - time * 5.6 - 6.2 * lane );
  g += vec2( -0.23, 0.97 ) * shortWave * ( 0.81 * rough + 0.57 * gust );
  g += vec2( 0.34, 0.94 ) * glint * ( 0.56 * rough + 0.18 * gust );
  return g * ( 0.41 + 1.47 * rough + 0.79 * gust ) * speed;
}

// First component is water depth. The second measures free water from
// the nearest stone, post, island wall or bank, up to two metres.
vec2 pondShelf( vec2 wp, float shore ) {
  if ( uPondPhase < 0.0 ) return vec2( clamp( 0.10 + 0.32 * shore, 0.08, 1.38 ), shore );
  return textureLod( tPondWaves, pondUv( wp ), 0.0 ).ba * vec2( 1.5, 2.0 );
}

// Water-polished gravel, shaded by the slope of each individual stone.
// Suppress the small stones when they approach the footprint of a pixel.
float pondGravel( vec2 p, float pixel ) {
  if ( pixel > 0.24 ) return 1.0;
  vec2 g = p * vec2( 3.9, 4.6 ) + 0.24 * sin( p.yx * 4.1 );
  vec2 cell = floor( g ), h = fract( g );
  float grain = 0.0;
  for ( int y = 0; y < 2; y++ ) {
    for ( int x = 0; x < 2; x++ ) {
      vec2 corner = vec2( float( x ), float( y ) );
      vec3 a = fract( ( cell + corner ).xyx * vec3( 0.1031, 0.1030, 0.0973 ) );
      a += dot( a, a.yzx + 33.33 );
      vec3 r = fract( ( a.xxy + a.yzz ) * a.zyx );
      vec2 v = ( h - corner + ( r.xy - 0.5 ) * 0.47 ) / ( 0.25 + 0.35 * r.z );
      float disc = 1.0 - smoothstep( 0.24, 1.08, dot( v, v ) );
      grain = max( grain, disc * ( 0.77 + r.z * 0.85 - 0.68 * v.x ) );
    }
  }
  return mix( 0.50 + grain, 1.0, smoothstep( 0.04, 0.24, pixel ) );
}

// A shallow sand and pebble shelf seen through the same normal as the sky.
// The bake already represents the deep return. Only trace the additional
// refracted path near the rim, with absorption along the path through water.
vec3 pondBed( vec3 deep, vec2 wp, vec3 v, vec3 n, vec2 shelf, float pixel ) {
  float shoal = 1.0 - smoothstep( 0.22, 1.43, shelf.x );
  vec3 back = deep * vec3( 0.65, 0.86, 0.76 ) + vec3( 0.001, 0.032, 0.021 );
  if ( shoal < 0.001 ) return back;
  vec3 ray = refract( v, n, 0.7502 );
  float path = shelf.x / max( -ray.y, 0.45 );
  vec2 p = wp + ray.xz * path;
  float lod = max( 0.0, log2( max( pixel * 65.0, 1.0 ) ) );
  float sand = textureLod( tPondSoil, p * 0.36, lod ).r;
  float grit = textureLod( tPondSoil, p * 0.87, lod + 1.0 ).r;
  float mottling = textureLod( tPondSoil, p * 0.062, max( lod - 2.0, 0.0 ) ).r;
  vec3 bed = mix( vec3( 0.033, 0.050, 0.025 ), vec3( 0.22, 0.162, 0.075 ),
    smoothstep( 0.27, 0.76, 0.54 * sand + 0.46 * mottling ) );
  bed *= ( 0.38 + 1.12 * grit ) * pondGravel( p, pixel );
  vec3 transmission = exp( -vec3( 1.67, 0.79, 0.65 ) * path );
  float shadow = smoothstep( -0.09, 0.61, shelf.y );
  return mix( back, bed, transmission * shoal ) * ( 0.24 + shadow * 0.76 );
}
`;
