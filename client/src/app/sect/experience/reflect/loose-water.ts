import {
  BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial, Sphere, UniformsLib, UniformsUtils, Vector3, type IUniform,
} from "three";
import { CASCADE_LIGHT, CASCADE_PROFILE } from "@/lib/sect/cascade";
import { PLUNGE_GLSL, REBOUND_VERTEX } from "@/lib/sect/cascade-pool";
import { seededRandom } from "@/lib/sect/travel";
import { fallGlsl } from "@/lib/sect/waterfall";
import { enableFogEncodeOnce, getNoiseTexture, SECT_LOOK_GPU, veilBlending } from "../materials";

const vertex = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 packet;
uniform float uTime;
varying vec2 vStrip;
varying vec3 vLife;
varying float vSurface;
${fallGlsl()}
${PLUNGE_GLSL}
${REBOUND_VERTEX}
${CASCADE_LIGHT}

// Inverse of sectFallSeconds. Use elapsed time to place a piece of
// detached water, as opposed to following a static vertical texture.
float fallMetres(float t) {
  float u = (t + SECT_FALL_T0)*SECT_FALL_G/SECT_FALL_VT;
  float q = log(.5*(exp(u) + exp(-u)));
  return max(0.,q*SECT_FALL_VT*SECT_FALL_VT/SECT_FALL_G - SECT_FALL_S0);
}

// Return (a,h,o,coverage) in the frame of the pour.
vec4 freeSpray(float channel, float tau, float tail) {
  float release = uTime-tau;
  float below = fallMetres(tau);
  float launch = 2.34*channel;
  float spray = smoothstep(1.3,23.,below);
  float pulse = cascadePulse(release);
  vec2 agitation = cascadeKick(release, launch);
  float spread = (.16+.46*packet.z) * channel;
  float speed = 1.53+1.04*packet.y;
  vec2 velocity = vec2(spread,speed) + vec2(.23,.32)*agitation;
  vec2 centre = vec2(launch-.76,-.71);
  centre += velocity * ((1.-exp(-.117*tau))/.117);
  centre += (agitation + vec2(.15*channel,.42)*(pulse-.94))*spray;
  centre.x += spray*(.093*sin(tail)+.031*sin(2.67*tail));
  float full = smoothstep(1.,9.,below);
  return vec4(centre.x,.9-below,centre.y,full);
}

// The projecting corner of the shelf reaches z=4.04 on the west.
// Its edge turns that part of the stream outwards, while the rest
// can leave directly. Wind drag narrows the fan before it lands.
float aroundSpur(vec2 start, float layer, float age) {
  float reach = max(0.,4.04+.19*layer-start.y);
  return reach*(1.-smoothstep(-3.42,-2.65,start.x))*(1.-smoothstep(.13,1.44,age));
}

// Slower water shoots away at a tangent after the first collision.
// The second population is short parabolic splashes around that foam.
vec4 splitWater(float channel, float age, float tail, bool splash) {
  float release = uTime - age - strikeTime;
  vec2 kick = cascadeKick(release,channel);
  float press = spillPulse(release);
  float sideways = spillSpeed.x + .95*channel + .41*(packet.z-.5);
  float fwd = spillSpeed.y + 2.41*(packet.y-.5);
  float up = -5.34 - 4.39*packet.z;
  if (splash) {
    sideways = channel*2.93;
    fwd = 1.89+4.4*packet.z;
    up = -1.4+5.29*packet.y;
  }
  float drag = spillTravel(age);
  vec2 push = vec2(sideways,fwd) + kick*.65 + vec2(-.16,.51)*(press-.94);
  vec3 p = spillStart + vec3(.28*channel,-.13,.79*(packet.w-.5));
  if (!splash) p.z += aroundSpur(p.xz,packet.z,age);
  p.xz += push * drag + vec2(.124,.13)*sin(tail)*min(age,1.);
  p.y += up*age - .5*SECT_FALL_G*age*age;
  float fade = smoothstep(.0,.046,age);
  if (splash) fade *= 1.-smoothstep(.47,.97,age);
  return vec4(p,fade*press);
}

