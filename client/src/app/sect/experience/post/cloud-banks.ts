/**
 * High only. Integrate the site's valley cloud field up to the world's
 * first solid surface. Same sun, haze, palette, drift clock and depth
 * texture as the sprite pass. The latter still draws steam, outlying
 * banks and the entire volume on a failed load or a cheaper tier.
 */
import {
  Data3DTexture,
  HalfFloatType,
  NearestFilter,
  RGFormat,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  Matrix4,
  Uniform,
  Vector2,
  type Camera,
  type Mesh,
  type PerspectiveCamera,
  type Scene,
  type ShaderMaterial,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { fogLibrary, type FogConstants } from "@/lib/sect/glsl";
import { SECT_ENV, veilBlending } from "../materials";
import { SEA_MIST, SEA_URL, SeaLight } from "./stratus";
import { DEPTH_GLSL, FullscreenPass, fullscreenMaterial } from "./ao";

const URL = "/sect/fx/cloud-banks.bin.gz?v=334cc0b436d0";
const CELLS = 192 * 96 * 320;
const TILE = 64;

function trace(fog: FogConstants) {
  return /* glsl */ `
precision highp float;
precision highp sampler3D;
${DEPTH_GLSL}
${fogLibrary(fog)}
layout(location=1) out vec2 moments;
uniform sampler3D tBanks, tLobes;
uniform mat4 uViewInv;
uniform vec3 uLit, uShade, uRim, uFogColor;
uniform float uOpacity, uTime;
uniform vec2 uShift;
varying vec2 vUv;

const vec3 lower = vec3(-683., -81., -1940.);
const vec3 sizeM = vec3(1440., 432., 2400.);
float billow(vec3 p) {
  return textureLod(tLobes, p, 0.).r - .5;
}
${SEA_MIST}
vec4 volume(vec3 eye, vec3 dir, float end) {
  // Clip before marching, including rays nearly parallel to a face.
  vec3 inv = mix(vec3(-1.), vec3(1.), step(vec3(0.),dir)) / max(abs(dir), vec3(1.e-6));
  vec3 a = (lower-eye)*inv, b = (lower+sizeM-eye)*inv;
  vec3 entry = min(a,b), exitD = max(a,b);
  float t = max(max(entry.x,entry.y), max(entry.z,16.));
  float limit = min(min(exitD.x,exitD.y), min(exitD.z,end));
  if(t>=limit)return vec4(0.);
  float alignSun = max(0.,dot(dir,SECT_SUN_DIR));
  float forward = pow(alignSun,5.);
  vec3 wind = vec3(.618, .043, .347)*uTime;
  float through=1., range=0., range2=0.;
  vec3 sum=vec3(0.);
  // The same substep on every frame. Filtered out by reconstruction.
  float shift=.25+.5*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0; i<88; ++i) {
    if(t>=limit || through<.014)break;
    float ds = min(clamp(.0138*t,3.29,12.8),limit-t);
    float s = t+shift*ds;
    vec3 p = eye+dir*s;
    vec3 tc = (p-lower)/sizeM;
    vec4 air=textureLod(tBanks,tc,0.);
    // A stores a conservative distance to the next occupied 2x2x2
    // brick in metres, including the support of the filter and warp.
    t+=max(ds,air.a*245.);
    if(air.a>.001)continue;
    vec3 q=(p+wind)*vec3(.00685,.0146,.00783);
    vec3 wav=vec3(billow(q),billow(q.zxy+vec3(.39,.62,.83)),billow(q.yxz+.478));
    vec4 sampleM=textureLod(tBanks,tc+wav*vec3(18.,12.,18.)/sizeM,0.);
    if(sampleM.r<.0018)continue;
    float fine=billow(q.yzx*2.69+vec3(.33,.496,.7)+wind.yzx*.0019);
    float wisps=billow(q.zxy*6.21+.16+wind.zxy*.0061);
    float n=wav.x+.58*fine+.28*wisps;
    float body=smoothstep(-.158,.218, n+sampleM.r*.365-.105);
    float density=sampleM.r*(.010+1.16*body)*clamp(1.+n*2.75,.05,1.73);
    float alpha=1.-exp(-.138*ds*density*uOpacity*smoothstep(16.,54.,s));
    vec2 directSky=clamp(sampleM.gb/sampleM.r,vec2(0.),vec2(1.));
    float direct=directSky.x, sky=directSky.y;
    float relief=.68*(wav.x-billow(q+SECT_SUN_DIR*.061))+.33*(fine-billow(q.yzx*2.69+vec3(.33,.496,.7)+wind.yzx*.0019+SECT_SUN_DIR.yzx*.077));
    float lambert=clamp(.26*sky+.68*direct+.46*relief+.066,0.,1.);
    vec3 lit=mix(uShade,uLit,lambert)*(.637+.319*sky+.255*relief);
    lit+=uRim*(.054+.39*forward)*direct*(1.-.52*body);
    float intercepted=through*alpha;
    sum+=intercepted*lit;
    range+=intercepted*s;
    range2+=intercepted*s*s;
    through-=intercepted;
  }
  float al=1.-through;
  if(al<.0002)return vec4(0.);
  // Air up to the mean scattering point. Weight in scattering order,
  // otherwise far banks cool the face of one just below the camera.
  range/=al;
  moments=vec2(range,sqrt(max(40.,range2/al-range*range)));
  float mist=sectHazeDepth(eye.y,dir.y,range);
  float sea=sectCloudDepth(eye.y,dir.y,range);
  sum=mix(sum,sectHazeColor(uFogColor,dir)*al,1.-exp(-mist));
  sum=mix(sum,SECT_CLOUD_FOG*al,1.-exp(-sea));
  return vec4(sum,al);
}
void main(){
  moments=vec2(0.);
  vec3 ray=sectViewPos(vUv+uShift*.5,1.);
  vec3 dir=normalize(mat3(uViewInv)*ray);
  vec3 eye=uViewInv[3].xyz;
  float limit=length(ray)*sectLinearZ(vUv);
  vec2 m;
  vec4 sea=stratus(eye,dir,limit,m);
  float edge=m.x+1.4*m.y;
  vec4 bank=volume(eye,dir,mix(limit,min(limit,edge),sea.a));
  vec4 sky=bank+(1.-bank.a)*sea;
  // Combine the first two moments as well as the radiance. Without this
  // step a narrow branch can disappear between the two cloud layers.
  if(sea.a>.0) {
    float f=sea.a*(1.-bank.a)/max(.000001,sky.a);
    float delta=moments.x-m.x;
    moments=vec2(mix(moments.x,m.x,f),
      sqrt(mix(moments.y*moments.y,m.y*m.y,f)+f*(1.-f)*delta*delta));
  }
  gl_FragColor=sky;
}
`;
}

const COMPOSE = /* glsl */ `
precision highp float;
${DEPTH_GLSL}
uniform sampler2D tScatter, tMoments;
uniform vec2 uRes, uShift;
uniform float uShare;
varying vec2 vUv;
void main(){
  // Read depth at the same centres as the trace. No colour leak
  // from a bright valley over a nearer rail or pine needle.
  float z=sectLinearZ(vUv);
  vec2 q=vUv*uRes-.5;
  vec2 f=fract(q), base=floor(q)+.5;
  vec4 fog=vec4(0.);
  float total=0., nearest=1e6;
  for(int i=0; i<4; ++i) {
    vec2 o=vec2(i%2,i/2), uv=(base+o)/uRes;
    vec2 w=mix(1.-f,f,o);
    float depth=sectLinearZ(uv);
    float diff=(depth-z)/(3.4+.032*z);
    float wi=(w.x*w.y+.0017)/(1.+diff*diff);
    fog+=textureLod(tScatter,uv,0.)*wi;
    total+=wi;
    nearest=min(nearest,depth);
  }
  if(fog.a<.00004*total)discard;
  // If none of the four coarse samples hit a slender object, depth
  // alone can't tell whether it is in front of the bank. Clip to the
  // measured scattering distances on the nearest ray. Otherwise thin
  // chains seen through the cloud turn into a black dotted line.
  float keep=1.;
  if (nearest > z*1.06) {
    vec2 m = textureLod(tMoments,vUv,0.).rg;
    float spread=max(m.y*1.68,6.);
    float portion=smoothstep(m.x-spread,m.x+spread,z*length(sectViewPos(vUv+uShift*.5,1.)));
    keep=mix(1.,portion,smoothstep(.06,.19,(nearest-z)/max(z,8.)));
  }
  gl_FragColor=vec4(fog.rgb/fog.a, (fog.a/total)*uShare*keep);
}
`;

const FORWARDED = ["uTime","uLit","uShade","uRim","uOpacity","uFogColor","uSectLook"];

function volumeData(data: Uint8Array, side: boolean) {
  const t = side
    ? new Data3DTexture(data.subarray(4 * CELLS), TILE, TILE, TILE)
    : new Data3DTexture(data.subarray(0, 4 * CELLS), 192, 96, 320);
  t.name = side ? "sect.cloud.detail" : "sect.cloud.field";
  if (side) {
    t.format = RedFormat;
    t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  }
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

// A pipeline rebuild on a quality ladder step should not fetch the
// valley again, or flash the old flat billboards in the new chain.
const kept = new WeakMap<Scene, MistVolume>();

async function fetchField(url: string, signal: AbortSignal) {
  const r = await fetch(url, { signal, priority: "low" });
  if (!r.ok) return;
  const data = new Uint8Array(await r.arrayBuffer());
  if (data[0] !== 31 || data[1] !== 139) return data;
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class MistVolume {
  /** The amount and depth of cloud on this frame, for the shafts
   * integration. Borrowed from the same trace as the visible cloud. */
  readonly sight = {
    tVapour: new Uniform<Texture | null>(null),
    tDistance: new Uniform<Texture | null>(null),
    uVapour: new Uniform(0),
  };
  private readonly target = new WebGLRenderTarget(1, 1, {
    count: 2, depthBuffer: false, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter,
  });
  private readonly tracePass: FullscreenPass;
  private readonly gatherPass: FullscreenPass;
  private readonly field = new Uniform<Data3DTexture | null>(null);
  private readonly detail = new Uniform<Data3DTexture | null>(null);
  private readonly depth = new Uniform<Texture | null>(null);
  private readonly nearFar = new Uniform(new Vector2());
  private readonly projInv = new Uniform(new Vector2());
  private readonly shift = new Uniform(new Vector2());
  private readonly phase = new Uniform(.5);
  private readonly deck = new SeaLight();
  private readonly inverse = new Uniform(new Matrix4());
  private readonly res = new Uniform(new Vector2());
  private readonly share = new Uniform(0);
  private readonly shader: ShaderMaterial;
  private readonly abort = new AbortController();
  private start = 0;
  private users = 0;
  coarse = false;

  /** A device can support HDR while its 3D texture limit is only 256.
   * Keep the ordinary cloud geometry there. Check before either fetch. */
  static supported(gl: Pick<WebGL2RenderingContext, "getParameter" | "MAX_3D_TEXTURE_SIZE">): boolean {
    return gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) >= 512;
  }

  static acquire(overlay: Scene, fog: FogConstants) {
    const data = kept.get(overlay) ?? new MistVolume(fog);
    data.users++;
    kept.set(overlay, data);
    return data;
  }

  private constructor(fog: FogConstants) {
    this.target.texture.name = "sect.cloud.scatter";
    this.target.textures[1].name = "sect.cloud.moments";
    this.target.textures[1].format = RGFormat;
    const shared = { tDepth: this.depth, uNearFar: this.nearFar, uProjInv: this.projInv, uShift: this.shift };
    this.shader = fullscreenMaterial("sect.cloud.integrate", trace(fog), {
      ...shared, tBanks: this.field, tLobes: this.detail, uViewInv: this.inverse,
      uPhase: this.phase, tStratus: this.deck.tStratus, tValley: this.deck.tValley, uSea: this.deck.uSea,
      uSunBeam: new Uniform(SECT_ENV.uSectEnvSunColor.value),
      uHighSky: new Uniform(SECT_ENV.uSectEnvMid.value),
    });
    for (const name of FORWARDED) this.shader.uniforms[name] = new Uniform(null);
    const compose = veilBlending(fullscreenMaterial("sect.cloud.gather", COMPOSE, {
      ...shared, tScatter: new Uniform(this.target.texture), tMoments: new Uniform(this.target.textures[1]),
      uRes: this.res, uShare: this.share,
    }));
    compose.transparent = true;
    this.tracePass = new FullscreenPass("SectVolumeCloud", this.shader);
    this.gatherPass = new FullscreenPass("SectVolumeGather", compose);
    void this.load().catch(() => { /* The sprite pass stays active. */ });
  }

  private async load() {
    const signal = this.abort.signal;
    const data = await fetchField(URL, signal);
    if (signal.aborted || data?.byteLength !== 4 * CELLS + TILE ** 3) return;
    this.field.value = volumeData(data, false);
    this.detail.value = volumeData(data, true);
    this.start = performance.now();
    if (new URLSearchParams(window.location.search).get("stratus") === "0") return;
    const sea = await fetchField(SEA_URL, signal);
    if (!signal.aborted && sea) this.deck.install(sea, performance.now());
  }

  draw(renderer: WebGLRenderer, target: WebGLRenderTarget, scene: Scene, camera: Camera, depth: Texture | null, phase = .5) {
    this.sight.uVapour.value = 0;
    if (!this.field.value || !depth) return;
    const obj = scene.getObjectByName("sect.cloudpuffs") as Mesh | undefined;
    const mat = obj?.material as ShaderMaterial | undefined;
    if (!obj?.visible || !mat?.visible || !mat.uniforms?.uVolume) return;
    const { near, far, projectionMatrix } = camera as PerspectiveCamera;
    this.depth.value = depth;
    this.nearFar.value.set(near, far);
    this.projInv.value.set(1 / projectionMatrix.elements[0], 1 / projectionMatrix.elements[5]);
    this.shift.value.set(projectionMatrix.elements[8], projectionMatrix.elements[9]);
    this.phase.value = phase;
    this.deck.advance(performance.now());
    this.inverse.value.copy(camera.matrixWorld);
    const { width, height } = target;
    const k = Math.min(.5, Math.sqrt((this.coarse ? 115200 : 291600) / (width * height)));
    this.res.value.set(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
    this.target.setSize(this.res.value.x, this.res.value.y);
    for (const name of FORWARDED) this.shader.uniforms[name].value = mat.uniforms[name].value;
    const f = Math.min(1, (performance.now() - this.start) / 580);
    this.share.value = f * f * (3 - 2 * f);
    this.tracePass.draw(renderer, this.target);
    this.gatherPass.draw(renderer, target);
    this.sight.tVapour.value = this.target.texture;
    this.sight.tDistance.value = this.target.textures[1];
    this.sight.uVapour.value = this.share.value;
    mat.uniforms.uVolume.value = this.share.value;
    return mat.uniforms.uVolume;
  }

  release(overlay: Scene) {
    this.users--;
    queueMicrotask(() => {
      if (this.users > 0 || kept.get(overlay) !== this) return;
      kept.delete(overlay);
      this.abort.abort();
      this.field.value?.dispose();
      this.detail.value?.dispose();
      this.deck.dispose();
      this.sight.uVapour.value = 0;
      this.sight.tVapour.value = this.sight.tDistance.value = null;
      this.target.dispose();
      this.tracePass.dispose();
      this.gatherPass.dispose();
    });
  }
}
