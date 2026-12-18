/**
 * Two orthographic views of the forge mobiles, with the axes shared
 * by the caster and the receiver. The lower half faces the dawn sun,
 * the upper half faces the softer, higher lamp. Angles and spectra
 * match the lights in full/live/forge.
 */
export const FORGE_FOCUS = [107.68, 104.6, -329.77] as const;
export const FORGE_WIDTH = 38;
export const FORGE_HEIGHT = 28;
export const FORGE_SUN = [-.943967485, .121869343, .306713629] as const;
export const FORGE_KEY = [-.847397561, .453990500, .275336158] as const;
export const FORGE_MODES = ["moving", "disc", "0"] as const;
export type ForgeMode = typeof FORGE_MODES[number];

export function forgeMode(search: string, detailed: boolean): ForgeMode {
  const forced = new URLSearchParams(search).get("forgeShadow");
  if (forced === "0" || forced === "disc") return forced;
  return detailed ? "moving" : "disc";
}

const chart = /* glsl */ `
const vec3 forgeOrigin = vec3(${FORGE_FOCUS.join(",")});
const vec3 forgeSun = vec3(${FORGE_SUN.join(",")});
const vec3 forgeKey = vec3(${FORGE_KEY.join(",")});
const vec2 forgeSpan = vec2(${FORGE_WIDTH}.0,${FORGE_HEIGHT}.0);

// Both lights have exactly the same azimuth. Transform a point into
// their common horizontal and individual vertical axes, in metres.
vec3 orbitSpace(vec3 p, vec3 l) {
  vec3 side = vec3(.309016994,0.,.951056516);
  vec3 d = p-forgeOrigin;
  return vec3(dot(side,d),dot(cross(l,side),d),dot(d,l));
}
`;

export const FORGE_DEPTH_VERTEX = chart + /* glsl */ `
attribute float groupIndex;
uniform mat4 uMotion[12];
varying float vHeight;
varying float vDepth;
void main() {
  vec3 p = (uMotion[int(groupIndex)]*vec4(position,1.)).xyz;
  bool key = gl_InstanceID==1;
  vec3 q = orbitSpace(p,key?forgeKey:forgeSun);
  vec2 clip = q.xy/forgeSpan;
  vHeight = (p.y-94.)*.05;
  vDepth = q.z/48.+.5;
  gl_Position = vec4(2.*clip.x,clip.y+(key?.5:-.5),-q.z/24.,1.);
}
`;

// Depth testing picks the first surface along the ray. R stores the
// blocker's height, G stores coverage. Mips carry the first moment and
// fractional solid angle. A distant blade thinner than a pixel can
// still soften the penumbra, and the result never swims with the view.
export const FORGE_DEPTH_FRAGMENT = /* glsl */ `
varying float vHeight;
varying float vDepth;
void main() {
  // The ground needs the first moment in RG. For castings shadowing
  // themselves, height is ill-conditioned at the seven-degree sun.
  // BA stores distance toward the lamp to about three quarters of a mm.
  float d = clamp(vDepth,.0,1.)*255.;
  gl_FragColor=vec4(vHeight,1.,floor(d)/255.,fract(d));
}
`;

export const FORGE_RECEIVER = chart + /* glsl */ `
#define SECT_ORBIT
uniform sampler2D tOrbit;
uniform vec2 uOrbit; // opacity, atlas size
float selectArtifact(vec3 p, vec3 lamp, float row, float angle) {
  vec2 uv = orbitSpace(p,lamp).xy/forgeSpan;
  if (abs(uv.x)>.491 || abs(uv.y)>.491) return .0;
  vec2 st = vec2(uv.x+.5, .25+row*.5+.5*uv.y);
  // The first moment estimates the blocker depth across a small,
  // continuous footprint. Use a representative height over empty sky.
  float nominal = clamp((forgeOrigin.y-p.y)*angle/lamp.y,.071,1.13);
  float survey = max(.0,log2(uOrbit.y*nominal/forgeSpan.x));
  vec2 sample0 = textureLod(tOrbit,st,survey).rg;
  float h = 94.+20.*sample0.r/max(.006,sample0.g);
  h = mix(forgeOrigin.y,h,smoothstep(.04,.31,sample0.g));
  float radius = clamp((h-p.y)*angle/lamp.y,.036,1.18);
  float lod = clamp(log2(radius*uOrbit.y/forgeSpan.x)-.33,.0,4.63);
  // Soft disk reconstructed with a tent of filtered, phase-locked
  // taps. Both axes cover the same distance on the source plane.
  vec2 slope = vec2(radius/forgeSpan.x,.5*radius/forgeSpan.y);
  vec2 dx = vec2(.707,.259)*slope;
  vec2 dy = vec2(-.259,.707)*slope;
  vec2 coverage = textureLod(tOrbit,st,lod).rg*2.;
  coverage += textureLod(tOrbit,st+dx,lod).rg;
  coverage += textureLod(tOrbit,st-dx,lod).rg;
  coverage += textureLod(tOrbit,st+dy,lod).rg;
  coverage += textureLod(tOrbit,st-dy,lod).rg;
  float blocker = 94.+20.*coverage.r/max(.008,coverage.g);
  float border = 1.-smoothstep(.424,.491,max(abs(uv.x),abs(uv.y)));
  return (coverage.g/6.)*border*smoothstep(.006,.23,blocker-p.y);
}
vec2 artifactShadow(vec3 p) {
  if (uOrbit.x<=.0 || p.y<94. || p.y>112. || length(p.xz-forgeOrigin.xz)>68.) return vec2(.0);
  return uOrbit.x*vec2(selectArtifact(p,forgeSun,.0,.010472),selectArtifact(p,forgeKey,1.,.05236));
}
`;
// Four neighbouring texel centres with receiver-plane depth bias. Compare
// before interpolating. On a wide view the small grilles remain legible.
export const RELIC_SHADOW = chart + /* glsl */ `
uniform sampler2D tOrbit;
uniform vec2 uOrbit;
float watchRelic(vec3 p, vec3 normal, vec3 light, float row) {
  if (uOrbit.x<=.0) return 1.;
  vec3 pos=orbitSpace(p,light);
  vec2 uv=pos.xy/forgeSpan;
  if(max(abs(uv.x),abs(uv.y))>.49) return 1.;
  vec2 unit=vec2(uv.x+.5,.25+row*.5+.5*uv.y)*uOrbit.y-.5;
  vec2 base=floor(unit), f=unit-base;
  vec3 side=vec3(.309016994,0.,.951056516);
  vec2 plane=vec2(dot(normal,side),dot(normal,cross(light,side)));
  float frac=max(.115,dot(normal,light));
  float danger=.0;
  for(int j=0;j<4;j++) {
    vec2 k=vec2(float(j%2),float(j/2));
    vec4 tap=texelFetch(tOrbit,ivec2(base+k),0);
    vec2 w=mix(1.-f,f,k);
    float closest=(tap.b+tap.a/255.-.5)*48.;
    vec2 shift=(k-f)*forgeSpan*vec2(1.,2.)/uOrbit.y;
    float expected=pos.z-clamp(dot(shift,plane)/frac,-.28,.28);
    float edge=.006+.007/frac;
    danger+=w.x*w.y*tap.g*smoothstep(edge,edge+.029,closest-expected);
  }
  return 1.-uOrbit.x*danger;
}
`;
