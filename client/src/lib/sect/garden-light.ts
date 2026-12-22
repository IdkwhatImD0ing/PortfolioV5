/** The overlapping Mirror and Library lawns each have two different bakes. Their
 * shared edge is almost black because it was buried during the bake.
 * Reconstruct the missing strip in the same linear green on both
 * surfaces and on their blades, before either applies its grass detail. */
export const GARDEN_LAWN = /* glsl */ `
vec3 gardenLawn(vec3 texel, vec3 p) {
  vec2 local = p.xz - vec2(-95.,-185.);
  float r2 = dot(local, local);
  if (abs(p.y-69.8)<.54 && r2>1089. && r2<2401.) {
    float d = abs(sqrt(r2) - 41.39);
    float swell = sin(1.35*local.x - .46*local.y) * sin(.44*local.x + .94*local.y);
    float hem = 1. - smoothstep(.76,5.71+1.93*swell,d);
    float tuft = cos(7.2*local.x - 4.2*local.y) * sin(3.14*local.x+8.31*local.y);
    vec3 growth = vec3(.074,.085,.0012) * (1.+.13*swell+.14*tuft);
    texel = mix(texel,growth,hem);
  }
  // Arena shrubs had opaque centres. Preserve their baked occlusion
  // but return some cool ambient fill to the formerly hidden moss.
  if (abs(p.y-118.31)<.58) {
    vec2 q = p.xz-vec2(-35.,-485.);
    float r = length(q);
    if (r>33.6 && r<47.8) {
      float leaves = sin(dot(q,vec2(1.11,-.79))+sin(1.72*q.y))*cos(dot(q,vec2(.52,1.38)));
      float shade = .82+.23*leaves+.14*sin(8.8*q.y+3.31*q.x+1.51*leaves);
      float foot = smoothstep(33.62,35.6,r)*(1.-smoothstep(46.,47.7,r));
      texel += vec3(.025,.034,.006)*shade*foot*(1.-smoothstep(.008,.084,texel.g));
    }
  }
  // The Library's inner hill ends 34 mm above its outer lawn. Its lip
  // was black in one atlas and three times too bright on the other.
  // Match the two sides and retain the baked shadows beyond the lip.
  if (abs(p.y - 164.80) < .32) {
    vec2 q = p.xz - vec2(125., -765.);
    float d = abs(length(q) - 37.42);
    if (d < 7.) {
      float hill = sin(.52*q.x-.17*q.y) * cos(.81*q.y+.57*q.x);
      float leaf = sin(3.71*q.x+2.8*q.y+6.2*hill)*sin(4.1*q.y-1.3*q.x+2.9*hill);
      float grass = sin(9.3*q.x+11.2*q.y+3.5*leaf)*cos(7.4*q.x-12.6*q.y+5.4*hill);
      float cover = 1. - smoothstep(.86,4.98+1.74*hill,d);
      vec3 growth = vec3(.105,.092,.003) * (1.+.24*hill+.14*leaf+.12*grass);
      texel = mix(texel,growth,cover);
    }
    // The shallow depression under Lotus Pond was baked black where
    // it meets the lawn. Match earth and grass across the buried lip.
    vec2 pond = p.xz - vec2(102.33,-776.87);
    float radius = length(pond);
    if (radius<29.) {
      // Bring the ochre ground at the sunny end of the path towards
      // the dark moss by the water. Preserve the original key shadows.
      float straw = smoothstep(.062,.196,max(texel.r,texel.g));
      float reach = 1.-smoothstep(18.,29.,radius);
      texel *= mix(vec3(1.),vec3(.68,.82,1.16),reach*straw);
    }
    if (radius<15.) {
      float soil = cos(.92*pond.x+.51*pond.y)*sin(.76*pond.y-.5*pond.x);
      float fleck = cos(dot(pond,vec2(3.15,-4.51))+soil*2.6);
      float sedge = sin(dot(pond,vec2(6.2,4.18))+soil*3.+fleck)*sin(dot(pond,vec2(-.8,6.3))-fleck);
      sedge = .57*sedge+.39*fleck;
      vec3 growth = vec3(.092,.091,.006) * (1.+.28*soil+.18*sedge);
      float contact = smoothstep(7.24,10.77+.83*soil,radius);
      texel = mix(growth*(.35+.65*contact),texel,smoothstep(10.96,13.56+soil,radius));
    }
    // Contact where the three steps and the stone cheek of the path
    // retain the soil. The image and the live blades use the same foot.
    vec2 gate = p.xz - vec2(87.12557,-745.71847);
    float x = abs(dot(gate,vec2(.453684,.891163)));
    float z = dot(gate,vec2(-.891163,.453684));
    float wall = smoothstep(-18.,-11.,z)*(1.-smoothstep(-2.,-1.4,z))*(1.-smoothstep(4.,4.8,x));
    float beds = smoothstep(-9.,-6.,z)*(1.-smoothstep(-3.,-1.35,z))*(1.-smoothstep(.17,1.07,abs(x-5.2)));
    vec2 exitGate = p.xz-vec2(93.398772,-801.770991);
    float u = abs(dot(exitGate,vec2(.73431,-.67885)));
    float v = dot(exitGate,vec2(.67885,.73431));
    float walk = smoothstep(3.,4.,v)*(1.-smoothstep(36.,39.,v))*(1.-smoothstep(1.56,2.16,u));
    float rim = smoothstep(5.1,6.8,z)*(1.-smoothstep(19.,23.,x));
    float outer = (1.-smoothstep(-1.2,1.34,v))*(1.-smoothstep(19.,23.,u));
    texel *= 1. - .63*max(max(max(wall,walk),beds*.67),max(rim,outer));
  }
  // Where the Formation lawn meets the cliff it was partly embedded
  // in the rock bake. Recover the shaded moss with the same response on
  // the individual grass blades. Preserve variations from the old bake.
  if (abs(p.y-219.60)<.27) {
    vec2 d = p.xz - vec2(65.,-1195.);
    float r = length(d);
    if (r > 49.8 && r < 72.) {
      float c = sin(dot(d,vec2(.42,-.21)))*cos(dot(d,vec2(.16,.54)));
      float fleck = sin(d.x*1.79+3.1*c)*cos(d.y*2.59-d.x*2.3);
      float bed = smoothstep(49.8,52.8,r)*(1.-smoothstep(55.3+1.9*c,66.,r));
      float l = dot(texel,vec3(.24,.64,.12));
      vec3 heath = vec3(.63,.81,.29)*l+vec3(.011,.019,.008);
      texel = mix(texel,heath*(.65+.35*bed+.26*c+.17*fleck),.83);
    }
  }
  // At the Abode the orchard and the outer shelf have different bakes.
  // Carry a cool band of moss under the rail, retaining the old tree
  // and lantern light across the meadow and its individual blades.
  if (abs(p.y-249.87)<.56) {
    vec2 q = p.xz-vec2(185.,-1335.);
    float r = length(q);
    if (r<54.) {
      float bend = sin(.46*q.x-.27*q.y+sin(.61*q.y))*cos(.51*q.y+.14*q.x+.63*sin(.57*q.x));
      float patchiness = sin(q.y*1.16+q.x*.73+3.81*bend)*cos(q.x*1.45-1.32*q.y);
      float edge = 1.-smoothstep(.57,3.52+.94*bend,abs(r-49.3));
      float shade = .94+.17*bend+.11*patchiness;
      vec3 hue = mix(vec3(.79,.94,1.09),vec3(1.12,1.04,.81),.5+.5*bend);
      vec3 moss = vec3(.039,.056,.017)*(1.+.24*patchiness);
      vec3 bed = mix(texel*hue,moss,edge);
      texel = mix(texel,bed*shade,1.-smoothstep(52.9,54.,r));
    }
  }
  return texel;
}
`;

