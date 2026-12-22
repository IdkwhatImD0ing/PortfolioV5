import { CASCADE_FLOW } from "./cascade";
import { glslFloat as f } from "./glsl";
import { skirtRadius, WATERFALL_FX } from "./water";

// Surveyed sheet width and maximum separation of the three termini.
// The foam mesh and rebounding water share this profile, even with
// the smallest set of strips and no reflection pass.
export const POOL_JET = { width: 5.911247, spread: 1.342943 };
const S = WATERFALL_FX.skirt;

/** The film, lip and mist follow one pressure history. Positions here
 * use the foam grid's local frame, first axis downstream, in metres. */
export const PLUNGE_GLSL = /* glsl */ `
${CASCADE_FLOW}
const mat2 wfxPourFrame = mat2(.75939988,.65062418,-.65062418,.75939988);
const mat2 wfxFlowFrame = mat2(cascadeBearing,vec2(-cascadeBearing.y,cascadeBearing.x));
const vec2 wfxSide = spillFoot - cascadeFoot;
const vec2 wfxSideFlow = wfxSide * wfxFlowFrame;
const float wfxWidth = ${f(POOL_JET.width)};
const float wfxRadius = ${f(skirtRadius(POOL_JET))};
float wfxSplit( vec2 foot ) {
  vec2 anchor = vec2(214.082,-1346.046) + wfxPourFrame * cascadeFoot;
  return 1. - smoothstep(.05,.32,distance(foot,anchor));
}

// Three uneven centres of upwelling. Near the water the side jet has
// lost its initial kick to air drag, but still wanders several tenths
// of a metre. Its origin follows the same kick as the airborne fan.
vec2 wfxSideDrift(float t) {
  float release = t-strikeTime-spillTime;
  vec2 kick = cascadeKick(release,.365);
  return (kick+vec2(-.23,.63)*(spillPulse(release)-.94))*wfxFlowFrame;
}
vec2 wfxSource(float t, float source) {
  if (source>1.5) return wfxSideFlow+wfxSideDrift(t);
  vec2 c = source>.5 ? vec2(.63,1.08) : vec2(.27,-1.16);
  return c + cascadeKick(t-cascadeTime,source>.5 ? -.49 : .66)*wfxFlowFrame;
}
float wfxHeave(vec2 flow, float radius, float width, float split, float t) {
  // Surface height at the centre cannot depend on the polar angle.
  float crossJet = sin(flow.y*3.6 + t*1.7);
  float boil = sin(flow.y*2.47 - t*3.3)*sin(flow.x*3.4 + t*2.92);
  float pressure = cascadePulse(t-cascadeTime-.41*length(flow));
  float heave = 1.-smoothstep(.0,${f(S.boilOut)},radius);
  float y = heave*min(width/6.,1.5)*(.14*boil+.07*crossJet+.31*(pressure-.89));
  float side = length((flow-wfxSideFlow-wfxSideDrift(t))*vec2(.91,1.26));
  float pulse = spillPulse(t-strikeTime-spillTime-.67*side);
  float rebound = sin(6.26*side-8.35*t + 2.7*crossJet);
  return y + split*(1.-smoothstep(.17,2.48,side))*(.25*pulse+.13*rebound+.09*boil);
}
float wfxSurface(vec2 flow, float t) {
  float radius = length(flow)/wfxRadius;
  float mound = (1.-smoothstep(${f(S.boilIn)},${f(S.boilOut)},radius))*${f(Math.min(S.boilMax, S.boil * POOL_JET.width))};
  return ${f(S.lift)}+mound+wfxHeave(flow,radius,wfxWidth,1.,t);
}
`;

// Each strip follows a finite burst of aerated water from the plunge
// through the crest and out onto the pool. Units are metres and seconds.
export const REBOUND = {
  period: [2.89, 3.71], span: [.18, .47], up: [2.1, 5.76], maxGain: 1.09,
  out: [1.39, 3.37], drag: .73, lift: .63, foamLife: .91,
} as const;
const R = REBOUND;
export const REBOUND_VERTEX = /* glsl */ `
// Once the water re-enters, turn its remaining horizontal velocity
// into a broad raft of short-lived bubbles on the moving surface.
vec4 splashStrip(vec4 seed, vec2 strip, float t, out float settled) {
  float source = floor(seed.x)-12.;
  float period = mix(${f(R.period[0])},${f(R.period[1])},seed.y);
  float head = fract(seed.w + t/period)*period;
  float duration = mix(${f(R.span[0])},${f(R.span[1])},seed.z);
  float age = max(0.,head-strip.y*duration);
  float birth = t-head;
  float release = birth-(source>1.5 ? strikeTime+spillTime : cascadeTime);
  float pressure = source>1.5 ? spillPulse(release) : cascadePulse(release);
  // The same ribbon varies its direction and energy from one launch
  // to the next. All its vertices remember the time of that launch.
  vec2 impulse = sin(birth*vec2(5.17,3.42) + seed.zw*23.72);
  float branch = source>1.5 ? .74 : 1.;
  float angle = (fract(seed.x)-.5)*4.44 + .38*impulse.x;
  vec2 dir = vec2(cos(angle),sin(angle));
  vec2 right = vec2(-dir.y,dir.x);
  float strength = clamp(.97+.42*(pressure-.94)+.08*impulse.y,.73,${f(R.maxGain)})*branch;
  float up = mix(${f(R.up[0])},${f(R.up[1])},seed.z*seed.z)*strength;
  float lift = ${f(R.lift)}*branch;
  float speed = mix(${f(R.out[0])},${f(R.out[1])},seed.y)*strength;
  float flight = (up+sqrt(up*up+2.*spillGravity*lift))/spillGravity;
  float air = min(age,flight);
  float foam = max(0.,age-flight);
  float drag = ${f(R.drag)};
  float decel = exp(-drag*air);
  float slide = (1.-exp(-1.83*foam))/1.83;
  float run = speed*((1.-decel)/drag+decel*slide);
  float halfWidth = branch*(.12+.36*seed.y)*(.91+.25*impulse.y);
  float bend = .12*sin(6.03*strip.y+seed.w*43.)*air;
  vec2 p = wfxSource(birth,source) + dir*(branch*(.44+.67*seed.z)+run);
  p += right*(bend+strip.x*halfWidth*(.89+.62*air+1.66*foam));
  p += vec2(.57,.14*impulse.x)*foam;
  settled = smoothstep(flight-.21,flight,age);
  float y = lift+up*air-.5*spillGravity*air*air;
  // Break the last edge into the same heaving water that receives it.
  y = mix(y,wfxSurface(p,t)+.047,settled);
  float density = smoothstep(0.,.062,age)*(1.-smoothstep(.04,${f(R.foamLife)},foam));
  density *= (.77+.25*strength)*(1.-smoothstep(4.89,6.56,length(wfxFlowFrame*p+cascadeFoot-vec2(.04,8.95))));
  vec2 local = cascadeFoot + wfxFlowFrame*p;
  return vec4(local.x,.9-cascadeDrop+y,local.y,density);
}
`;
