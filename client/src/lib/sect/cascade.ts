import { glslFloat } from "./glsl";
import { FALL, fallSeconds, fallSpeed } from "./waterfall";

// Seconds of flight from the water in the notch to the mean pool level.
// The same pressure fronts leave each of the three sheets, pass through
// the detached water and arrive in the boil below.
export const CASCADE_LEVEL = 249.82;
export const CASCADE_DROP = 296.005 + .9 - CASCADE_LEVEL;
export const CASCADE_TIME = fallSeconds(CASCADE_DROP);
// The mean of the measured termini of the three curtains, and their
// horizontal bearing, in the frame of the lip. The foam grid's first
// axis points along this bearing, the pool's first axis runs across.
export const CASCADE_FOOT = { across: .318331, out: 4.993267 };
export const CASCADE_BEARING = { across: -.00827492, out: .99996576 };

// In the frame of the surveyed lip, (across, up, out), the tip of
// the projecting ledge clips the outside of the first curtain.
export const SPUR = { across: -2.91, up: -24.38, out: 2.71 };
const STRIKE = .9 - SPUR.up;
export const STRIKE_TIME = fallSeconds(STRIKE);

// The downstream edge must pass *through* the receiving surface. The
// packed foot ends 18–20 cm above it. Terminate in the water, leaving
// room for the trough between the two boils.
export const PLUNGE = .91;
export const PLUNGE_START = CASCADE_DROP - 3.45;

/** Time and horizontal travel from the rock, with a different initial
 * vertical speed and more wind drag than the main jet. */
export const SPILL = { down: 6.31, lateral: -.95, forward: 3.21, drag: .29, lift: .39, reach: .84 };
const spillDrop = SPUR.up + SPILL.lift + CASCADE_DROP - .9;
export const SPILL_TIME = (Math.sqrt(SPILL.down ** 2 + 2 * FALL.g * spillDrop) - SPILL.down) / FALL.g;
export const spillTravel = (t: number) => -Math.expm1(-SPILL.drag * t) / SPILL.drag;
export const SPILL_FOOT = {
  across: SPUR.across + SPILL.lateral * spillTravel(SPILL_TIME),
  out: SPUR.out + SPILL.reach + SPILL.forward * spillTravel(SPILL_TIME),
};

export const CASCADE_FLOW = /* glsl */ `
const float cascadeTime = ${glslFloat(CASCADE_TIME)};
const float cascadeDrop = ${glslFloat(CASCADE_DROP)};
const vec2 cascadeFoot = vec2(${glslFloat(CASCADE_FOOT.across)},${glslFloat(CASCADE_FOOT.out)});
const vec2 cascadeBearing = vec2(${glslFloat(CASCADE_BEARING.across)},${glslFloat(CASCADE_BEARING.out)});
const float plungeStart = ${glslFloat(PLUNGE_START)};
const float plungeDepth = ${glslFloat(PLUNGE)};
const vec3 cascadeSpur = vec3(${glslFloat(SPUR.across)},${glslFloat(SPUR.up)},${glslFloat(SPUR.out)});
const float strikeTime = ${glslFloat(STRIKE_TIME)};
const float strikeDrop = ${glslFloat(STRIKE)};
const float strikeSpeed = ${glslFloat(fallSpeed(STRIKE))};
const float spillTime = ${glslFloat(SPILL_TIME)};
const vec2 spillFoot = vec2(${glslFloat(SPILL_FOOT.across)},${glslFloat(SPILL_FOOT.out)});
const vec2 spillSpeed = vec2(${glslFloat(SPILL.lateral)},${glslFloat(SPILL.forward)});
const vec3 spillStart = cascadeSpur + vec3(0.,${glslFloat(SPILL.lift)},${glslFloat(SPILL.reach)});
const float spillDown = ${glslFloat(SPILL.down)};
const float spillDrag = ${glslFloat(SPILL.drag)};
const float spillDrop = ${glslFloat(spillDrop)};
const float spillGravity = ${glslFloat(FALL.g)};
float spillTravel(float t) {
  return (1.-exp(-spillDrag*t))/spillDrag;
}
float cascadePulse(float release) {
  return .94 + .144*sin(release*2.26) + .118*sin(release*4.03+.68)
    + .049*sin(release*7.65-1.3);
}
// Launch velocity waves follow the lip. Each bulge remembers the
// time and part of the lip where it started for the entire fall.
vec2 cascadeKick(float release, float a) {
  float side = .18*sin(release*3.7+a*2.1) + .21*sin(release*2.1+a*.28+.83);
  float outflow = .12*sin(release*6.3-a*1.92-.2) + .15*sin(release*3.5+.81*a);
  return vec2(side,outflow);
}

// The westward surge at the edge of the rear curtain (a = -2.06 m)
// throws more water onto the spur. Carry that same change in discharge
// all the way to the side boil and its returning waves.
float spillPulse(float release) {
  float intoRock = -cascadeKick(release,-1.36).x;
  return cascadePulse(release)*(.79+.42*smoothstep(-.31,.31,intoRock));
}

// A nappe is still attached at the lip. Its channels gather under the
// two hollows, before trapped air breaks them into a much wider stream.
// Transport the velocity perturbation of each slice with horizontal drag.
// The exposed outside sheet tears away earlier than the dense one.
vec2 cascadeDrift(float release, float age, float d, float a, vec3 seed) {
  float gather = smoothstep(.24,5.8,d) * (1.-smoothstep(9.,25.,d));
  float spread = smoothstep(21.,46.,d);
  vec2 velocity = cascadeKick(release, .66*a);
  velocity += .62*seed.z*cascadeKick(release+seed.x, a*.94);
  float pressure = cascadePulse(release)-.94;
  velocity += vec2(.12*a,.52)*pressure;
  float drag = (1.-exp(-.29*age))/.29;
  vec2 shift = velocity * drag;
  shift.x += a*(-.51*gather+.14*spread);
  shift.x -= (.24+.16*seed.z)*gather;
  // A transverse ridge divides each layer in depth. Adjacent channels
  // overlap from the west but separate again in a view from the east.
  shift.y += .32*sin(2.38*a+.69*seed.z+.7*pressure)*smoothstep(.03,7.,d);
  return shift;
}
`;

