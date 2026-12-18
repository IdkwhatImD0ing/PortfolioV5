/**
 * The low deck at y=-60 is still a solid, watertight floor. On High we
 * integrate up to that floor through an additional 94 m of stratus. This
 * texture holds optical properties only. Colour, wind, light direction,
 * line of sight and solid occlusion belong to the live scene.
 */
import { Data3DTexture, LinearFilter, RepeatWrapping, RGFormat, Uniform } from "three";
import { BANK_CEILING, BANK_DEPTH, BANK_FLOOR } from "@/lib/sect/clouds";

export const SEA_MIST = /* glsl */ `
uniform highp sampler3D tStratus;
uniform highp sampler3D tValley;
uniform float uSea;
uniform float uPhase;
uniform vec3 uSunBeam;
uniform vec3 uHighSky;

const float bankFloor = ${BANK_FLOOR.toFixed(1)};
const float bankTop = ${BANK_CEILING.toFixed(1)};
const float bankDepth = ${BANK_DEPTH.toFixed(1)};

vec2 inSun(vec3 p) {
  // Two coordinates perpendicular to the sun and the altitude where
  // the ray cuts the low sea. The terrain integral already includes
  // the sun's finite solid angle. Interpolate light, never a blocker.
  vec2 uv = (vec2(.309017*p.x+.951057*p.z,
      dot(p,vec3(.115903,.992546,-.037662))) + vec2(2262.5,198.5)) / vec2(3072.,384.);
  vec2 side = min(uv,1.-uv);
  float overlap = smoothstep(0.,.052,min(side.x,side.y));
  vec2 l = textureLod(tValley,vec3(uv,(p.y-bankFloor)/bankDepth),0.).rg;
  return mix(vec2(.03,.52),l,overlap);
}

vec4 stratus(vec3 eye,vec3 dir,float end,out vec2 moment) {
  moment=vec2(0.);
  if (uSea<=.0 || (dir.y>=.0 && eye.y>=bankTop)) return vec4(0.);
  // The camera skims the crests at the foot of the mountain. Integrate
  // both halves of the sky there so a bank can cross the horizon.
  float rise = max(abs(dir.y),.00001);
  float t = dir.y>=0. ? 20. : max(20.,(eye.y-bankTop)/rise);
  float farEdge = min(2420., (dir.y>=0. ? bankTop-eye.y : eye.y-bankFloor)/rise);
  float limit=min(end,farEdge);
  if(t>=limit) return vec4(0.);
  float forward=max(.0,dot(dir,SECT_SUN_DIR));
  float sunny=smoothstep(.012,.24,uSunBeam.r);
  vec3 diffuse=mix(uShade, uHighSky, .36)*mix(.77,.88,sunny);
  vec3 direct=mix(uLit,uRim,.32)*(.82+.25*sunny);
  float lobe=.29*pow(forward,6.)+.63*pow(forward,28.);
  float through=1., range=0., square=0.;
  vec3 sum=vec3(0.);
  vec3 drift=vec3(.618,.0,.347)*uTime;
  // Fix the cell length before clipping to a solid. Otherwise a rock far
  // behind a cloud moves every scattering point in front of the rock.
  float jitter=uPhase+.088*(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5);
  float span=max(2.95,(farEdge-t)/32.);
  float erosion=1.-smoothstep(7.,32.,span);
  for(int i=0;i<32;i++){
    if(t>=limit || through<.012) break;
    float ds=min(span,limit-t);
    float s=t+ds*jitter;
    t+=ds;
    vec3 p=eye+dir*s;
    vec3 q=p+drift;
    // Coordinates in the deck are X,Z,Y so that the third dimension
    // can clamp at the ceiling. Distort the horizontal repetition with
    // a wider period and sculpt the small breaking waves in metres.
    float roll=billow(q*vec3(.00048,.0031,.00049));
    vec3 uvw=vec3((q.xz+vec2(52.,34.)*roll)/1600.,(q.y-bankFloor+roll*24.)/bankDepth);
    vec4 sampleM=textureLod(tStratus,uvw,0.);
    sampleM *= 1.-smoothstep(21.,bankTop,p.y);
    if(sampleM.r<.002) continue;
    vec3 local=q*vec3(.0068,.0141,.0071);
    float puff=billow(local);
    float grain=billow(local.zxy*2.817 + drift.zxy*.0019)*erosion;
    float eddy=billow(local.yzx*5.756 + drift.zxy*.0042)*erosion;
    float density=max(0.,sampleM.r+(.49+.54*erosion)*puff+.46*grain+.20*eddy-.103)*smoothstep(.0,.28,sampleM.r);
    float alpha=1.-exp(-.117*density*ds);
    vec3 flux=clamp(sampleM.gba/sampleM.r,vec3(.0),vec3(1.));
    vec2 visibility=inSun(p);
    // The low sun sees a narrow celestial disc and a much larger, warm
    // patch of sky just above it. The ceiling is mostly in penumbra.
    vec3 rising=normalize(SECT_SUN_DIR+vec3(0.,.23,0.));
    float relief=(puff-billow(local+rising*vec3(.056,.116,.056)))*(.36+.64*erosion);
    float fringe=(grain-billow(local.zxy*2.817+drift.zxy*.0019+rising.zxy*vec3(.064,.064,.128))*erosion);
    float sky=flux.y;
    float beam=flux.x*visibility.x;
    float halo=flux.z*visibility.y;
    float head=clamp(.68*sky+.48*flux.z-.23*sampleM.r,.0,1.);
    // Across a broad, tilted cloud the lit crown sees the whole
    // western sky. Multiple scattering carries that light a short way
    // into the bank, unlike the direct beam at the lower horizon.
    float cap=smoothstep(.27,.93,head)*smoothstep(-45.,13.,p.y);
    float aureole=halo+.35*cap*(1.-halo);
    vec3 light=diffuse*vec3(.83,.94,1.14)*(.154+.50*sky);
    light+=direct*(.59*beam+.64*aureole+.075*sky+.13*head);
    light*=clamp(.95+1.13*relief+.37*fringe+.21*eddy,.51,1.65);
    light+=uRim*(.73*beam+.57*aureole+.043*head)*lobe*sunny;
    float hit=through*alpha;
    sum+=hit*light;
    through-=hit;
    range+=hit*s;
    square+=hit*s*s;
  }
  float a=1.-through;
  if(a<.0003)return vec4(0.);
  range/=a;
  moment=vec2(range,sqrt(max(36.,square/a-range*range)));
  // The distance to the first scattering point controls the aerial veil.
  // The water droplets already account for their own extinction.
  float od=sectHazeLayerDepth(eye.y,dir.y,range);
  vec3 air=sectHazeColor(uFogColor,dir);
  sum=mix(sum,a*air,1.-exp(-.89*od));
  return vec4(sum,a)*(uSea*(1.-smoothstep(1560.,2400.,range))*smoothstep(28.,69.,range));
}
`;

