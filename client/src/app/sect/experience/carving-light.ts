/**
 * Small, fixed groups of carved surfaces sharing mixed colour atlases. Scope
 * by hotspot and primitive so the gilding, cords and luminous calligraphy
 * retain their original materials. All dimensions refer to sect/areas/*.py
 * and sect/lib/props.py. Evaluate before fog, in the scene's linear colour.
 */
const face = /* glsl */ `
  vec3 facet = cross( dFdx( vSectWorld ), dFdy( vSectWorld ) );
  facet *= inversesqrt( max( dot( facet, facet ), 1e-30 ) );
  vec3 eye = normalize( cameraPosition - vSectWorld );
  float viewCos = clamp( dot( facet, eye ), 0.0, 1.0 );
  float grazing = pow( 1.0 - viewCos, 4.0 );
  vec3 sun = vec3( -0.94397, 0.12187, 0.30671 );
  float skim = max( 0.0, dot( sun, facet ) );
`;

// The jade's fibrous grain follows the stone through the bevels. Preserve
// the low-frequency colour of the bake, roll off the fine ridges according
// to their projected footprint and let the warm rim show on thin sections.
const mineral = /* glsl */ `
  vec2 g = vec2( u + h * 0.71, h - u * 0.34 );
  float warp = sin( 3.7 * g.x + 1.73 * g.y ) + 0.64 * sin( 2.3 * g.y - 5.1 * g.x );
  float field = sin( 6.7 * g.x + warp ) + 0.73 * sin( 8.17 * g.y + warp * 1.62 )
    + 0.35 * sin( 22.8 * g.x + 4.7 * g.y + 4.6 * warp );
  float footprint = max( fwidth( u ), fwidth( h ) );
  float vein = ( 1.0 - smoothstep( 0.03, 0.27 + 4.1 * footprint, abs( field + 0.73 ) ) )
    * ( 1.0 - smoothstep( 0.02, 0.105, footprint ) );
  float cloud = 0.5 + field * 0.21;
  vec3 skyReflect = reflect( -eye, facet );
  float gloss = ( 0.037 + 0.32 * grazing ) * ( 0.28 + 0.72 * smoothstep( -0.12, 0.31, skyReflect.y ) );
  gloss += 0.26 * pow( clamp( dot( skyReflect, sun ), 0.0, 1.0 ), 39.0 );
`;