/** Signed depth of the two rock silhouettes seen from the sides of
 * the ravine. One pair per metre, starting at h = -55. The canonical
 * high ledges define the same light on low. abode.test.ts projects
 * all the actual triangle edges to reproduce this compact profile.
 * Store centimetres here, supply metres to the vertex programs. */
export const CASCADE_PROFILE = new Float32Array([
  133,295, 110,337, 125,363, 121,365, 139,336, 160,295, 225,203, 323,69,
  405,41, 351,50, 293,78, 277,148, 282,154, 254,208, 152,228, 110,252,
  116,283, 137,335, 138,366, 250,387, 386,414, 428,410, 455,408, 443,363,
  422,338, 449,319, 465,266, 498,233, 502,157, 488,135, 472,73, 359,106,
  311,93, 235,106, 224,115, 102,64, 191,48, 166,28, 189,20, 218,81,
  213,126, 182,154, 171,162, 185,189, 150,173, 146,179, 96,82, 104,55,
  118,25, 91,-55, 61,-61, 45,-19, -12,-19, -42,-27, -24,-35, -90,-32,
  -213,-102, -248,-39, -309,-32, -322,-125, -326,-104, -342,-85, -325,-141, -322,-161,
].map(cm => cm * .01));

/** Project the actual moving position, including outwards drift, onto
 * both side planes. Block the grazing light from the left and the
 * broader, bluer opening above the opposite bank independently. */
export const CASCADE_LIGHT = /* glsl */ `
uniform vec2 uCascadeProfile[64];
varying vec3 vCascadeLight;
vec3 cascadeLight(vec3 p) {
  p -= vec3(214.082,296.005,-1346.046);
  float a = dot(p.xz, vec2(.75939988,.65062418));
  float o = dot(p.xz, vec2(-.65062418,.75939988));
  vec2 height = clamp(vec2(p.y+55.) + a*vec2(.54,-.9),.0,62.999);
  ivec2 i = ivec2(height);
  vec2 d0 = vec2(uCascadeProfile[i.x].x, uCascadeProfile[i.y].y);
  vec2 d1 = vec2(uCascadeProfile[i.x+1].x, uCascadeProfile[i.y+1].y);
  vec2 reach = vec2(o) + a*vec2(.13,-.5) - mix(d0,d1,fract(height));
  vec2 aperture = smoothstep(vec2(-.57,-1.23),vec2(.63,1.26),reach);
  return vec3(.214,.278,.381) + aperture.x*vec3(.636,.578,.51) + aperture.y*vec3(.192,.168,.149);
}
`;

/** From clear water to entrained air and separate droplets. Use metres
 * across the lip and time since release to advect all of the detail at
 * local stream speed. The pressure fluctuation is common to all three
 * layers, the eddies and the breakup of a thread are independent. */
