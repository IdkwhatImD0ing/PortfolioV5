/**
 * A finite exposure. The past three lit frames carry their own camera
 * transforms and surface depths. No sample is ever fed back into the next.
 */
import { Effect, EffectAttribute, BlendFunction, EffectPass } from "postprocessing";
import { Matrix4, HalfFloatType, Uniform, Vector2, WebGLRenderTarget,
  type WebGLRenderer, type PerspectiveCamera, type ShaderMaterial } from "three";
import { nonFiniteGlsl } from "@/lib/sect/glsl";
import { FullscreenPass, fullscreenMaterial } from "./ao";
import type { LoadedSet } from "../assets";
import type { SectMeta } from "@/lib/sect/types";
import { RIGID_GLSL, TurningFrames } from "./shutter-rigid";
import { exposurePattern, keepExposure, SprayExposure } from "./temporal";

const RESOLVE = /* glsl */ `
uniform highp sampler2D tFrame;
uniform highp sampler2D tA;
uniform highp sampler2D tB;
uniform highp sampler2D tC;
uniform highp sampler2D tDepth;
uniform mat4 uReprojection[3];
uniform int uFrames;
uniform bool uSteady;
uniform vec3 uTop, uBottom, uRetention;
${RIGID_GLSL}
uniform vec2 uSite;
uniform vec3 uOrigin;
uniform vec2 uClip;
uniform vec2 uSize;

varying vec2 vUv;

vec3 fresh(ivec2 p) {
  vec3 c=texelFetch(tFrame,clamp(p,ivec2(0),ivec2(uSize)-1),0).rgb;
  if (${nonFiniteGlsl("c", 3)}) return vec3(0.);
  return clamp(c,0.,60000.);
}
// Compress HDR luminance during clipping and blending so a tiny moving
// glint cannot paint an entire family of pixels across several frames.
vec3 packY(vec3 c) {
  float y=dot(c,vec3(.25,.5,.25));
  return vec3(y,.5*(c.r-c.b),c.g-y)/(1.+y);
}
vec3 unpackY(vec3 q) {
  return max(vec3(0.),vec3(q.x-q.z+q.y,q.x+q.z,q.x-q.z-q.y)/max(.00001667,1.-q.x));
}
vec3 history(highp sampler2D sOld,vec2 pos) {
  // Five bilinear fetches for the cubic cross. Merge the two positive
  // weights along each axis. Renormalize for the four omitted corners.
  vec2 base=floor(pos-.5)+.5;
  vec2 t=pos-base, s=1.-t;
  vec2 a=-.5*t*s*s, b=-.5*s*t*t;
  vec2 mid=1.-a-b;
  vec2 centre=(base+(.5+t*(2.-1.5*t))*t/mid)/uSize;
  vec2 n=(base-1.)/uSize, p=(base+2.)/uSize;
  vec3 c=textureLod(sOld,centre,0.).rgb*(mid.x*mid.y)
      +textureLod(sOld,vec2(n.x,centre.y),0.).rgb*(a.x*mid.y)
      +textureLod(sOld,vec2(p.x,centre.y),0.).rgb*(b.x*mid.y)
      +textureLod(sOld,vec2(centre.x,n.y),0.).rgb*(mid.x*a.y)
      +textureLod(sOld,vec2(centre.x,p.y),0.).rgb*(mid.x*b.y);
  return max(vec3(0.),c/(1.-(a.x+b.x)*(a.y+b.y)));
}

// The sheet and the hearth change even when their background stays put.
float shortExposure(vec2 pixel) {
  if (uTop.z<=0.) return 0.;
  vec2 axis=uBottom.xy-uTop.xy;
  float f=clamp(dot(pixel-uTop.xy,axis)/max(1.,dot(axis,axis)),0.,1.);
  vec3 c=mix(uTop,uBottom,f);
  return 1.-smoothstep(.82*c.z,1.26*c.z,length(pixel-c.xy));
}
vec4 tap(highp sampler2D old,int j,vec4 q,int part,vec3 world,vec3 lo,vec3 hi,float z,float spray) {
  float age=float(j+1);
  vec4 w=uReprojection[j]*q;
  if(part>=0)w+=motion(part,j,world,z);
  vec2 at=(.5+.5*w.xy/max(w.w,.0001))*uSize;
  if(w.w<=.0||any(lessThan(at,vec2(.5)))||any(greaterThan(at,uSize-.5))) return vec4(0.);
  float dist=length(at-gl_FragCoord.xy);
  if(dist>=42.) return vec4(0.);
  float stable=1.-smoothstep(.05,1.65,dist/age);
  vec4 sample0=texelFetch(old,ivec2(at),0);
  float difference=abs(sample0.a*z*w.w/uClip.x-1.);
  if (uParts>0 && part<0 && difference>.014) {
    float oldZ=uClip.x/max(.000005,sample0.a);
    vec3 oldPos=uOrigin+(world-uOrigin)*oldZ/z;
    if (partAt(oldPos)>=0) return vec4(0.);
  }
  float retention=mix(1.,uRetention[j],spray);
  if(dist<.001 && !${nonFiniteGlsl("sample0", 4)})
    return vec4(packY(max(vec3(0.),sample0.rgb))*retention,retention);
  float valid=1.-smoothstep(.015,.079,difference)*(1.-stable);
  if(valid<=0.) return vec4(0.);
  vec3 oldPixel=sample0.rgb;
  if(dist>.001)oldPixel=history(old,at);
  if(${nonFiniteGlsl("oldPixel", 3)})return vec4(0.);
  vec3 c=packY(clamp(oldPixel,.0,60000.));
  vec3 bounded=clamp(c,lo,hi);
  vec3 residual=abs(c-bounded);
  float t=dot(residual,vec3(1.,.35,.35));
  float invalid=smoothstep(.028,.142,t)*(1.-.94*stable);
  float weight=retention*valid*(1.-smoothstep(3.,42.,dist))*(1.-invalid);
  return vec4(mix(bounded,c,stable)*weight,weight);
}
vec3 atSite(highp sampler2D scene, ivec2 p) {
  vec3 c=texelFetch(scene,p,0).rgb;
  if (${nonFiniteGlsl("c", 3)}) return vec3(0.);
  return packY(clamp(c,.0,60000.));
}

void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float d=texelFetch(tDepth,p,0).r;
  float z=uClip.x*uClip.y/(uClip.x+(1.-d)*(uClip.y-uClip.x));
  vec3 c=fresh(p);
  float spray=shortExposure(gl_FragCoord.xy);
  // Stationary camera. Read exactly one sample from each frame, including
  // thin details hidden at this particular subsample. Avoid clipping the
  // other samples to the latest frame, which makes wires pulse at rest.
  if (uSteady) {
    vec3 w=mix(vec3(1.),uRetention,spray);
    vec3 total=packY(c)+atSite(tA,p)*w.x;
    if(uFrames>1) total+=atSite(tB,p)*w.y+atSite(tC,p)*w.z;
    float n=1.+w.x+(uFrames>1 ? w.y+w.z : 0.);
    gl_FragColor=vec4(min(vec3(60000.),unpackY(total/n)),1.);
    return;
  }
  vec3 here=packY(c), lo=here, hi=here;
  vec4 q=vec4(vUv*2.-1.,d*2.-1.,1.);
  vec3 world=vec3(0.);
  int part=-1;
  if(uParts>0){
    world=(uUnproject*q).xyz*z;
    part=partAt(world);
  }
  vec4 test=uReprojection[0]*q;
  if(part>=0)test+=motion(part,0,world,z);
  float travel=length((.5+.5*test.xy/max(.001,test.w))*uSize-gl_FragCoord.xy);
  // Centre a quadratic reconstruction on the visible pixel for fast
  // turns, cuts and freshly disoccluded surfaces. Weights sum to one.
  vec2 variance=uSite*uSite+.057;
  vec3 wx=vec3(.5*(variance.x+uSite.x),1.-variance.x,.5*(variance.x-uSite.x));
  vec3 wy=vec3(.5*(variance.y+uSite.y),1.-variance.y,.5*(variance.y-uSite.y));
  vec3 now=here*(wx.y*wy.y);
  for(int y=-1;y<=1;++y)for(int x=-1;x<=1;++x) {
    if(x==0&&y==0)continue;
    vec3 s=packY(fresh(p+ivec2(x,y)));
    now+=wx[x+1]*wy[y+1]*s;
    lo=min(lo,s);hi=max(hi,s);
  }
  vec4 sum=vec4(mix(here,clamp(now,lo,hi),smoothstep(.03,1.35,travel)),1.);
  if(uFrames==0) {
    gl_FragColor=vec4(min(vec3(60000.),unpackY(clamp(now,lo,hi))),1.);
    return;
  }
  sum+=tap(tA,0,q,part,world,lo,hi,z,spray);
  if(uFrames>1) sum+=tap(tB,1,q,part,world,lo,hi,z,spray);
  if(uFrames>2) sum+=tap(tC,2,q,part,world,lo,hi,z,spray);
  gl_FragColor=vec4(min(vec3(60000.),unpackY(sum.rgb/sum.a)),1.);
}
`;

