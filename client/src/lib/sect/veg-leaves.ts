/**
 * A repeating layer of overlapping leafy shoots for the instanced crowns. One
 * 128 px tile, generated on first use. R = light through the leaves, G = edge
 * coverage, B and A = tilt of the individual leaf in the projection plane.
 * Rasterize past the borders and wrap each texel so the mip chain tiles too.
 */
export const SHOOT_SIZE = 128;

// Near foliage shares its atlas and material with opaque wood. Test the original
// texel, before the grade can warm greens or tint the shaded side of a trunk.
// Two oblique planes keep the shoots continuous across the flat baked triangles.
// The vertex-baked pines share a draw with the carved gate fittings. Cycles
// boosts green transmission on the needles. Exclude the paifang itself too
// (craft_gate.py, local origin at 0,40,12) so even sunlit jade stays solid.
const CRAFT_MASK = /* glsl */ `
  vec2 hue = ( texel.gg - texel.rb ) / max( texel.g, 1e-4 );
  float foliage = smoothstep( 0.04, 0.29, hue.x ) * smoothstep( 0.13, 0.39, hue.y );
  if ( abs( p.x ) < 20.0 && abs( p.z - 12.0 ) < 5.0 && p.y >= 40.0 ) foliage = 0.0;
`;

// Thin the hard shell principally along grazing faces. Mip filtering fills
// the gaps with the local mean density before a leaf goes subpixel.
const CRAFT_EDGE = /* glsl */ `
  vec3 n = cross( dFdx( p ), dFdy( p ) );
  float facing = abs( dot( n, normalize( cameraPosition - p ) ) ) * inversesqrt( max( dot( n, n ), 1e-18 ) );
  float edge = 1.0 - smoothstep( 0.05, 0.65, facing );
  float close = 1.0 - smoothstep( 74.0, 178.0, length( cameraPosition - p ) );
  if ( spray.g < foliage * ( 0.41 + 0.14 * edge + close * ( 0.205 + 0.04 * edge ) ) ) discard;
  // The two sides of a thin needle fan share light. Compress the sunniest
  // faces and return a little skylight to the quantized green shadows.
  vec3 through = c * vec3( 0.84, 0.92, 1.0 ) / ( 1.0 + 2.3 * texel.g ) + vec3( 0.003, 0.006, 0.005 );
  c = mix( c, through, foliage );
`;

export function nearLeavesGlsl(craft: boolean): string {
  return /* glsl */ `
uniform sampler2D tVegShoots;
vec3 sectNearLeaves( vec3 c, vec3 texel, vec3 p ) {
  ${craft ? CRAFT_MASK : "float foliage = sectLeaf( texel ) * smoothstep( 0.07, 0.35, ( texel.g - texel.b ) / max( texel.g, 1e-4 ) );"}
  vec2 a = ( p.xz + p.y * vec2( 0.36, 1.03 ) ) / ${craft ? "10.5" : "6.2"};
  vec2 b = ( p.zy + p.x * vec2( -0.42, 0.74 ) ) / ${craft ? "7.25" : "4.3"};
  vec4 spray = mix( texture2D( tVegShoots, a, -0.65 ), texture2D( tVegShoots, b, -0.65 ), 0.30 );
  ${craft ? CRAFT_EDGE : ""}
  float fold = dot( spray.ba - 0.5, vec2( 0.39, -0.24 ) );
  float light = clamp( 1.0 + ${craft ? "3.24" : "2.14"} * ( spray.r - 0.389 ) + fold, ${craft ? "0.30" : "0.54"}, 1.84 );
  vec3 tips = mix( vec3( 0.91, 0.98, 1.10 ), vec3( 1.12, 1.035, 0.86 ), smoothstep( 0.65, 1.45, light ) );
  return c * mix( vec3( 1.0 ), tips * light, foliage );
}
`;
}

export function shootTile(): Uint8Array {
  const n = SHOOT_SIZE;
  const pixels = new Uint8Array(n * n * 4);
  let seed = 0x3d6be9f1;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // A dark, receding layer in the spaces between branches.
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 46;
    pixels[i + 1] = 23;
    pixels[i + 2] = pixels[i + 3] = 128;
  }
  function blade(x: number, y: number, angle: number, length: number, width: number, light: number, stem = false) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const endX = x + length * c, endY = y + length * s;
    const right = Math.ceil(Math.max(x, endX) + width), top = Math.ceil(Math.max(y, endY) + width);
    const left = Math.floor(Math.min(x, endX) - width), bottom = Math.floor(Math.min(y, endY) - width);
    for (let j = bottom; j < top; j++) {
      for (let i = left; i < right; i++) {
        const a = i + 0.5 - x, b = j + 0.5 - y;
        const t = (a * c + b * s) / length;
        const v = (b * c - a * s) / width;
        // Pointed leaf with a fold along its midrib, or a tapering stem.
        if (t < 0 || t > 1 || Math.abs(v) > (stem ? 1 - t * 0.6 : 4 * t * (1 - t))) continue;
        const k = (((j & (n - 1)) * n) + (i & (n - 1))) * 4;
        const tilt = stem ? 0 : v > 0 ? 85 : -85;
        pixels[k] = light * (0.77 + t * 0.32) + tilt * 0.14;
        pixels[k + 1] = stem ? 191 : 199 + t * 55;
        pixels[k + 2] = 128 + c * 28 - s * tilt;
        pixels[k + 3] = 128 + s * 28 + c * tilt;
      }
    }
  }
  for (let i = 0; i < 68; i++) {
    const x = random() * n, y = random() * n;
    const angle = random() * Math.PI * 2;
    const length = 12 + random() * 19;
    const light = 86 + random() * 88;
    blade(x, y, angle, length, 1.05, 57, true);
    for (let j = 0; j < 10; j++) {
      const t = j * 0.104;
      const a = angle + (j % 2 ? 1 : -1) * (1.19 - 0.54 * t + random() * 0.41);
      const u = x + length * t * Math.cos(angle), v = y + length * t * Math.sin(angle);
      blade(u, v, a, 5 + random() * 6, 1.35 + random() * 1.6, light + 36 * t);
    }
    blade(x + length * Math.cos(angle), y + length * Math.sin(angle), angle, 8, 1.8, light + 39);
  }
  return pixels;
}