export const SEA_URL = "/sect/fx/cloud-sea.bin.gz?v=1fd6a2edd0ab";
export const SEA_SIZE = 160*160*24;
export const SEA_BYTES = 4*SEA_SIZE + 2*512*128*12;

export class SeaLight {
  readonly tStratus = new Uniform<Data3DTexture | null>(null);
  readonly tValley = new Uniform<Data3DTexture | null>(null);
  readonly uSea = new Uniform(0);
  private loaded = 0;

  install(bytes: Uint8Array, stamp: number) {
    if (bytes.byteLength !== SEA_BYTES) return false;
    const t = new Data3DTexture(bytes.subarray(0,4*SEA_SIZE), 160, 160, 24);
    const m = new Data3DTexture(bytes.subarray(4*SEA_SIZE), 512, 128, 12);
    m.format = RGFormat;
    t.name = "sect.stratus";
    t.wrapS = t.wrapT = RepeatWrapping;
    m.name = "sect.sun.valley";
    for (const tex of [t,m]) {
      tex.minFilter = tex.magFilter = LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
    }
    this.dispose();
    this.tStratus.value = t;
    this.tValley.value = m;
    this.loaded = stamp;
    return true;
  }

  advance(stamp: number) {
    if (!this.tStratus.value) return;
    const t = Math.min(1, Math.max(0, (stamp-this.loaded)/730));
    this.uSea.value = t*t*(3-2*t);
  }

  dispose() {
    this.tStratus.value?.dispose();
    this.tValley.value?.dispose();
    this.tStratus.value = this.tValley.value = null;
    this.uSea.value = 0;
  }
}