// Keep the original pale ink view for the two diagnostic switches.
// On Low the existing mineral field replaces the detailed chart and
// four local probes. The stone and the raised faces retain their colour.
const paleTablet = typeof window !== "undefined" && /[?&](?:jade|registry)=0\b/.test(window.location?.search ?? "");
const tablet = /* glsl */ `
{
  ${face}
  vec3 p = vSectWorld - vec3( -150.0, 140.0, -625.0 );
  float u = dot( p.xz, vec2( 0.772726, -0.634739 ) );
  float d = dot( p.xz, vec2( 0.634739, 0.772726 ) );
  float upper = step( 4.45, p.y );
  float h = p.y - mix( 2.84, 5.75, upper );
  float x = mod( u + ( 1.0 - upper ) * 2.9, 5.8 ) - 2.9;
  float edge = min( 2.6 - abs( x ), 1.10 - abs( h ) );
  ${mineral}
  ${paleTablet ? /* glsl */ `
  // Ink and cinnabar relief stand 40 mm proud of the jade. The two
  // suspension cords continue past its top. Leave both alone.
  float panel = step( 0.0, edge + 0.005 ) * ( 1.0 - smoothstep( 30.375, 30.395, d ) );
  float inlay = exp( -12.0 * abs( edge - 0.178 ) );
  vec3 jade = outgoingLight * vec3( 0.69, 0.904, 0.828 ) * ( 0.77 + 0.26 * cloud - 0.175 * vein );
  jade += vec3( 0.058, 0.116, 0.089 ) * ( 0.53 + 0.53 * cloud );
  jade += vec3( 0.74, 0.84, 0.92 ) * gloss;
  jade += vec3( 0.31, 0.157, 0.044 ) * inlay;
  jade += vec3( 0.20, 0.16, 0.095 ) * skim * exp( -7.8 * max( 0.0, edge ) );
  outgoingLight = mix( outgoingLight, jade, panel );
  ` : /* glsl */ `
  if ( edge > -.011 ) {
    float day = 1.075 - .126 * upper - .097 * h - .006 * u;
    if ( d > 30.373 ) {
      float centre = upper > .5 ? ( u < -5.8 ? 1.352 : ( u > 5.8 ? .695 : 1.304 ) ) : ( u > 2.9 ? .993 : 1.304 );
      vec2 seal = vec2( x + centre, h + .446 ) / .168;
      float facing = smoothstep( .23, .91, dot( facet, vec3( .634739, .0, .772726 ) ) );
      vec3 leaf = mix( vec3( .927, .442, .115 ), vec3( 1.16, .874, .469 ), smoothstep( .042, .543, h ) );
      if ( h < -.209 ) leaf = vec3( .946, .795, .479 );
      if ( dot( seal, seal ) < 1.42 ) leaf = vec3( .639, .066, .014 ) * ( .93 + .49 * seal.y );
      outgoingLight = leaf * ( .711 + .104 * cloud + gloss ) * ( .143 + .857 * facing ) * day;
    } else {
      vec3 ground = vec3( .006, .034, .026 ) + outgoingLight * vec3( .014, .061, .039 );
      vec3 jade = ground * ( .65 + .71 * cloud + .563 * vein );
      jade += vec3( .021, .133, .085 ) * exp( -10.8 * abs( edge - .237 ) );
      outgoingLight = ( jade + vec3( .675, .772, .81 ) * gloss ) * day;
    }
  }
  `}
}
`;

const slips = /* glsl */ `
{
  ${face}
  vec3 p = vSectWorld - vec3( -125.0, 218.0, -1045.0 );
  float u = dot( p.xz, vec2( 0.73279349, -0.6804511 ) ) + 10.0;
  float depth = dot( p.xz, vec2( 0.6804511, 0.73279349 ) ) - 4.0;
  float h = p.y;
  ${mineral}
  // Resolve the actual bowed 33-slip bundle about its centre of curvature.
  // Each slip has a half width of 293 mm and a thickness of 107 mm.
  float a = atan( u, 35.255 - depth );
  float row = a * 51.999536;
  float across = ( fract( row + 0.5 ) - 0.5 ) * 0.678;
  float margin = min( 0.2933 - abs( across ), 4.50 - abs( h ) );
  float unrolled = smoothstep( -11.09, -10.98, u );
  float thin = exp( -16.0 * max( margin, 0.0 ) ) * unrolled;
  thin *= 1.0 - smoothstep( 0.061, 0.19, footprint );
  // Backlit edge weighted to the western end. Darken stone just under
  // the woven silk and the two rails. The gold text is a separate draw.
  float binding = exp( -12.0 * abs( abs( h ) - 2.88 ) );
  float rail = exp( -3.8 * abs( 4.50 - abs( h ) ) );
  float thickness = ( 0.49 + 0.21 * cloud + 0.073 * sin( 47.59 * floor( row + 0.5 ) ) ) * unrolled;
  float mineralContrast = mix( 0.65, 1.0, unrolled );
  vec3 jade = outgoingLight * vec3( 0.48, 0.73, 0.78 ) * ( 0.915 + mineralContrast * ( 0.51 * ( cloud - 0.5 ) - 0.24 * vein ) );
  jade += vec3( 0.057, 0.117, 0.101 ) * thickness;
  jade += vec3( 0.68, 0.81, 0.88 ) * gloss;
  float sunSide = 1.0 - 0.48 * smoothstep( -0.12, 0.18, across );
  jade += vec3( 0.38, 0.33, 0.147 ) * thin * sunSide * ( 1.04 - 0.021 * u );
  jade *= 1.0 - 0.38 * binding - 0.49 * rail;
  outgoingLight = jade;
}
`;