// The spill separates into a fan of sheets as it leaves the spur. One
// skips forward across the main stream, the others land further left.
// They share a root and a pressure clock with the detached drops above.
vec4 fanWater(float age, float channel, float layer, bool turning) {
  float release = uTime-age-strikeTime;
  float pulse = spillPulse(release);
  vec2 kick = cascadeKick(release,channel+.73*layer);
  bool skip = layer > 1.;
  vec2 push = spillSpeed + vec2(.86*channel + .34*(layer-.5),1.76*(layer-.5)+.43*channel);
  if (skip) push = vec2(.63+1.11*channel,3.21-.53*channel);
  push += 1.09*kick + vec2(-.26,.7)*(pulse-.94);
  vec3 p = spillStart + vec3(.53*channel+.23*(layer-.5),-.12*channel,.42*(layer-.5));
  p.z += aroundSpur(p.xz,layer,age);
  float down = spillDown+.61*channel+(skip ? 1.92 : 0.);
  vec2 travel = push*spillTravel(age);
  if (age<0.) {
    // Follow the incoming curtain to the rock, matching the launch
    // tangent and speed at age zero. At the shoulder the water slows
    // from the free-fall speed and turns over the edge of the rock.
    float u = -age/.124;
    vec2 source = cascadeKick(release,-1.31+.72*channel);
    vec2 incoming = vec2(p.x-.24+.29*channel,2.92+.24*layer) + vec2(.41,1.08)*source;
    p.xz = mix(p.xz+travel,incoming,smoothstep(0.,1.,u));
    p.y -= age*mix(down,strikeSpeed,.5*u);
  } else {
    p.xz += travel;
    p.y -= (down+.5*SECT_FALL_G*age)*age;
  }
  float fade = turning ? smoothstep(-.124,-.05,age)*(1.-smoothstep(0.,.19,age))
    : smoothstep(.0,.049,age);
  if (skip) fade *= 1.-smoothstep(.47,1.34,age);
  return vec4(p,fade*pulse);
}

