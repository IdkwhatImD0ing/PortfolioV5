import { CASCADE_FLOW } from "@/lib/sect/cascade";

/** Coordinates in metres across the cleft and away from the cliff.
 * Use a displaced pressure front for the longer waves and smaller wind
 * waves in three directions. Both fish and reflections use this field. */
export const KOI_SLOPE = /* glsl */ `
uniform sampler2D tKoi;
uniform float uKoiTime;
const mat2 poolFrame = mat2(.75939988,.65062418,-.65062418,.75939988);
const vec2 poolLip = vec2(214.082,-1346.046);
const vec2 poolCentre = vec2(.04,8.95);
${CASCADE_FLOW}
const vec2 impact = cascadeFoot;
const vec2 sideImpact = spillFoot;

vec3 poolNormal(vec2 p) {
  vec2 jet = p-impact;
  vec2 branch = p-sideImpact;
  float r = length(jet);
  float side = length(branch);
  float t = uKoiTime;
  float p0 = cascadePulse(t-cascadeTime-.58*r);
  float p1 = spillPulse(t-strikeTime-spillTime-.67*side);
  vec2 st = .16*p - t*vec2(.013,.096);
  float swell = textureLod(tKoi,st,1.3).r;
  float eddy = textureLod(tKoi,p*.46-vec2(-.032,.221)*t,2.21).r;
  float fold = textureLod(tKoi,p*.672+vec2(.119,-.35)*t,2.61).r;
  float depth = smoothstep(.04,2.06,6.61 - length(p-poolCentre));
  float wake = 1. - smoothstep(.67,9.34,r);
  float echo = 1. - smoothstep(.27,6.18,side);
  float front = r*4.79 - 7.16*t + 5.31*(swell-.5) + 2.1*(eddy-.5);
  float trace = side*7.41 - 8.29*t + 5.83*(eddy-.5);
  vec2 slope = (jet/max(r,.08))*(.026+.11*wake)*p0*sin(front)
    + (branch/max(side,.08))*(.011+.071*echo)*p1*sin(trace);
  slope += vec2(.012,.017)*sin(dot(p,vec2(6.71,10.4))-t*10.91+2.12*fold);
  slope += vec2(.016,-.007)*sin(dot(p,vec2(12.36,-5.4))-t*11.68+1.61*swell);
  slope += vec2(swell-.5,eddy-.5)*(.131+.36*wake) + vec2(eddy-.5,.5-fold)*(.072+.29*echo);
  vec2 capillary = p*vec2(.86,1.34) + vec2(.17,-.31)*t;
  float glint = textureLod(tKoi,capillary,2.37).r;
  slope += vec2(.027,.047)*sin(16.2*p.y+8.5*p.x-13.28*t+4.8*glint);
  slope += vec2(.034,-.011)*sin(18.31*p.x-7.42*p.y-13.10*t+2.7*fold);
  slope = poolFrame * slope * (.62+.38*depth);
  return normalize(vec3(slope.x,1.,slope.y));
}
`;

