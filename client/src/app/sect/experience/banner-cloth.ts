/**
 * Recover the coordinates of the unbent fan cloth for the embroidery. The
 * baked atlas has about 12 texels across the sun on a landing banner. At the
 * closest pass those texels can be larger than the rays. Store the warp,
 * weft, section pitch and dye index alongside the existing flutter weights.
 */
import { BufferAttribute } from "three";
import { ARENA_HANGS, BANNER_HANGS, inHang, type BannerHang } from "@/lib/sect/idle";

// props._banner_cloth_mesh: swing from U.rng(seed % 4, "banner", "fan").
// Colours in materials.BANNER_COLOURS order, including arena.py's seeded
// forty-colour draw (the same sequence supplies ARENA_HEIGHTS).
const swing = [0.700304, 0.837868, 0.82611, 0.845373];
const dyes = new Map<BannerHang, { drift: number; dye: number }>();
function register(hangs: readonly BannerHang[], colours: number[]) {
  hangs.forEach((h, i) => {
    const seed = hangs === BANNER_HANGS.gate && i >= 8 ? i % 2 : i % 4;
    dyes.set(h, { drift: 0.05 * h.length * swing[seed], dye: colours[i] });
  });
}
register(BANNER_HANGS.gate, [0, 0, 3, 3, 0, 0, 3, 3, 3, 3, 0, 0]);
register(BANNER_HANGS.mission, [0, 3]);
register(BANNER_HANGS.forge, [0, 7]);
register(ARENA_HANGS, [
  7, 5, 1, 4, 1, 3, 0, 5, 0, 4, 0, 3, 7, 1, 3, 1, 5, 1, 0, 6,
  4, 2, 3, 5, 7, 1, 4, 0, 1, 6, 5, 6, 2, 6, 1, 5, 1, 5, 4, 7,
]);

export function bannerCoordinates(world: Float32Array, hangs: readonly BannerHang[]) {
  const uv = new Int16Array(world.length / 3 * 4);
  for (let i = 0, j = 0; i < world.length; i += 3, j += 4) {
    const x = world[i], y = world[i + 1], z = world[i + 2];
    for (const h of hangs) {
      if (!inHang(h, x, y, z)) continue; // Pole, foot and brace retain the bake.
      const finish = dyes.get(h);
      if (!finish) continue;
      const { drift, dye } = finish;
      const u = (x - h.hook[0]) * h.out[0] + (z - h.hook[2]) * h.out[1];
      // Invert the vertical lift y/L = v - .01 v² before undoing the
      // horizontal swing. Displacement normal to the cloth drops out.
      const down = (h.hook[1] - y) / h.length;
      const v = 2 * down / (1 + Math.sqrt(1 - 0.04 * down));
      const pitch = ((h.length / h.width - 0.42) / 1.26 - 0.07) / 3;
      uv[j] = Math.round(((u - drift * v * v) / h.width) * 16384);
      uv[j + 1] = Math.round((v * h.length / h.width - 0.455) * 4096);
      uv[j + 2] = Math.round(pitch * 16384);
      uv[j + 3] = dye + 1;
      break;
    }
  }
  return new BufferAttribute(uv, 4);
}

export const EMBROIDERY_VERTEX = /* glsl */ `
  vSectBrocade = sectBrocade * vec4( 0.00006103515625, 0.000244140625, 0.00006103515625, 1.0 );
`;