const stele = /* glsl */ `
{
  ${face}
  // The key-fret, incisions and the backs of the dragons are actual
  // geometry. Use their outward faces to catch the grazing key across
  // the old bake's softened edges. Leave the engraved strokes emissive.
  vec3 p = vSectWorld - vec3( 5.0, 185.5, -905.0 );
  float row = dot( p.xz, vec2( 0.65079137, 0.75925660 ) );
  float ground = row < -11.0 ? 1.60 : 0.0;
  float dry = smoothstep( 0.02, 1.39, p.y - ground );
  float height = 0.66 + 0.34 * dry;
  float crown = smoothstep( 0.0, 0.91, facet.y );
  float west = pow( skim, 2.0 );
  float path = 0.49 * sin( p.x * 2.3 + p.z * 1.13 ) + 0.29 * sin( p.z * 5.3 - p.x * 2.71 );
  float mottle = 0.74 + 0.17 * path + 0.09 * sin( 7.36 * p.y + 5.67 * path );
  vec3 graphite = outgoingLight * vec3( 0.91, 1.079, 1.21 );
  graphite += vec3( 0.025, 0.036, 0.045 ) * ( 0.81 + 0.31 * crown ) * mottle;
  graphite += vec3( 0.19, 0.111, 0.053 ) * west * mottle;
  graphite += vec3( 0.083, 0.081, 0.073 ) * grazing * ( 0.49 + 0.51 * west );
  outgoingLight = graphite * height;
}
`;

// Both blades, including the gold collars and the bevels of each hilt, are
// in one metal primitive. Undo the 12 degree turn into the path. Dimensions
// here and the shape of the curved fuller are from gate._jian_section and
// gate._dao_section. Use the real sky and the reflection ray's intersection
// with the terrace, gate and trees. The reflected edges blur with distance.
const weaponFrame = /* glsl */ `
  float side = sign( vSectWorld.x );
  vec2 centre = vec2( 16.0 * side, 22.0 );
  vec2 offset = vSectWorld.xz - centre;
  float u = dot( offset, vec2( 0.9781476, side * 0.2079117 ) );
  float z = dot( offset, vec2( -side * 0.2079117, 0.9781476 ) );
  float h = vSectWorld.y - 40.0;
`;

