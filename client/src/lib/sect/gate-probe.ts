// Baked by capture-gate.mjs + filter-gate.mjs. Every measuring point
// stores distance next to the radiance. Keep the centring, depth decoding,
// angular gutters and GGX levels identical for timber and steel.
export function gateProbeGlsl(columns: 1 | 2 | 6 = 6) {
  return /* glsl */ `
// Each shaft has four local probes and each probe provides
// three preintegrated roughness levels. The first stores sqrt(1/(1+d))
// in alpha, for d in metres measured along the corresponding ray.
vec2 glossUV(vec3 r) {
  return vec2(.5+atan(r.z,r.x+.0000001)*.159154943,
              .5-asin(clamp(r.y,-1.,1.))*.318309886);
}
vec3 glossProbe(vec3 r, vec3 delta, float rough, vec2 index) {
  vec2 size = vec2(textureSize(tGateReflection,0));
  vec2 stepUV = vec2(1./${columns}.,1./12.);
  vec2 home = index*stepUV + 4./size;
  vec2 scale = stepUV - 8./size;
  vec2 uv = glossUV(r);
  float a = textureLod(tGateReflection,home+scale*uv,0.).a;
  float inv = clamp((255.*a - 3.)/252.,0.,.85);
  float reciprocal = inv*inv/max(1.-inv*inv,.01);
  // Project the displaced origin onto the shell seen by the probe. Bound
  // the tangent shift at depth discontinuities such as the edge of a beam.
  vec3 d = (delta - r*dot(delta,r)) * reciprocal * uGateParallax;
  float t = dot(d,d);
  d *= inversesqrt(max(1.,t/.64));
  r = r*sqrt(max(.0,1.-dot(d,d))) + d;
  float level = clamp((rough-.16)/.145,0.,1.) + clamp((rough-.305)/.205,0.,1.);
  float i = min(floor(level),1.);
  vec2 pos = home + scale*glossUV(r) + vec2(0.,i/12.);
  vec3 lo = textureLod(tGateReflection,pos,0.).rgb;
  vec3 hi = textureLod(tGateReflection,pos+vec2(0.,1./12.),0.).rgb;
  return 4.*mix(lo*lo,hi*hi,level-i);
}
`;
}

export const STEEL_PROBE = /* glsl */ `
#define HAS_STEEL_PROBE
uniform sampler2D tGateReflection;
uniform float uGateParallax;
uniform float uSteel;
` + gateProbeGlsl(2) + /* glsl */ `
vec3 bladeMirror(vec3 p, vec3 ray, float rough) {
  float level = clamp((p.y-44.)/3.5,0.,2.9999);
  float i = floor(level), j = step(.0,p.x);
  vec3 delta = p-vec3(sign(p.x)*16.,44.+i*3.5,22.);
  vec3 lo = glossProbe(ray,delta,rough,vec2(j,i*3.));
  delta.y -= 3.5;
  vec3 hi = glossProbe(ray,delta,rough,vec2(j,(i+1.)*3.));
  return mix(lo,hi,smoothstep(.0,1.,level-i));
}
`;