// At the fall's foot the surface sees the jets under very oblique angles.
// Trace against both stream trajectories. Each reflection samples foam at
// the corresponding launch time, using the same drop as the visible jets.
export const KOI_GLAZE = /* glsl */ `
#ifdef KOI_PLANE
uniform sampler2D tKoiPlane;
uniform mat4 uKoiVP;
uniform vec4 uKoiClamp;
uniform vec2 uKoiTexel;
uniform float uKoiReflect;
vec3 poolImage(vec3 wp, vec3 R, vec2 local, vec3 fallback) {
  // The ray's hit on the streaming water, expressed in the mirrored
  // camera's image. At rest every point on the ray projects to the same
  // texel. A tilted normal moves a distant reflection more than the edge.
  vec2 d = R.xz * poolFrame;
  float range = (local.y-impact.y) / max(.23,-d.y-.094*R.y);
  float seat = 1.-smoothstep(4.9,6.45,length(local-poolCentre));
  vec4 q = uKoiVP * vec4(wp + R * clamp(range,.18,11.) * seat, 1.);
  vec2 uv = q.xy/max(.015,q.w);
  vec2 lo = uKoiClamp.xy;
  vec2 hi = uKoiClamp.zw;
  vec2 margin = min(uv-lo,hi-uv) / uKoiTexel;
  float bound = smoothstep(.3,4.,min(margin.x,margin.y));
  vec3 real = textureLod(tKoiPlane,clamp(uv,lo,hi),0.).rgb;
  return mix(fallback,real,.91*bound*uKoiReflect*smoothstep(.02,.21,R.y));
}
#endif

float poolStreak(vec2 p) {
  float t = uKoiTime;
  vec2 st = vec2(.31*p.x,.91*(p.y-t));
  float flux = textureLod(tKoi,st,1.).r;
  float strands = textureLod(tKoi,st*2.79+.21*flux,1.7).r;
  return max(.16,.28+flux*.73+strands*.47);
}

vec3 poolReflection(vec2 p, vec3 R) {
  vec2 d = R.xz * poolFrame;
  float blue = max(0.,R.y);
  float facing = .31 + .76*blue;
  float shadow = smoothstep(.0,.52,d.y);
  vec3 col = mix(vec3(.045,.065,.103),vec3(.195,.244,.36),shadow)*facing;
  float t = max(0.,(p.y-impact.y)/max(.09,-d.y-.103*blue));
  float h = min(t*blue,cascadeDrop);
  float x = p.x+t*d.x-impact.x+.023*h;
  float tau = cascadeTime * sqrt(max(.0,1.-h/cascadeDrop));
  float pulse = cascadePulse(uKoiTime-tau);
  float jet = (1.-smoothstep(.28,3.63-.017*h,abs(x)))
    * smoothstep(.02,.24,p.y-impact.y) * (1.-smoothstep(39.,cascadeDrop,h));
  float sheen = jet*(.67+.35*pulse)*poolStreak(vec2(x,tau));
  float t2 = max(0.,(p.y-sideImpact.y)/max(.09,-d.y-.14*blue));
  float h2 = t2*blue;
  float tFall = (sqrt(spillDown*spillDown+2.*spillGravity*max(0.,spillDrop-h2))-spillDown)/spillGravity;
  float x2 = p.x+t2*d.x-spillStart.x-spillSpeed.x*spillTravel(tFall);
  float plume = (1.-smoothstep(.08,1.54,abs(x2))) * smoothstep(.01,.34,p.y-sideImpact.y)
    * (1.-smoothstep(17.,spillDrop,h2));
  sheen += .56*plume*poolStreak(vec2(x2,strikeTime+tFall));
  // The lantern just over the left edge of the pool contributes only
  // where a crest is steep enough to turn toward it.
  vec3 lamp = normalize(vec3(vec2(-6.69,9.05)-p,9.3));
  float catchLight = pow(max(0.,dot(lamp,vec3(d,R.y))),49.);
  return col + vec3(.51,.62,.77)*sheen + vec3(1.35,.53,.17)*catchLight;
}

void poolLight(vec3 wp, out vec3 water, out float transmission) {
  vec2 p = (wp.xz-poolLip)*poolFrame;
  float radius = length(p-poolCentre);
  vec3 V = normalize(cameraPosition-wp);
  vec3 N = poolNormal(p);
  vec3 R = reflect(-V,N);
  float angle = clamp(dot(N,V),0.,1.);
  float F = .021 + .979*pow(1.-angle,5.);
  vec3 reflection = poolReflection(p,R);
  #ifdef KOI_PLANE
    if (uKoiReflect > .001) reflection = poolImage(wp,R,p,reflection);
  #endif
  float shade = textureLod(tKoi,p*.14,1.6).r;
  float seam = smoothstep(4.61,6.77,radius+.64*(shade-.5));
  float r = length(p-impact);
  float quiet = smoothstep(2.,6.61,r);
  vec3 deep = mix(vec3(.036,.109,.138),vec3(.006,.041,.053),quiet);
  deep *= .61+.71*shade;
  deep = mix(deep,vec3(.064,.079,.061)*(.47+.71*shade),seam);
  // Light returned by the shallow, stony bed, through the same
  // small surfaces as the reflected image and the refracted bodies.
  vec3 Tview = refract(-V,N,.7502);
  vec2 bed = p + (Tview.xz*poolFrame) * (.39-.16*seam) / max(.16,-Tview.y);
  float silt = textureLod(tKoi,bed*vec2(.61,.72),2.3).r;
  float chips = textureLod(tKoi,bed*1.25,2.6).r;
  vec3 hue = mix(vec3(.014,.046,.054),vec3(.21,.209,.147),smoothstep(.48,.67,silt));
  deep += hue * smoothstep(.22,.8,chips) * (.18+.76*seam);
  float T = (.15+.54*quiet) * exp(-.35/max(angle,.12));
  T *= 1.-.72*seam;
  water = mix((1.-T)*deep,reflection,F) * (1.-.69*seam);
  transmission = (1.-F)*T;
}
`;