void main() {
  // A shared cycle along each ribbon. The tail has disappeared by
  // the next release. x stores signed direction and population.
  bool split = packet.x > 1.5;
  bool splash = packet.x > 4.5;
  bool fan = packet.x > 7.5;
  bool rebound = packet.x > 11.5;
  bool turning = packet.x == 10.;
  float channel = packet.x - (splash ? 6. : split ? 3. : 0.);
  float period = split ? (splash ? 1.14 : 2.16) + .42*packet.y : 3.87 + 1.04*packet.y;
  float stepAge = fract(packet.w + uTime/period)*period;
  float span = (.036 + .214*packet.z*packet.z)*(splash ? .39 : split ? .68 : 1.);
  float tau = max(0.,stepAge - position.y*span);
  if (fan) tau = turning ? mix(-.124,.19,position.y) : position.y*(spillTime+.13);
  float tail = packet.w*19.3 + tau*6.01 - 4.8*position.y;
  vec4 track;
  float settled = 0.;
  if (rebound) track = splashStrip(packet,position.xy,uTime,settled);
  else if (fan) track = fanWater(tau,position.x,packet.y,turning);
  else if (split) track = splitWater(channel,tau,tail,splash);
  else track = freeSpray(channel,tau,tail);
  vec2 world = mat2(.75939988,.65062418,-.65062418,.75939988)*track.xz;
  vec3 p = vec3(214.082+world.x,296.005+track.y,-1346.046+world.y);
  vec3 ray = p - cameraPosition;
  float dist = length(ray);
  float range = 1.-smoothstep(137.,237.,dist);
  if (rebound) {
    vStrip = position.xy;
    vLife = vec3(packet.w*23.1+packet.z*14.3,track.w*range,3.+settled);
  } else if (fan) {
    vStrip = vec2(position.x,tau);
    vLife = vec3(packet.y,track.w*range,2.);
  } else {
    vec2 side = normalize(vec2(-ray.z,ray.x)+vec2(.0001));
    float width = (.023+.081*packet.z*packet.z)*(.79+.25*sin(tail+.26));
    width *= splash ? 1.41 : split ? 1.68 : 1.;
    float cover = max(width,.00084*dist);
    p.xz += side*position.x*cover;
    vStrip = position.xy;
    vLife = vec3(packet.z*6.8+packet.y*31.2, track.w*range*width/max(.0001,cover), split ? 1. : 0.);
  }
  vCascadeLight = cascadeLight(p);
  vSurface = track.y-.9+cascadeDrop;
  vec4 mvPosition = viewMatrix*vec4(p,1.);
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}
`;

const fragment = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
varying vec3 vCascadeLight;
varying vec2 vStrip;
varying vec3 vLife;
varying float vSurface;
uniform float uTime;

vec4 veil() {
  vec2 p = vStrip;
  float wobble = texture2D(tNoise,vec2(p.x*.26,p.y*1.03-fract(uTime*1.03))+.62*vLife.x).r;
  vec2 st = vec2(p.x*.41+.37*wobble,p.y*2.43-fract(uTime*2.43));
  float n = texture2D(tNoise,st + .24*vLife.x).r;
  float q = texture2D(tNoise,vec2(st.x*2.89,p.y*6.08-fract(uTime*6.08))+.29*wobble).r;
  float flux = .47*wobble+.33*n+.2*q;
  float edge = 1.-smoothstep(.13,.92,abs(p.x+.51*(n-.5))+.69*(wobble-.5));
  float cover = smoothstep(.32,.68,flux+.24*(q-.5));
  float a = (.077+.61*cover)*edge*vLife.y*(1.-smoothstep(.83,1.,abs(p.x)));
  float birth = 1.-smoothstep(.0,.31,p.y);
  a *= (vLife.x > 1. ? .73 : 1.) * (.81+.48*birth);
  vec3 aerated = vec3(.68,.79,.92)*(.34+.68*flux+.31*cover+.18*birth);
  return vec4(aerated,a);
}
vec4 filament() {
  vec2 uv = vec2(.53,.21)*vLife.x+vStrip*vec2(.079,.48);
  float fluid = texture2D(tNoise,uv).r;
  float beads = texture2D(tNoise,uv*2.43+.11).r;
  float density = smoothstep(.29,.69,fluid*.7+beads*.3);
  float body = mix(.025+.37*density,.11+.61*density,vLife.z);
  body *= .27+.73*smoothstep(.14,.66,beads);
  float crossSection = 1.-smoothstep(.08,1.,abs(vStrip.x)+(beads-.5)*.54);
  float thinning = smoothstep(0.,.11,vStrip.y)*(1.-smoothstep(.28,1.,vStrip.y));
  float a = body * crossSection * thinning * vLife.y;
  vec3 light = vec3(.58,.73,.9)*(.54+.43*density+.28*beads);
  return vec4(light,a);
}
vec4 crest() {
  float foam = vLife.z-3.;
  vec2 uv = vec2(.13,.27)*vLife.x+vStrip*vec2(.21,.69);
  float swell = texture2D(tNoise,uv).r;
  float bubbles = texture2D(tNoise,uv*3.43+.54*swell).r;
  float holes = texture2D(tNoise,uv*8.62-.19*bubbles).r;
  float fill = smoothstep(.29,.69,.49*swell+.31*bubbles+.2*holes);
  float border = abs(vStrip.x+.43*(swell-.5))+.71*(bubbles-.5);
  float shoulder = 1.-smoothstep(.13,.94,border);
  float taper = smoothstep(.0,.19,vStrip.y)*(1.-smoothstep(.53,1.,vStrip.y));
  float air = smoothstep(.42,.69,bubbles+.27*(holes-.5));
  float body = mix(.082+.61*fill,.56*fill*air,foam);
  float a = vLife.y*body*shoulder*taper*(.42+.73*air);
  vec3 light = vec3(.64,.76,.89)*(.47+.51*fill+.34*air+.18*holes);
  return vec4(light,a);
}
void main() {
  vec4 layer = vLife.z>2.5 ? crest() : vLife.z>1.5 ? veil() : filament();
  // The bottom pair of rows spans several metres on low. Clip at the
  // waterline per fragment to avoid a gap just above the pool.
  if (vLife.z<2.5) layer.a *= smoothstep(-.13,.53,vSurface);
  if (layer.a < .004) discard;
  layer.rgb *= mix(vCascadeLight,vec3(.77,.86,.96),vLife.z>.5 ? .54 : .23);
  gl_FragColor = layer;
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** Narrow filaments peeling away from the chute occupy different
 * trajectories in depth. One draw shares the film clock and noise. */
export function looseWater(time: IUniform<number>, low: boolean) {
  const stray = low ? 83 : 242, wing = low ? 77 : 234, drops = low ? 36 : 109;
  const layers = [0,.5,1,1.5];
  const rebound = low ? 72 : 213;
  const filaments = stray + wing + drops;
  const landing = filaments + 2*layers.length;
  const strips = landing + rebound;
  const samples = low ? 6 : 11;
  const positions = new Float32Array(6 * samples);
  const indices = new Uint16Array((samples - 1) * 6);
  const packet = new Float32Array(4 * strips);
  const random = seededRandom(418);
  for (let i = 0; i < samples; ++i) {
    const t = i / (samples - 1);
    positions.set([-1, t, 0, 1, t, 0], i * 6);
    const j = i * 2;
    if (i) indices.set([j - 2, j - 1, j, j, j - 1, j + 1], (i - 1) * 6);
  }
  for (let i = 0; i < filaments; ++i) {
    // Concentrate the strands near the margins of the sheet.
    const u = random() * 2 - 1;
    const channel = Math.sign(u) * (1 - (1 - Math.abs(u)) ** 1.75);
    const group = i < stray ? 0 : i < stray + wing ? 3 : 6;
    packet.set([group+channel, random(), random(), (i * .61803398875) % 1], i * 4);
  }
  // A short second span resolves the sharp change of velocity at
  // the rock. Keep the longer downstream part at the usual density.
  layers.forEach((layer,i) => packet.set([9,layer,0,0, 10,layer,0,0],4*(filaments+2*i)));
  // A quarter of these bursts belong to the side plunge. Stagger both
  // the source and the phase so the smaller tier keeps every centre.
  for (let i = 0; i < rebound; ++i) {
    const source = i%4===0 ? 2 : i%4===1 ? 0 : 1;
    packet.set([12+source+random(), random(), random(), (i*.61803398875)%1],
      4*(landing+i));
  }
  const geo = new InstancedBufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("packet", new InstancedBufferAttribute(packet, 4));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.instanceCount = strips;
  geo.boundingSphere = new Sphere(new Vector3(211, 273.4, -1342.1), 27.5);
  const mat = new ShaderMaterial({
    name: "sect.abode.filaments", transparent: true, depthWrite: false, side: DoubleSide, fog: true,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      uCascadeProfile: { value: CASCADE_PROFILE },
      uTime: time, tNoise: { value: getNoiseTexture() }, uSectLook: SECT_LOOK_GPU.uSectLook,
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
  mat.forceSinglePass = true;
  enableFogEncodeOnce(mat);
  veilBlending(mat);
  const mesh = new Mesh(geo, mat);
  mesh.name = mat.name;
  mesh.renderOrder = 2.25;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}
