import { FLAMES } from "./flames";
import { glslFloat } from "./glsl";

/** The slow motion of the plume, shared with its reflections. Fine curls
 * stay in the bounded volume and need no extra texture on the metal. */
export const PLUME_MOTION = /* glsl */ `
vec2 forgeDrift(float t) {
  return vec2(sin(t*3.25),cos(t*2.8))*.212;
}
float forgeSurge(float t) {
  return .116*sin(3.73*t+.9)+.058*sin(6.23*t);
}
`;

export const FORGE_FIRE = PLUME_MOTION + /* glsl */ `
const vec3 hearth = vec3(107.6764,96.2,-329.76886);
struct ForgeEmitter {
  vec3 center;
  vec3 light;
  float time;
};
ForgeEmitter forgeEmitter(float clock) {
  // World motion holds at zero when reduced. The visible fire holds at
  // a specific moment. Follow the drift one metre above the molten bath.
  float t = clock > .0 ? clock : ${glslFloat(FLAMES.stillTime)};
  float surge = forgeSurge(t);
  vec2 drift = forgeDrift(t-.4)*.505;
  vec3 center = vec3(.105+drift.x,6.96+surge,-.037+drift.y);
  return ForgeEmitter(center,vec3(4.62,1.327,.128)*(1.+surge),t);
}

// The broad fire above the bath. Approximate the chord of a reflected
// ray through its luminous core. The specular footprint grows both with
// distance and with roughness, softening and dimming the reflection.
float flameImage(ForgeEmitter flame, vec3 d, vec3 r, float rough) {
  vec3 offset = flame.center-d;
  float blur = rough*rough*length(offset);
  vec3 scale = 1./(vec3(1.91,1.11,1.91)+blur);
  vec3 ray = r*scale;
  float travel = max(.0,dot(offset*scale,ray)/max(.0001,dot(ray,ray)));
  vec3 closest = r*travel-offset;
  vec3 q = closest*scale;
  float chord = 1.-smoothstep(.24,1.29,dot(q,q));
  float root = smoothstep(5.83,6.17,d.y+r.y*travel);
  float gust = sin(dot(closest.xz,vec2(4.41,-1.93))+2.8*flame.time-2.3*closest.y);
  return chord*root*(1.+.33*gust)/(1.+1.17*blur);
}
`;