function plate(i: number) {
  const t = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType, generateMipmaps: false });
  t.texture.name = "SectFlight.Exposure" + i;
  return t;
}

/**
 * Resolve the multisampled world, then apply lighting at this exact
 * subpixel. At this point shafts and contact shadows have consumed the
 * mist transmittance. The spare channel stores reciprocal view depth.
 */
export class ExposurePass extends EffectPass {
  readonly frames = [0, 1, 2, 3].map(plate);
  slot = -1;
  count = 0;
  pattern: ReturnType<typeof exposurePattern> = null;

  /** The air and the solid surfaces are sampled in the same exposure.
   * Each x site is unique. The complete sequence integrates the depth of
   * a cloud cell from front to back without a repeating screen pattern. */
  get cloudPhase() {
    const p = this.pattern;
    return p ? .5 + p[(this.slot + 1) % p.length][0] / 8 : .5;
  }

  constructor(view: PerspectiveCamera, ...effects: Effect[]) {
    super(view, ...effects, new Effect("SectSurfaceDepth", /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = vec4(inputColor.rgb, 1.-depth*(1.-cameraNear/cameraFar));
      }
    `, { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC }));
  }

  override render(renderer: WebGLRenderer, input: WebGLRenderTarget | null, _out: WebGLRenderTarget | null,
    delta?: number, stencil?: boolean) {
    const n = this.pattern?.length ?? 0;
    this.slot = n ? (this.slot + 1) % n : 0;
    super.render(renderer, input, this.frames[this.slot], delta, stencil);
    this.count = Math.min(n, this.count + 1);
  }

  override setSize(w: number, h: number) {
    super.setSize(w, h);
    for (const t of this.frames) t.setSize(w, h);
    this.count = 0;
    this.slot = -1;
  }

  override dispose() {
    for (const t of this.frames) t.dispose();
    super.dispose();
  }
}

const SOURCES = ["tA", "tB", "tC"] as const;

/**
 * The composer's final pass. The historical views have the original
 * lens, preserving portrait shifts and free look. Only sampling the
 * main world changes the projection. The lens finish and grain run once.
 */
export class TemporalResolve extends EffectPass {
  private readonly matrices = Array.from({ length: 4 }, () => new Matrix4());
  private readonly transforms = Array.from({ length: 3 }, () => new Matrix4());
  private readonly lens = new Matrix4();
  private readonly back = new Matrix4();
  private applied = false;
  private readonly result = plate(4);
  readonly turning = new TurningFrames();
  private readonly spray = new SprayExposure();
  private readonly pass = new FullscreenPass("SectExposure", fullscreenMaterial("SectResolve", RESOLVE, {
    ...this.turning.uniforms,
    uOrigin: new Uniform(null),
    tFrame: new Uniform(null), tA: new Uniform(null), tB: new Uniform(null), tC: new Uniform(null), tDepth: new Uniform(null),
    uReprojection: new Uniform(this.transforms), uClip: new Uniform(new Vector2()),
    uSize: new Uniform(new Vector2()), uSite: new Uniform(new Vector2()), uFrames: new Uniform(0),
    uTop: new Uniform(this.spray.a), uBottom: new Uniform(this.spray.b), uRetention: new Uniform(this.spray.retention),
    uSteady: new Uniform(false),
  }));
  active = true;
  private reduced = false;
  private switched = true;

  // ExposurePass belongs to the composer. Pass.dispose automatically
  // disposes any passes stored directly as fields, hence the accessor.
  constructor(private readonly view: PerspectiveCamera, private readonly source: () => ExposurePass, ...effects: Effect[]) {
    super(view, ...effects);
  }

  observe(sets: readonly LoadedSet[], meta: SectMeta, frame: number, reduced: boolean, dt: number, w: number, h: number) {
    this.switched = this.reduced !== reduced;
    this.reduced = reduced;
    this.turning.observe(sets, frame, reduced);
    this.spray.set(meta, frame, reduced, dt, this.view, w, h);
  }

  /** Called after the shadow, picking and reflection work. */
  offset(w: number, h: number): boolean {
    const plates = this.source();
    plates.pattern = this.active ? exposurePattern(w, h) : null;
    if (!plates.pattern) return false;
    const m = this.view.projectionMatrix, inv = this.view.projectionMatrixInverse;
    this.lens.copy(m);
    this.back.copy(inv);
    const xy = plates.pattern[(plates.slot + 1) % plates.pattern.length];
    m.elements[8] += xy[0] / (4*w);
    m.elements[9] += xy[1] / (4*h);
    inv.copy(m).invert();
    this.applied = true;
    return true;
  }

  restore() {
    if (!this.applied) return;
    this.view.projectionMatrix.copy(this.lens);
    this.view.projectionMatrixInverse.copy(this.back);
    this.applied = false;
  }

  override render(renderer: WebGLRenderer, _input: WebGLRenderTarget | null, output: WebGLRenderTarget | null,
    delta?: number, stencil?: boolean) {
    this.restore();
    const q = this.source(), slot = q.slot, c = this.view;
    const input = q.frames[slot];
    if (!q.pattern || !q.getDepthTexture()) {
      super.render(renderer, input, output, delta, stencil);
      return;
    }
    const n = q.pattern.length;
    const u = (this.pass.fullscreenMaterial as ShaderMaterial).uniforms;
    const vp = this.matrices[slot].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const unchanged = vp.equals(this.matrices[(slot + n - 1) % n]);
    if (!keepExposure(delta ?? 0, unchanged, this.reduced, this.switched)) q.count = 1;
    this.switched = false;
    let steady = q.count === n;
    for (let j = 0; j < 3; j++) {
      const old = j + 1 < q.count ? (slot + n - j - 1) % n : slot;
      this.transforms[j].copy(this.matrices[old]).multiply(c.matrixWorld).multiply(c.projectionMatrixInverse);
      u[SOURCES[j]].value = q.frames[old].texture;
      steady = steady && vp.equals(this.matrices[old]);
    }
    this.turning.capture(slot, this.matrices, n);
    u.uSteady.value = steady && !this.turning.uniforms.uParts.value;
    u.uOrigin.value = c.position;
    u.tFrame.value = input.texture;
    u.tDepth.value = q.getDepthTexture();
    u.uFrames.value = Math.max(0, q.count - 1);
    u.uSite.value.set(q.pattern[slot][0]/8, q.pattern[slot][1]/8);
    u.uSize.value.set(input.width, input.height);
    u.uClip.value.set(c.near, c.far);
    this.pass.draw(renderer, this.result);
    super.render(renderer, this.result, output, delta, stencil);
  }

  override setSize(w: number, h: number) {
    super.setSize(w, h);
    this.result.setSize(w, h);
  }
}