const blades = /* glsl */ `
{
  ${face}
  ${weaponFrame}
  float x = abs( u );
  float brushed = sin( u * 77.5 + h * 1.4 + 0.9 * sin( h * 3.5 ) );
  brushed *= 1.0 - smoothstep( 0.012, 0.066, fwidth( u ) );
  float t = clamp( ( h - 2.35 ) / 8.90, 0.0, 1.0 );
  float dist = 0.52 + 0.16 * pow( t, 0.80 ) - x;
  // Half-thickness is 5 cm at the saber's hone line.
  float polish = side < 0.0 ? 1.0 - smoothstep( 0.114, 0.142, dist ) :
    step( 0.0, u ) * ( 1.0 - smoothstep( 0.046, 0.054, abs( z ) ) );
  float hilt = step( 11.08, h );
  if ( side < 0.0 && x > .79 ) hilt = max( hilt, step( 10.82, h ) );
  if ( side > 0.0 ) hilt = max( hilt, step( 10.30, h ) * step( 0.22, abs( z ) ) );
  float gold = max( hilt, 1.0 - step( 2.23, h ) );
  float s = clamp( ( 11.40 - h ) / 9.05, 0.0, 1.0 );
  float groove = 1.0 - smoothstep( 0.057, 0.112, abs( u + 0.44 + 0.18 * s * s ) );
  // Around the dragon each engraved character splits the same steel flat
  // into hundreds of long thin triangles. Recover a common tangent plane
  // from the matching section, preserving the actual fuller and hone.
  vec3 localNormal = vec3( side < 0.0 ? sign( u ) * ( 0.299 - 0.037 * t ) :
                           ( 0.141 - 0.078 * s ), -0.012, sign( z ) );
  float flatSide = ( 1.0 - hilt ) * step( 2.83, h ) * ( 1.0 - polish );
  if ( side > 0.0 ) flatSide *= ( 1.0 - groove ) * smoothstep( -0.615, -0.55, u );
  if ( side < 0.0 && h > 14.44 && x < 0.61 ) {
    localNormal = vec3( u, h - 15.0, z * 2.6 );
    flatSide = 0.79;
  }
  vec3 loft = vec3( 0.9781476 * localNormal.x - side * 0.2079117 * localNormal.z, localNormal.y,
                     side * 0.2079117 * localNormal.x + 0.9781476 * localNormal.z );
  vec3 n = mix( facet, loft, flatSide );
  n *= inversesqrt( max( dot( n, n ), 1e-24 ) );
  vec3 refl = reflect( -eye, n );
  float rough = clamp( mix( 0.37, 0.19, polish ) + 0.056 * brushed + 0.07 * gold, 0.13, 0.58 );
  vec3 env = sectEnvSky( refl, rough );
  float pavement = 1.0 - smoothstep( -0.22, 0.024, refl.y );
  vec2 ground = vSectWorld.xz + refl.xz * h / max( 0.08, -refl.y );
  float court = ( 1.0 - smoothstep( 17.0, 24.0, abs( ground.x ) ) )
    * ( 1.0 - smoothstep( 18.0, 29.0, abs( ground.y - 19.0 ) ) );
  env = mix( env, vec3( 0.30, 0.248, 0.171 ), court * pavement );
  // Behind the guard, the six red posts interrupt the far ridgeline.
  float gateDist = ( vSectWorld.z - 12.0 ) / max( -refl.z, 0.04 );
  vec2 gatePoint = vec2( abs( vSectWorld.x + gateDist * refl.x ), h + gateDist * refl.y );
  vec3 dx = abs( vec3( gatePoint.x ) - vec3( 6.704, 11.206, 14.898 ) );
  float pillar = min( min( dx.x, dx.y ), dx.z );
  float arch = step( refl.z, -0.04 ) * smoothstep( -0.5, 1.0, gatePoint.y ) *
    ( 1.0 - smoothstep( 11.0, 16.0, gatePoint.y ) );
  env = mix( env, vec3( 0.157, 0.024, 0.013 ), arch * ( 1.0 - smoothstep( 0.2, 1.6, pillar ) ) );
  #ifdef HAS_STEEL_PROBE
    // Fine directional abrasion dies out across the hone. The polish of
    // the raised fittings breaks into warmer, rougher fields of tarnish.
    vec2 sw = vec2(u+.38*z,h-.24*z);
    // Only R in joinery is stone grain. The long G/B fibres are pine.
    float scuff = (texture2D(tFinishScan,sw*vec2(.83,.119)).r-.5)*uFinishScan;
    float patina = (texture2D(tFinishScan,sw*vec2(.29,.22)).r-.5)*uFinishScan;
    float buff = (texture2D(tFinishScan,vec2(z+.74*u,h+z*.43)*1.15).r-.5)*uFinishScan;
    float oxide = smoothstep(-.083,.172,scuff+.73*patina+.51*buff)*(.76+.24*gold);
    float etch = (.24*patina+.57*scuff+.19*buff)*(1.-.67*polish);
    // The long blade has a gently convex grind. The hone rolls away
    // faster, then narrows to the width of a single polished edge.
    float bend = side<0. ? sign(u)*(x-.32)*.29 : .128*(u+.05);
    float burnish = max(0.,1.-smoothstep(.0,.14,dist));
    float run = .084*flatSide*sin(1.12*h+.6*side)+.046*patina;
    if (side<0.) bend += sign(u)*burnish*.21;
    vec3 hammer = vec3(.21*etch,.16*buff,.083*patina);
    vec3 grind = vec3(bend+.119*etch,run+.045*buff,-.21*side*bend);
    vec3 perturbed = normalize(n+mix(grind,hammer,gold));
    refl = reflect(-eye,perturbed);
    rough = mix(.168+.083*gold,.132,polish)+.098*oxide+.053*abs(etch);
    if (uSteel>.0) {
      vec3 captured = bladeMirror(vSectWorld,refl,rough);
      float scale = 1.04+.63*smoothstep(.18,.78,captured.r);
      env = mix(env,captured*scale,uSteel*(.98-.113*gold));
    }
  #endif
  vec3 flash = min( sectEnvSun( refl, rough ), vec3( 2.4, 1.88, 1.08 ) );
  float iron = ( 1.0 - gold ) * step( 0.0, side ) * ( 1.0 - polish );
  vec3 f0 = mix( vec3( 0.60, 0.665, 0.742 ), vec3( 0.152, 0.172, 0.204 ), iron );
  f0 = mix( f0, vec3( 0.91, 0.529, 0.172 ), gold );
  float fine = 1.0 + 0.039 * brushed - iron * groove * 0.42;
  float rimGain = pow( 1.0 - clamp( abs( dot( eye, n ) ), 0.0, 1.0 ), 4.0 );
  vec3 spec = ( env + flash ) * mix( f0, vec3( 1.0 ), rimGain ) * fine;
  // Honed edges catch a thin white line. Keep the old occlusion, tint and
  // ornament on the curved guard while suppressing the flat silver bake.
  float band = smoothstep( 0.032, 0.051, abs( z ) );
  float edge = polish * ( 1.0 - band ) * ( 1.0 - gold );
  vec3 metal = outgoingLight * ( 0.29 + 0.19 * gold - 0.14 * iron * flatSide );
  metal += spec * ( 0.56 + 0.36 * polish );
  metal += vec3( 0.115, 0.132, 0.167 ) * edge;
  // Thin recessed chasing around the gem on the winged guard.
  float rim = length( vec2( u, h - 11.48 ) );
  float border = 1.0 - smoothstep( 0.008, 0.034, abs( rim - 0.246 ) );
  float arc = 1.0 - smoothstep( 0.009, 0.038, abs( h - 11.675 + x * x * 0.305 ) );
  if ( side < 0.0 ) metal *= 1.0 - 0.67 * max( border, arc * smoothstep( 0.20, 0.32, x ) );
  #ifdef HAS_STEEL_PROBE
    float socket = 1.-smoothstep(.02,.38,h-2.74);
    float wear = max(0.,1.-.64*polish);
    metal = mix(metal, spec*(.944+.18*polish) + outgoingLight*.075, uSteel*(1.-gold)*.94);
    metal *= exp2(etch*1.02+patina*.86+buff*.74-.27*oxide*wear-.49*socket);
    metal = mix(metal,metal*vec3(.37,.602,.553),oxide*gold*.69);
    // Patina gathers on either side of a raised chasing bead.
    float cut = abs(rim-.246);
    float raised = (1.-smoothstep(.003,.025+.17*fwidth(cut),abs(cut-.034)));
    metal += vec3(.15,.079,.024)*raised*step(side,0.)*gold*(1.-oxide);
    metal += vec3(.019,.052,.049)*exp(-14.*x)*float(side<0.)*(1.-gold);
    // Paired chased eyes between the guard's turned ends. A dark chased
    // trough, a convex bead and the raised ridge turning into the brow.
    float y = h - 11.5 + .252*x*x;
    vec2 lid = vec2(x-.682,y-.032-.042*sin(5.45*x));
    float eyeCut = length(lid*vec2(.615,1.17));
    float target = abs(eyeCut-.118);
    float rolled = abs(y-.202-.034*cos(13.*x));
    float pipe = min(target,rolled);
    float fw = max(fwidth(y),.006);
    float chin = smoothstep(.26,.33,x)*(1.-smoothstep(1.18,1.38,x));
    float button = 1.-smoothstep(.017,.052+fw*.3,eyeCut);
    float chase = (1.-smoothstep(.0,.026+fw*.45,pipe))*.028/(.021+fw*.41);
    float glint = 1.-smoothstep(.004,.018+fw*.38,abs(pipe-.038));
    if (side<0. && h<12. && h>10.77 && abs(z)>.227) {
      metal *= 1.-.68*chin*max(chase,button);
      metal += vec3(.268,.17,.057)*glint*chin*(.52+.48*abs(n.z))*(1.-.81*oxide);
    }
    float gem = abs(length(vec2(u,h-15.))-.161);
    if (side<0. && h>14.35) metal *= 1.-.8*exp(-53.*gem);
    if (side>0. && h>11.30 && h<11.45) metal *= vec3(.193,.234,.267);
  #endif
  outgoingLight = metal * ( 0.7 + 0.3 * smoothstep( 2.58, 3.39, h ) );
}
`;

