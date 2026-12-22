import { WIND_GLSL } from "@/lib/sect/wind";

// The core keeps most of its momentum. The sheared fringe has a larger
// surface area for the breeze, and is carried farther down the valley.
export const GLACIER_WIND = WIND_GLSL + /* glsl */ `
vec2 iceOutflow(float age, vec3 seed, float across) {
  float released = uTime-age;
  float fog = seed.z;
  float pulse = sectGust(vec3(356.,282.,-990.),released);
  float spread = smoothstep(.23,4.84,age);
  float reach = spread*(.58+.51*fog);
  float broken = .46*sin(1.23*released+seed.x*6.9)+.23*cos(2.76*released-1.8*seed.x)
                 +.23*sin(4.65*released+across*.73)+.11*sin(7.36*released-2.79*seed.x);
  return reach*vec2(1.08+.97*broken-.29*pulse,1.46+2.37*broken+1.87*pulse);
}
`;

// Use the release time so a break stretches as it accelerates. Delay
// the airborne droplets to model drag. Noise at explicit mip
// levels remains valid inside the sheet selector in the shared shader.
export const GLACIER_SHEET = /* glsl */ `
vec4 iceSheet(float d, float age, float ends, float toward) {
  float seed = vSeed.x;
  float fine = vSeed.z;
  float veil = smoothstep(.75,.98,fine);
  float u = vUv.x;
  float t = age*(1.+.19*veil)-uTime;
  float lod = clamp(log2(max(1.,length(vView)*.012)),1.,5.);
  float breakup = smoothstep(11.,115.,d);
  float tear = smoothstep(2.1,39.,d);
  float roll = textureLod(tNoise,vec2(u*.33+seed*.87,t*.337+seed*.49),lod-.68).r;
  float mass = textureLod(tNoise,vec2(.81*u+seed*3.77,t*.542+.147*roll),lod-.13).r;
  float clump = textureLod(tNoise,vec2(1.26*u+seed+.311*mass,t*1.155+.071*roll),lod+.17).r;
  float spray = textureLod(tNoise,vec2(1.91*u+.38*clump+seed*4.12,t*2.396+.113*mass),lod+.65).r;
  float drift = textureLod(tNoise,vec2(1.62*u+.114*roll+1.43*seed,.411*t+.133*spray),lod+.31).r;
  float curl = (.186+.3*tear)*(roll-.5)+.226*(drift-.5)+.127*(clump-.5);
  float x = u+curl;
  float margin = smoothstep(.0,.193,min(u,1.-u));
  float flank = 1.-smoothstep(.13,.51,abs(x-.49));
  float cuts = textureLod(tNoise,vec2(.97*x+seed*6.25,t*.223+mass*.18),lod).r;
  float load = .31*mass+.256*clump+.089*cuts+.345*spray;
  float split = smoothstep(.51,.79,cuts)*(.33+.41*tear);
  float density = smoothstep(.24+.18*tear+.083*breakup,.624,load+.075*flank-.055*fine);
  float jet = flank*density*(1.-split);
  float spindrift = smoothstep(.342,.716,.33*roll+.33*clump+.34*drift);
  float air = tear*spindrift*(.17+.41*breakup)*(.23+.77*flank);
  float broken = jet*(1.-.65*breakup)+air*.31;
  float a = ends*margin*uOpacity*mix(broken,air*.83,veil);
  float light = smoothstep(15.,84.,d);
  float aerated = smoothstep(.36,.74,load+.18*tear);
  vec3 col = mix(uColor,uFoam,.24+.65*aerated+.11*veil);
  col *= mix(vec3(.32,.52,.68),vec3(1.,.985,.96),light);
  col += uSunColor*toward*.41*spindrift;
  return vec4(col,a);
}
`;