// The crescent arcs, twelve rays and outer ring in props.sm_moon_shape
// and props.sm_sun_shape. Keep the hue of the spun gold on dark cloth,
// ink and vermilion on imperial gold and moon white. Applied before
// scene lighting, so shadowing and the hover glint still follow the cloth.
export const EMBROIDERY_FRAGMENT = /* glsl */ `
{
  vec2 p = vSectBrocade.xy;
  float s = max( 0.1, vSectBrocade.z );
  float id = floor( vSectBrocade.w + 0.5 );
  vec3 silk = id < 1.5 ? vec3( 0.32, 0.016, 0.011 ) :
              id < 2.5 ? vec3( 0.52, 0.228, 0.031 ) :
              id < 3.5 ? vec3( 0.026, 0.174, 0.104 ) :
              id < 4.5 ? vec3( 0.016, 0.101, 0.098 ) :
              id < 5.5 ? vec3( 0.016, 0.039, 0.115 ) :
              id < 6.5 ? vec3( 0.652, 0.598, 0.472 ) :
              id < 7.5 ? vec3( 0.129, 0.024, 0.058 ) : vec3( 0.016, 0.014, 0.017 );
  bool pale = id == 2.0 || id == 6.0;
  float aa = max( 0.0006, 0.53 * max( fwidth( p.x ), fwidth( p.y ) ) );
  float axial = abs( p.y - s * clamp( floor( p.y / s + 0.5 ), 0.0, 3.0 ) );
  float side = abs( p.x ) - 0.424;
  float band = max( side, 0.035 - axial );
  band = min( band, min( 0.498 - abs( p.x ), 3.0 * s + 0.036 - p.y ) );
  if ( p.y < -0.034 ) band = abs( p.x ) - ( 0.325 + 0.76 * p.y );
  float piping = smoothstep( -aa, aa, band );
  float braid = smoothstep( -aa, aa, 0.006 - abs( band - 0.016 ) );
  float stitch = smoothstep( -aa, aa, 0.005 - abs( band + 0.019 ) );

  float r = max( 0.01, min( 0.3172, 0.366 * ( s - 0.07 ) ) );
  vec2 q = vec2( p.x, 0.5 * s - p.y ) / r;
  float lr = length( q ), feather = aa / r;
  float ring = 1.0 - smoothstep( -feather, feather, abs( lr - 1.04 ) - 0.039 );
  float moon = max( length( q + vec2( 0.0, 0.10 ) ) - 0.86,
                    0.74 - length( q - vec2( 0.0, 0.24 ) ) );
  moon = 1.0 - smoothstep( -feather, feather, moon );
  vec2 d = q - vec2( 0.0, 0.14 );
  float tooth = abs( fract( atan( d.y, d.x + 0.00001 ) * 1.909859 + 0.5 ) - 0.5 );
  float rays = max( 0.0, 1.0 - 4.0 * tooth ) * ( 1.0 - smoothstep( 0.07, 0.20, feather ) );
  float sun = 1.0 - smoothstep( -feather, feather, length( d ) - 0.34 - 0.22 * rays );

  float fold = sin( p.x * 14.0 + 0.94 * sin( 5.3 * p.y + id ) ) +
               0.45 * sin( p.x * 26.1 + 2.4 * p.y + id );
  vec3 gold = vec3( 0.584, 0.328, 0.099 ) * ( 0.82 + 0.27 * fold );
  vec3 edge = pale ? vec3( 0.029, 0.021, 0.019 ) : gold;
  vec3 thread = mix( silk, edge, clamp( 0.79 * piping + 0.53 * stitch - 0.35 * braid, 0.0, 1.0 ) );
  thread = mix( thread, edge, ring );
  thread = mix( thread, pale ? edge : vec3( 0.786, 0.68, 0.49 ), moon );
  thread = mix( thread, pale ? vec3( 0.364, 0.018, 0.011 ) : gold * 1.55, sun );
  // Sidelight in the folds. Fade fine threads over their pixel footprint.
  float weave = 0.041 * sin( 238.0 * p.x + 103.0 * p.y ) * ( 1.0 - smoothstep( 0.003, 0.009, aa ) );
  float light = 0.81 + 0.125 * fold + weave + 0.28 * min( diffuseColor.r + diffuseColor.g, 0.89 );
  float weight = step( 0.5, id ) * ( 1.0 - smoothstep( 0.047, 0.13, aa ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, thread * light, weight );
}
`;
