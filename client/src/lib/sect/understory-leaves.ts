/**
 * Alternate topology for the same 21 non-indexed vertices used by a
 * tuft. No alpha cutouts, new attributes, programs, or per-blade draws.
 * position.z is the triangle, position.xy identifies its corner.
 */
export const UNDERSTORY_LEAVES = /* glsl */ `
vec3 bedStone(float seed, float widthM, float rootL, out vec3 colour) {
  // Five buried corners and two high points along a broken ridge.
  const int face[21] = int[21](0,1,5, 1,2,6, 1,6,5, 2,3,6, 3,4,6, 4,5,6, 4,0,5);
  const vec3 pt[7] = vec3[7](
    vec3(-.92,-.15,-.28),vec3(-.33,-.14,-.88),vec3(.87,-.16,-.54),
    vec3(.82,-.14,.73),vec3(-.61,-.13,.69),vec3(-.45,.43,-.08),vec3(.46,.54,.08));
  int tri = int(position.z);
  float corner = position.y>.5 ? 2. : step(0.,position.x);
  vec3 p = pt[face[tri*3+int(corner)]];
  bool litter = seed>.59;
  p.z *= litter ? .35 : .59+.72*seed;
  p.y *= litter ? .14 : .54+.85*fract(seed*7.37);
  float yaw = iB.y*.024543693;
  p.xz = mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*p.xz;
  // Lower faces are cool and meet the fine grit in the ground.
  float shade = .65+.34*smoothstep(-.13,.25,p.y) + (tri==2 || tri==5 ? .26 : -.14);
  vec3 slate = mix(vec3(.93,.91,.78),vec3(2.25,2.02,1.81),fract(seed*14.3));
  vec3 ochre = mix(vec3(.98,.57,.29),vec3(2.28,1.49,.61),fract(seed*18.7));
  colour = rootL*(litter ? ochre : slate)*shade;
  return iPos + p*widthM*(litter ? .52 : 1.);
}

vec3 bedShoot(float sizeM, float grow, float sizeK, vec3 root, float rootL,
              float h0, float h1, vec3 toC, float dist, out vec3 colour) {
  float kind = floor(iB.z/64.);
  float dry = (iB.z-kind*64.-1.)/62.;
  float corner = position.y>.5 ? 2. : step(0.,position.x);
  bool folded = kind>.5 && position.z<5.5;
  bool broad = kind>1.5;
  float blade = folded ? floor(.5*position.z) : position.z;
  float age = sectGrassHash(vec2(h0*16.7+blade, h1*7.9+blade*.87));
  float angle = h0*6.2831853 + blade*2.3999632 + (age-.5)*.82;
  vec2 outwards = vec2(cos(angle),sin(angle));
  float exposure = (blade+.5)/(folded ? 3. : 7.);
  float H = sizeM * min(sizeK,1.85) * grow * (.72+.38*age);
  float yaw = iB.y*.024543693;
  vec2 sweep = vec2(cos(yaw),sin(yaw))*(iB.x*.0039+.09);
  float gust = sectGrassGust(iPos.xz);
  float flutter = .035*sin(uTime*(3.8+2.7*h1)+angle);
  sweep += SECT_GRASS_WIND*(.07+.28*gust+flutter)*(broad ? .66 : 1.);
  vec3 p = iPos;
  float tipLight = 0.;
  float px = 2.*dist/(projectionMatrix[1][1]*uViewH);
  // Three separate arching ribbons. A common shoulder between the
  // triangles lets the tip hang below it. The root stays on the atlas.
  if (folded) {
    bool distal = position.z-blade*2.>.5;
    float t = corner==2. ? (distal ? 1. : 0.) : .5;
    float span = (.34+.50*exposure)*(broad ? .89 : .97);
    float reach = span * mix(.39,1.,step(.75,t))*step(.25,t);
    float top = mix(.51+.09*age,1.04-.45*exposure-.17*h1,step(.75,t))*step(.25,t);
    vec2 offset = H*(outwards*reach+sweep*t*t);
    float width = max((broad ? .078 : .039)*(.82+.31*age)*sizeK,px*uMinPx*.89)*grow;
    vec2 side = vec2(-outwards.y,outwards.x);
    offset += side*position.x*width*.5;
    p = iPos + vec3(offset.x,H*top+.18*position.x*width,offset.y);
    tipLight = t==.5 ? 1. : .56*t;
  } else {
    // Split grasses grow in the same direction within each tuft, with
    // an occasional longer narrow seed stem rising through the herbs.
    float t = position.y;
    float lengthM = H*(kind>.5 ? 1.02 : 1.04-.37*exposure);
    vec2 radius = outwards*exposure*.185*min(sizeK,1.6);
    vec2 spread = outwards*(.17+.65*exposure) + sweep;
    vec3 axis = normalize(vec3(spread.x,.87-.43*exposure,spread.y));
    vec3 across = cross(axis,toC/max(dist,.001));
    across /= max(length(across),.001);
    float width = max((.024+.017*h1)*sizeK,px*uMinPx*.83);
    p = iPos + vec3(radius.x,0.,radius.y) + axis*(t*lengthM) + across*(.5*position.x*width);
    tipLight = t;
  }

  // Transmitted light at a bend is more pronounced than on the old
  // upright blades. Straw follows the opening in the moss below.
  vec3 green = mix(root, vec3(.67,1.21,broad ? .62 : .38)*rootL, broad ? .57 : .22);
  vec3 hue = mix(green,vec3(1.62,1.21,.51)*rootL, dry*(.39+.50*tipLight));
  float level = mix(.51,1.94+.56*age,tipLight)*(.86+.43*h1);
  float back = max(dot(toC/max(dist,.001),uSun),0.);
  back *= back;
  vec3 through = uSunColor * (.27*back*back*back*tipLight*clamp(rootL/.18,0.,1.));
  colour = mix(hue*level+through,hue,.59*smoothstep(58.,175.,dist));
  return p;
}
`;
