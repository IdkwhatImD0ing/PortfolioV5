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
  float upperPine = smoothstep(22., 27., p.z) * smoothstep(17., 24., abs(p.x)) * smoothstep(28., 40., p.y);
  foliage = max(foliage, upperPine * smoothstep(-.02, .12, hue.x) * smoothstep(.0, .19, hue.y));
  if ( abs( p.x ) < 20.0 && abs( p.z - 12.0 ) < 5.0 && p.y >= 40.0 ) foliage = 0.0;
`;

// Thin the hard shell principally along grazing faces. Mip filtering fills
// the gaps with the local mean density before a leaf goes subpixel.
const CRAFT_EDGE = /* glsl */ `
  vec3 n = cross( dFdx( p ), dFdy( p ) );
  float facing = abs( dot( n, normalize( cameraPosition - p ) ) ) * inversesqrt( max( dot( n, n ), 1e-18 ) );
  float edge = 1.0 - smoothstep( 0.05, 0.65, facing );
  float close = 1.0 - smoothstep( 93.0, 206.0, length( cameraPosition - p ) );
  // The gate pines carry separate shoots in addition to the closed tufts.
  // Let the shoots carry the silhouette. Open spaces between the larger
  // sprays without cutting the brown bark or the protected gate fittings.
  float farBank = smoothstep(-68., -60., p.z) * (1. - smoothstep(-12., -8., p.z)) * smoothstep(28., 33., abs(p.x));
  float outerTips = max(smoothstep(20., 25., p.z), farBank) * close;
  vec2 twigUv = ( p.xy + p.z * vec2( -0.78, 0.32 ) ) / mix(3.14, 2.19, upperPine);
  // Stretch the same tile along the trunk, reserving the finely divided
  // shoots for green areas. No additional texture fetch on the fittings.
  float bark = smoothstep(24., 29., p.z) * smoothstep(.02, .21, -hue.x);
  vec2 grooves = vec2((p.x + .62 * p.z + .34 * p.y) * .56, p.y * .153 - p.x * .064);
  twigUv = mix(twigUv, grooves, step(.01, bark));
  vec4 twig = texture2D( tVegShoots, twigUv );
  c *= mix(vec3(1.), vec3(.96, .93, .89) * (.53 + 1.13 * twig.r), bark);
  float canopy = foliage * outerTips;
  spray.g = mix( spray.g, min( spray.g, twig.g + 0.036 ), 0.62 * canopy );
  spray.r = mix( spray.r, twig.r, 0.59 * canopy );
  if ( spray.g < foliage * ( 0.41 + 0.14 * edge + close * ( 0.205 + 0.04 * edge + .08 * upperPine ) + 0.112 * outerTips ) ) discard;
  // The two sides of a thin needle fan share light. Compress the sunniest
  // faces and return a little skylight to the quantized green shadows.
  vec3 through = c * vec3( 0.86, 0.94, 1.0 ) / ( 1.0 + 2.3 * texel.g ) + vec3( 0.004, 0.008, 0.006 );
  through += vec3( 0.014, 0.016, 0.004 ) * edge * canopy * twig.r;
  c = mix( c, through, foliage );
`;

// The sun-facing sides of the library's reddish stems were almost as
// bright as the red lacquer. Retain warm notes between the bark fissures.
const PINE_BARK = /* glsl */ `
  if (abs(p.z + 765.) < 48. && abs(p.x - 125.) < 48.) {
    float warm = smoothstep(.09, .38, (texel.r - texel.g) / max(texel.r, 1e-4))
      * smoothstep(.0, .26, (texel.g - texel.b) / max(texel.g, 1e-4));
    float furrow = smoothstep(.21, .63, spray.r);
    c = mix(c, c * vec3(.27, .51, .63) * (.51 + .68 * furrow), warm);
  }
`;

export function nearLeavesGlsl(craft: boolean): string {
  return /* glsl */ `
uniform sampler2D tVegShoots;
vec3 sectNearLeaves( vec3 c, vec3 texel, vec3 p ) {
  ${craft ? CRAFT_MASK : "float foliage = sectLeaf( texel ) * smoothstep( 0.07, 0.35, ( texel.g - texel.b ) / max( texel.g, 1e-4 ) );"}
  vec2 a = ( p.xz + p.y * vec2( 0.36, 1.03 ) ) / ${craft ? "10.5" : "6.2"};
  vec2 b = ( p.zy + p.x * vec2( -0.42, 0.74 ) ) / ${craft ? "7.25" : "4.3"};
  vec4 spray = mix( texture2D( tVegShoots, a, -0.65 ), texture2D( tVegShoots, b, -0.65 ), 0.30 );
  ${craft ? CRAFT_EDGE : PINE_BARK}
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
