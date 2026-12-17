/**
 * Only the library's original timber, paper and lamp atlas primitives. The
 * baked light includes the 4 kW sources inside three floors. Recover the
 * shadow of the wide skirts over that fill and keep the bookcases visible.
 * The octagonal frame and storey heights match arch.pagoda, in metres.
 */
export const PAGODA_SHADE = /* glsl */ `
{
  vec3 q = vSectWorld - vec3( 132.129305, 165.0, -768.629464 );
  if ( q.y > 1.7 && q.y < 40.0 && dot( q.xz, q.xz ) < 100.0 ) {
    vec2 front = vec2( -0.8911631, 0.4536830 );
    vec2 uv = vec2( dot( q.xz, front.yx * vec2( 1.0, -1.0 ) ), dot( q.xz, front ) );
    vec2 a = abs( uv );
    // Fold the eight faces onto one bay. 'r' measures from the centre to
    // the plane of the wall, 'x' from the centre of the door or window.
    float diag = ( a.x + a.y ) * 0.70710678;
    float r = max( max( a.x, a.y ), diag );
    float x = r == diag ? abs( a.x - a.y ) * 0.70710678 : min( a.x, a.y );
    float k = clamp( floor( ( q.y - 2.35 ) / 5.5 ), 0.0, 6.0 );
    float h = q.y - ( 1.75 + k * 5.5 + step( 0.5, k ) * 0.6 );
    float ap = 6.46716 - k * 0.420365;
    float depth = r - ap;
    float lintel = k < 0.5 ? 3.24 : k > 5.5 ? 2.84 : 2.637 + k * 0.054;
    if ( depth < 1.27 && h < lintel + 1.37 ) {
      // The hood rises at both corners. The cantilever protects the upper
      // plaster, while rails projecting past it see more sky and low sun.
      float corner = smoothstep( 0.16, 0.415, x / ap );
      float cutoff = 0.50 * lintel + 0.46 * corner + 0.83 * depth + 0.09 * q.x;
      float shade = smoothstep( cutoff - 0.45, cutoff + 0.34, h );
      float facing = smoothstep( -0.7, 0.5, q.x / ap );
      float exterior = mix( 0.59, 0.32, facing ) * ( 1.0 - 0.68 * shade );
      exterior *= 0.70 + 0.30 * smoothstep( -0.11, 0.37, h );
      float balcony = smoothstep( 0.49, 1.08, depth );
      vec3 lit = outgoingLight;
      vec3 wood = lit * mix( exterior, 0.64, balcony );
      wood += vec3( 0.047, 0.068, 0.081 ) * wood.r;
      float door = step( 0.98 * r, uv.y );
      float hw = ( 1.295 - k * 0.0905 ) * ( 1.0 + door * 0.107 );
      float sill = ( 1.0 - door ) * ( lintel - 0.15 ) * 0.22;
      float top = ( lintel - 0.15 ) * ( 0.84 - door * 0.02 );
      float box = max( x - hw, max( sill - h, h - top ) );
      float pane = 1.0 - smoothstep( -0.025, 0.045, box );
      pane *= 1.0 - smoothstep( 0.04, 0.24, depth );
      float core = 1.0 - smoothstep( -1.35, -0.20, depth );
      float hot = 0.29 + 0.71 * exp( -1.7 * ( x*x + ( h-1.2 )*( h-1.2 ) ) );
      // Light falls off to the reveals. Paper on the four closed floors is
      // translucent, the dark timber lattice on its face stays opaque.
      float transmission = smoothstep( 0.055, 0.37, lit.g );
      vec3 glow = vec3( 1.0, 0.453, 0.131 ) * hot * transmission;
      vec3 paper = lit * vec3( 0.47, 0.34, 0.28 ) + glow * 0.46;
      vec3 interior = lit * vec3( 0.325, 0.21, 0.155 ) * ( 0.85 + 0.36 * hot );
      outgoingLight = mix( wood, paper, pane );
      outgoingLight = mix( outgoingLight, interior, core );
      // A hint of indirect light on the reveals and the underside of the head.
      outgoingLight += vec3( 0.058, 0.018, 0.003 ) * ( 1.0 - balcony )
        * ( 1.0 - smoothstep( 0.0, 0.41, abs( box ) ) ) * ( 1.0 - core );
    }
  }
}
`;
