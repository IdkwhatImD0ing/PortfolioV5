import { FAN_SURFACE } from "./banner-drape";
import { WIND_GLSL } from "./wind";

/**
 * Both lights share an azimuth of 162°. Project onto the arch facing
 * them. The other half of the ring casts out over the drop. A surface
 * sample on the flat bed sees either the 27° key (nearer than 20 m) or
 * the 7° sun, since a point of silk hangs between 2.7 and 8.6 m high.
 *
 * The light plate retains all poles, rails, architecture and skylight.
 * Only direct light through fabric is evaluated here, at the same time
 * and with the same drape as the visible standards. No new shadow pass.
 */
export const FAN_SHADOW = WIND_GLSL + FAN_SURFACE + /* glsl */ `
const vec2 fanLamp = vec2(-.95105652,.30901699);
const vec2 fanSide = vec2(-.30901699,-.95105652);

// x,y = fraction of the two lights obscured. z = distance to clear the
// old rigid silhouette on the sun's depth map. Its poles and
// wall still cast on the stone through the higher resolution plate.
vec3 fanCast(vec3 p, int i, float pixel, vec2 light) {
  vec4 mount = uFanMounts[i];
  vec2 arm = mount.xy, hook = fanHook(arm);
  vec2 h = hook-p.xz;
  float range = dot(h,fanLamp), offset = dot(h,fanSide);
  if(range<2. || abs(offset)>2.24) return vec3(0.);
  bool key = range < 20.1;
  // No need to unfold the cloth where the fixed architecture has
  // already blocked this light. Leave a few levels for WebP noise.
  if((key ? light.y : light.x)<.012) return vec3(0.);
  float slope = key ? .50952545 : .12278456;
  // tan(angular radius) / cos(elevation), from live/arena/index.json.
  // Include the receiver footprint and the filtering in the plate.
  float disk = range*(key ? .058819 : .010549);
  float rad = sqrt(disk*disk+.009+.29*pixel*pixel);
  float vertical = rad*(key ? 1.12233 : 1.00751);
  float depth = mount.z-p.y-range*slope;
  float body = 1.3*(3.*mount.w+.07);
  float hem = fanBar+body, tip = fanBar+1.26*body;
  float skip = key ? 0. : (range*1.008+2.)*
      (1.-smoothstep(1.22,1.95,abs(offset)))*smoothstep(-1.,-.42,depth)*
      (1.-smoothstep(tip+.34,tip+1.,depth));
  if(depth < -vertical-.41 || depth > tip+vertical+.42 ||
      abs(offset) > 1.26+rad) return vec3(0.,0.,skip);

  float d = clamp(depth,.0,tip);
  float width = .05+.45*clamp(d/fanBar,.0,1.);
  float seed = float(i)*2.39996323+.73;
  float time = uSectTime*uSectSwayOn;
  vec2 uv = vec2(width,d/1.3-.455);
  vec3 a = fanPoint(vec2(-uv.x,uv.y),mount,seed,hook+fanCourt.xz,time,uSectSwayOn).xyz;
  vec3 b = fanPoint(uv,mount,seed,hook+fanCourt.xz,time,uSectSwayOn).xyz;
  vec2 L = arm*a.x+fanPerp(arm)*a.y;
  vec2 R = arm*b.x+fanPerp(arm)*b.y;
  float lo = dot(L,fanSide)+offset, hi = dot(R,fanSide)+offset;
  float across = abs(hi-lo)>.0001 ? clamp(-lo/(hi-lo),.0,1.) : .5;
  d = depth+mix(a.z-slope*dot(L,fanLamp),b.z-slope*dot(R,fanLamp),across);
  // The two narrow braids widen the shoulder. The three points
  // progressively uncover the source at the bottom of the panel.
  float braid = .083*abs(hi-lo)*smoothstep(.38,.64,d)*(1.-smoothstep(.48,.657,d/tip));
  float tails = clamp((d-hem)/(.26*body),.0,1.);
  float height = smoothstep(-vertical,vertical,d)-smoothstep(tip-vertical,tip+vertical,d);
  float cover = smoothstep(-rad,rad,braid-min(lo,hi))-smoothstep(-rad,rad,-braid-max(lo,hi));
  float shade = (.934-.792*tails)*height*cover;
  return key ? vec3(0.,shade,.0) : vec3(shade,.0,skip);
}

vec3 fanShadow(vec3 p, float pixel, vec2 light) {
  // Invert the ring on the up-light side. The hook radius is
  // hypot(32.2,1.53). Slot 27.17394 is directly under the light.
  float lateral = dot(p.xz,fanSide);
  float slot = 27.173938-6.69022575*asin(clamp(lateral*.031020902,-1.,1.));
  int i = clamp(int(slot+.5),17,37);
  // At oblique angles the projected intervals can overlap.
  int radius = abs(lateral)>18. ? 1 : 0;
  vec3 s = vec3(0.);
  for(int j=i-radius; j<=i+radius; ++j) {
    vec3 t = fanCast(p,j,pixel,light);
    s.xy = 1.-(1.-s.xy)*(1.-t.xy);
    s.z = max(s.z,t.z);
  }
  return s;
}
`;