/** Read the existing, cached comparison map after vertex culling. Only
 * one bilinear shadow lookup per visible vertex in each garden.
 * Keep the darker part of the baked root and the spirit flower's glow. */
export const GARDEN_GRASS_SHADE = /* glsl */ `
uniform highp sampler2DShadow tCragShadow;
uniform float uCragShadow, uCragRamp;
uniform mat4 uCragMatrix;
uniform vec4 uCragMap, uCragBias;

vec3 gardenGrassShade(vec3 p, float rootLight) {
  float shadow = 0.;
  if (uCragShadow > .5 && uCragRamp > 0.) {
    bool mirror = abs(p.y-70.)<1.5 && all(lessThan(abs(p.xz-vec2(-95.,-185.)),vec2(55.)));
    bool abode = abs(p.y-250.)<1.5 && all(lessThan(abs(p.xz-vec2(185.,-1335.)),vec2(55.)));
    bool library = abs(p.y-165.)<1.5 && all(lessThan(abs(p.xz-vec2(125.,-765.)),vec2(53.)));
    bool arena = abs(p.y-118.5)<1.5 && all(lessThan(abs(p.xz-vec2(-35.,-485.)),vec2(51.)));
    bool formation = abs(p.y-219.6)<1.5 && all(lessThan(abs(p.xz-vec2(65.,-1195.)),vec2(72.)));
    if (mirror || abode || library || arena || formation) {
      vec3 ndc = (uCragMatrix * vec4(p + vec3(0.,uCragBias.y,0.),1.)).xyz;
      float edge = max(abs(ndc.x),max(abs(ndc.y),abs(ndc.z)));
      if (edge < 1.) {
        vec3 uvz = ndc*.5+.5;
        uvz.z -= (uCragBias.x + 1.48*uCragMap.w) / uCragMap.y;
        shadow = (1.-texture(tCragShadow, uvz)) * uCragRamp * (1.-smoothstep(.76,1.,edge));
      }
    }
  }
  return mix(vec3(1.), vec3(.35,.48,.67),shadow*smoothstep(.011,.059,rootLight));
}
`;