const weaponLight = /* glsl */ `
{
  ${weaponFrame}
  // A luminous jade core recessed between the polished faces. Retain the
  // cyan dragon and its light, keeping the edge of the engraving distinct.
  float recess = 1.0 - smoothstep( 0.012, 0.081, abs( u ) );
  float exposure = side > 0.0 ? 0.50 : ( h > 11.19 ? 0.54 : 0.244 + 0.28 * recess );
  outgoingLight *= exposure * vec3( 0.71, 1.0, 0.96 );
}
`;

const weaponMount = /* glsl */ `
{
  ${weaponFrame}
  float contact = exp( -2.8 * max( 0.0, length( vec2( u, z * 1.8 ) ) - 1.17 ) );
  float sill = smoothstep( 2.34, 2.56, h );
  float joint = exp( -12.0 * abs( h - 2.02 ) );
  float damp = 1.0 - smoothstep( 0.0, 0.53, h );
  float chisel = sin( 27.1 * u + 12.4 * z + h * 3.6 + sin( 6.3 * u + z * 11.3 ) );
  float mount = 1.0 - smoothstep( 2.60, 2.72, h );
  outgoingLight *= 1.0 - mount * ( 0.49 * contact * sill + 0.36 * joint + 0.32 * damp + 0.048 * chisel );
  float turns = sin( h * 51.57 + u * 2.9 );
  turns *= 1.0 - smoothstep( 0.034, 0.092, fwidth( h ) );
  outgoingLight *= 1.0 + 0.17 * turns * step( 11.55, h );
  #ifdef HONED_STONE
    // An octagonal stone bed. Position in the die's own coordinate system
    // keeps the tablet and the gold couplets on all three faces intact.
    vec3 n = cross(dFdx(vSectWorld), dFdy(vSectWorld));
    n /= max(length(n),.0000001);
    float wide = max(abs(u),abs(z));
    float along = min(abs(u),abs(z));
    vec2 proj = vec2(u+.74*z,h-.28*z);
    vec3 flake = (texture2D(tFinishScan,proj*.7).rgb-.5)*uFinishScan;
    vec3 cloud = (texture2D(tFinishScan,vec2(z-.57*u,h-.36*u)*.246).rgb-.5)*uFinishScan;
    vec3 chips = (texture2D(tFinishScan,vec2(u,z)*.47).rgb-.5)*uFinishScan;
    float deposit = smoothstep(.083,.3,cloud.b+flake.g*.44+.13*damp);
    float darkStone = smoothstep(-.012,.19,cloud.r+flake.r*.86-.37*chips.b);
    float weather = clamp(.53*cloud.g+.8*flake.r+.49*(chips.g*abs(n.y)+cloud.r),-.43,.34);
    float fall = max(0.,dot(n,vec3(-.944,.122,.307)));
    float top = smoothstep(.5,.95,n.y);
    float shade = exp(-22.*abs(h-.714))+.78*exp(-15.*abs(h-2.03));
    float roll = exp(-16.*abs(h-2.43))+.91*exp(-19.*abs(h-.41));
    float rim = roll+exp(-23.*abs(h-2.235));
    float relief = max(0.,min(2.56-wide,3.99-abs(u)-abs(z)));
    float belt = step(.74,h)*step(h,1.994)*(1.-smoothstep(1.47,1.66,along))*step(2.12,wide);
    float flash = dot(outgoingLight,vec3(.2126,.7152,.0722));
    vec3 charcoal = mix(vec3(.048,.063,.065),vec3(.187,.147,.101),fall);
    charcoal = mix(charcoal,vec3(.14,.127,.101),top);
    charcoal *= (1.+.53*darkStone) * exp2(1.22*weather);
    charcoal *= (1.-.51*shade-.28*damp) * (1.-.59*contact*sill);
    charcoal *= mix(vec3(1.),vec3(.56,.62,.32),deposit*.58);
    charcoal += vec3(.069,.049,.03)*rim*(.63+fall);
    // Two fine bronze fillets cast into the upper lip. Let the narrow
    // warm line follow the bevel as it turns off the light at the corners.
    float w = max(fwidth(h),.002);
    float wire = max(.0,.021/(.021+w))*(1.-smoothstep(.0,.012+w,abs(abs(h-2.332)-.057)));
    charcoal += vec3(.41,.233,.058)*wire*(.46+.53*fall)*(1.-.42*deposit);
    charcoal += vec3(.073,.057,.035)*top*exp(-21.*abs(relief-.14));
    vec3 pigment = mix(charcoal,outgoingLight*exp2(.76*weather),belt);
    pigment *= mix(.73,1.17,smoothstep(.034,.32,flash));
    outgoingLight = mix(outgoingLight,pigment,mount*.86);
  #endif
}
`;

