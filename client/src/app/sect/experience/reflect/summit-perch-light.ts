/** At the end of the rail the nearest split is 12 m from the eye.
 * Use the same mineral chart as the mountain at the scale of a slab.
 * The noise tile is already resident when the two scans are absent. */
export const PERCH_LIGHT = /* glsl */ `
float perchSegment(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b-a;
  return length((p-a)-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
}

// Only the top two shelves resolve the toes and coiled silk. These
// short contacts lie well inside one texel of the mountain moon depth.
float perchContact(vec3 p) {
  if (p.y>328.86) {
    vec2 nearFoot = (p.xz-vec2(-.06,-.406))*vec2(.83,1.);
    vec2 farFoot = (p.xz-vec2(.249,-.807))*vec2(.83,1.);
    float d = min(length(nearFoot),length(farFoot));
    float talon = smoothstep(.058,.215,d);
    vec2 shadow = p.xz-vec2(.12,-.57);
    shadow.x += .41*shadow.y;
    float body = smoothstep(.13,.65,length(shadow*vec2(1.,.35)));
    return (.43+.57*talon)*(.64+.36*body);
  }
  if (p.y<326.67 || p.z<.86) return 1.;
  vec2 q = p.xz+vec2(.018,-.034);
  float coil = abs(length(q-vec2(.03,1.58))-.34);
  float silk = min(perchSegment(q,vec2(-.29,1.34),vec2(-.77,2.04)),
                   perchSegment(q,vec2(-.77,2.04),vec2(-.97,2.51)));
  float lip = 1.-smoothstep(.04,.27,abs(p.y-(327.89-.22*(p.z-1.1))));
  return 1.-.51*(1.-smoothstep(.058,.196,min(coil,silk)))*lip;
}

vec3 perchLight(vec3 color, vec3 dx, vec3 dy, vec3 f, vec3 n, vec3 V, vec2 micro,
                float opening, float shadow) {
  vec3 w = vSectWorld - vec3(-6.,0.,-1456.);
  vec3 p = faceSpace(w-vec3(.0,327.,.0));
  #ifdef CLIFF_SCANS
    const float scale = 2.76;
  #else
    const float scale = 4.36;
  #endif
  vec3 mineral = color * faceMineral(p*scale,dx*scale,dy*scale,n,micro,.23*opening,shadow);
  // Broad dipping planes take fine fractures across the grain.
  // Move their intersections with the long, slower changes in the stone.
  mat3x2 bedding = mat3x2(.32,-.31, .054,2.27, -.39,.68);
  mat3x2 quartz = mat3x2(-1.92,.53, .69,2.71, 2.26,1.72);
  vec2 warp = .18*(micro.yx-.5);
  float sheet = textureGrad(tWetNoise,bedding*p+warp,bedding*dx,bedding*dy).r;
  float chip = textureGrad(tWetNoise,quartz*p-warp,quartz*dx,quartz*dy).r;
  float crack = 1.-smoothstep(.014,.102,abs(sheet-.51+.23*(chip-.46)));
  float vein = smoothstep(.62,.79,chip+.17*(sheet-.5));
  float tone = dot(mineral,vec3(.26,.64,.1));
  mineral = mix(mineral,vec3(.99,.965,.948)*tone,.42);
  mineral *= exp2(clamp(1.84*(chip-.51)+1.29*(sheet-.49)-.45*crack+.39*vein,-1.14,1.06));
  vec3 L = faceSpace(normalize(vec3(1839.,1708.,-5940.)-vSectWorld));
  vec3 horizon = faceSpace(normalize(vec3(w.x,.86,w.z+.23)));
  float sky = smoothstep(-.91,1.,n.y);
  float open = smoothstep(-.13,.86,dot(f,horizon));
  float clear = (.12+.88*opening)*(.56+.44*open);
  vec3 ambient = vec3(.128,.159,.203)*(.49+.72*sky);
  vec3 fill = vec3(.131,.154,.18)*max(dot(n,normalize(vec3(-.08,.41,1.))),0.);
  float moon = smoothstep(.19,.86,shadow);
  float lit = max(0.,dot(n,L)) * moon;
  vec3 blue = vec3(.67,.81,1.05)*lit;
  float rim = pow(1.-clamp(dot(n,V),0.,1.),4.);
  vec3 glint = vec3(.018,.023,.032)*rim*lit;
  float contact = perchContact(w);
  float skyLight = (.76+.43*micro.y)*(1.+.41*uFaceDay);
  return (mineral*(ambient+fill+blue)*skyLight + glint)*clear*contact;
}
`;