export const CASCADE_SHEET = /* glsl */ `
varying vec3 vCascadeLight;

// At the lip the water is still a coherent film. Its curved surface
// reflects the opening in the gorge at grazing angles. Use the normal
// of the displaced sheet, softened around the bend between rows.
vec3 cascadeLip(vec3 col, vec3 face, float below, float flow, float ripple, float thread) {
  vec2 axis = vec2(.75939988,.65062418);
  mat2 chart = mat2(axis,vec2(-axis.y,axis.x));
  vec3 geometric = vec3(face.xz*chart,face.y).xzy;
  geometric = normalize(geometric+vec3(0.,1.e-8,0.));
  vec3 curve = normalize(vec3(0.,.64/(.36+sqrt(.01+below)),1.));
  if (dot(geometric,curve)<0.) geometric = -geometric;
  vec3 wrinkle = vec3(.42,.37,.31)*(vec3(thread,ripple,flow)-.5);
  vec3 n = normalize(mix(curve,geometric,.54)+wrinkle);
  vec3 V = -normalize(vec3(vView.xz*chart,vView.y).xzy);
  vec3 R = reflect(-V,n);
  float F = .021+.69*pow(1.-min(1.,abs(dot(n,V))),5.);
  float light = max(0.,dot(R,normalize(vec3(-.85,.71,.37))));
  vec3 sky = mix(vec3(.051,.076,.14),vec3(.66,.81,1.),smoothstep(-.29,.71,R.y));
  sky += vec3(.69,.81,.94)*pow(light,21.);
  float film = (1.-smoothstep(.19,3.46,below))*(.63+.46*thread);
  return mix(col,sky,F*film);
}

vec4 cascadeSheet(float below, float tau, vec4 bands, vec2 grain, float farMix, float cover) {
  float release = uTime - tau;
  float pulse = cascadePulse(release);
  float fall = clamp(below/cascadeDrop,0.,1.);
  float fanning = smoothstep(.09,4.83,below);
  float entrain = smoothstep(.013,.187,fall);
  float breakup = smoothstep(.56,.97,fall);
  float layer = vSeed.z;
  float veil = smoothstep(.65,1.,layer);
  float clump = bands.x;
  float ripple = bands.y;
  float strand = bands.z;
  float thread = bands.w;
  float broad = grain.x;
  float spray = grain.y;
  float u = vUv.x;
  // Broad rolls of water group many tiny streaks. Distort the cross
  // section in the travelling frame. The eddies and trailing spray are
  // carried by the same mass right up to the collision with the ledge.
  float age = max(0.,tau-strikeTime);
  float struck = smoothstep(.0,.29,age);
  vec2 flow = vec2(u*.81+.37*layer+.33*(broad-.5), tau*.48-fract(uTime*.48));
  float roll = textureLod(tNoise,flow,1.51+3.6*farMix).r;
  float surge = .69*(roll-.5) + .31*(clump-.5);
  float drift = .019*sin(2.1*release) + .016*sin(5.31*release-.7);
  float x = u + (drift + (broad-.5)*.11) * (.31+.72*fall)
    + (clump-.5)*(.053+.11*fall) + (ripple-.5)*.039
    + surge * (.084+.19*struck);
  vec4 tongues = vec4(.196,.374,.669,.843);
  vec4 span = vec4(.026,.097,.049,.021) * (.73+.27*pulse);
  span += vec4(.014,.044,.024,.009)*breakup;
  vec4 d = (vec4(x)-tongues)/span;
  vec4 jets = exp(-d*d);
  float flux = dot(jets,vec4(.39,1.32,.91,.17)) * pulse;
  float interior = 1.-smoothstep(.14,.49,abs(x-.5));
  float edge = smoothstep(0.,.047,min(u,1.-u));
  float shoulder = .93 + .33*(broad-.5) + .17*sin(release*3.47+u*13.);
  // Two deeper grooves in the sill feed coherent tongues. Air enters
  // at the sides of those tongues before the rest of the film breaks.
  float source = smoothstep(.08,1.27,below)*(1.-smoothstep(4.5,9.,below));
  float fresh = smoothstep(.21,.96,flux*shoulder+.31*(clump-.5));
  float bulk = mix(.92,flux*shoulder,max(fanning,.49*source));
  float bubbles = clamp(.32*clump+.12*ripple+.19*spray+.19*strand+.18*roll,0.,1.);
  float micro = .69*thread+.31*spray;
  float fleck = smoothstep(.44,.73,micro*.62+strand*.38);
  // Optical depth through a lobe. The clumps disperse in the last
  // quarter of the drop, where the air resistance is greatest.
  float mass = max(0.,bulk + (bubbles-.47)*(.86+1.57*entrain) + (micro-.5)*.51
    + surge*(.46+.72*struck));
  float tear = smoothstep(.18,.73,.41*clump+.38*strand+.21*micro);
  float column = (.032+.104*interior+.067*fleck) + mass*(1.42+1.2*fanning);
  column *= mix(1.,.47+.81*tear,breakup);
  column *= .72+.37*clamp(cover,0.,1.);
  column *= mix(1.,.52,layer)*mix(1.,.34,veil);
  float white = .32 + .46*smoothstep(.18,1.13,mass) + .28*tear + .14*fleck;
  white *= mix(.064,1.,entrain);
  white += source*fresh*(.58+.23*fleck)*(1.-entrain);
  // Inside the bend glassy ridges turn from the sky into the shadow of
  // the cleft. At the foot the same crests are completely aerated.
  float bend = 1.-smoothstep(.36,2.1,below);
  float shallow = smoothstep(.26,.82,ripple+.23*(micro-.5));
  vec3 glass = uGlass * (.53+.82*shallow+.19*interior);
  vec3 aerated = mix(vec3(.16,.246,.34),uFoam,clamp(white,0.,1.));
  aerated *= .63 + .38*bubbles + .08*shallow + .081*layer;
  aerated += uFoam*(.19*fleck+.12*spray)*(.23+.77*entrain);
  float shadow = smoothstep(.51,.95,u+.22*(broad-.5));
  float diffusion = .84 + .26*surge + .14*(broad-.5);
  aerated *= diffusion * (1.-.22*shadow);
  // The back curtain grazes the ledge on the left, whitening at the
  // impact. The mass removed here leaves as a separate, slower plume.
  float catchment = (1.-smoothstep(.155,.313,u)) * (1.-smoothstep(.13,.58,layer));
  float hit = catchment * exp(-abs(below-strikeDrop+.31)*1.19);
  aerated += uFoam * (.25+.49*bubbles) * hit;
  // Short scattering paths through the airborne drops blur the deep
  // occlusion beneath the spur. White water still faces the open gorge.
  float scatter = .11 + .22*struck + .16*mass/(1.+mass);
  aerated *= mix(vCascadeLight, vec3(.63,.7,.79), scatter + .35*hit);
  vec3 col = mix(aerated,glass,bend*(1.-.71*source*fresh));
  col += vec3(.42,.53,.59) * exp(-abs(below-.26)*4.31) * (.26+.73*shallow);
  float core = mix(.041,.31,farMix)*interior;
  float alpha = (1.-exp(-max(.01,column+core))) * mix(.33+.67*interior,1.,smoothstep(.09,.57,mass));
  alpha = mix(alpha,.025+.53*fleck,veil*.5);
  alpha *= 1.-.48*source*(1.-fresh);
  // Behind the spur, the splash catches the edge of the adjacent
  // curtain. Gaps open from the rock down, broadening in the wind and
  // filling with dispersed spray near the foot. A second lip trims
  // the extreme right of the back curtain.
  float downstream = smoothstep(strikeDrop-.43,strikeDrop+.38,below);
  float side = u + .16*(clump-.5) + .049*sin(4.32*release + 1.41*layer);
  float sweep = smoothstep(.0,.28,age)*(1.-smoothstep(.54,1.12,age));
  float trail = (1.-smoothstep(.174,.304+.16*sweep,side))*(1.-.43*layer);
  float leak = smoothstep(.43,.67,.57*strand+.32*clump+.11*micro);
  float wake = max(.985*catchment,trail*(.96-.52*leak));
  wake = max(wake,.91*smoothstep(.83,.977,u)*(1.-veil));
  alpha *= 1.-wake*downstream;
  alpha *= 1.-.35*sweep*(1.-leak)*(1.-smoothstep(.25,1.42,mass));
  float wash = smoothstep(.74,.95,fall);
  float aeratedFoot = smoothstep(.27,.62,.74*mass+.26*micro);
  col *= mix(1.,.51+.56*aeratedFoot,wash);
  alpha *= mix(1.,.26+.78*aeratedFoot,wash);
  // Turbulence breaks the front of each tongue at a different height.
  // Exchange coverage with the splashes rising out of the foam.
  float contact = .43+.91*strand+.37*(micro-.5);
  alpha *= smoothstep(-.21,contact,cascadeDrop-below);
  alpha *= edge;
  return vec4(col,alpha);
}
`;