// _scrolls: the rotating paper, script and jade knobs live on three
// separate atlas primitives. They sample the same soft shadow cast by the
// pagoda's tapering octagonal roof stack as the assembly turns. The folded
// paper's directional transmission is strongest on the sun-facing arc.
const spiral = /* glsl */ `
{
  ${face}
  vec3 p = vSectWorld - vec3( 132.129305, 165.0, -768.629464 );
  float radial = length( p.xz );
  if ( p.y > 4.3 && radial >= 8.0 && radial < 19.0 ) {
    vec2 west = vec2( -0.951057, 0.309017 );
    float along = dot( p.xz, west );
    float clearance = abs( dot( p.xz, vec2( west.y, -west.x ) ) );
    float roof = 9.22 - 0.091 * p.y;
    float visibility = max( smoothstep( -1.7, 2.6, along ),
        smoothstep( roof - 1.46, roof + 1.37, clearance ) );
    float incidence = abs( dot( facet, sun ) );
    float turn = clamp( along / max( radial, 1.0 ), -1.0, 1.0 );
    float light = 0.24 + 0.13 * visibility + 0.23 * incidence * visibility + 0.095 * turn;
    vec3 shade = mix( vec3( 0.69, 0.86, 1.0 ), vec3( 1.0, 0.947, 0.825 ), visibility );
    vec3 paper = outgoingLight * shade * light;
    paper += vec3( 0.143, 0.087, 0.043 ) * grazing * visibility;
    outgoingLight = paper;
  }
}
`;

export function carvedSurface(subject: string | undefined, name: string) {
  if (!subject && (name === "baked.library_A0" || name === "baked.library_A0.glow.jade_glow" ||
      name === "baked.library_A0.glow.rune_gold")) return { key: "spiral", glsl: spiral };
  if (!subject) return null;
  if (subject === "gate-swords") {
    if (name === "baked.gate_A0.surface.metal") return { key: "blades", glsl: blades };
    if (name === "baked.gate_A0.glow.rune_cyan") return { key: "weapon-light", glsl: weaponLight };
    if (name === "baked.gate_A0") return { key: "weapon-mount", glsl: weaponMount };
  }
  if (subject === "resume" && name === "baked.scroll_A0.glow.other") return { key: "slip", glsl: slips };
  if (subject.startsWith("role:") && name === "baked.mission_A0") return { key: "jade", glsl: tablet };
  if ((subject === "steles" || subject.startsWith("skills:")) && name === "baked.steles_A0") {
    return { key: "stele", glsl: stele };
  }
  return null;
}
