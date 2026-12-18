/**
 * Atmosphere effects for /sect's post pass (constants and maths in lib/sect/post.ts).
 *
 * CloudShadowEffect: rebuilds each pixel's world position from the depth buffer, follows the
 * sun's ray up to a cloud deck and reads drifting cloud noise there. Where a cloud covers the sun,
 * the surface darkens by up to ATMOS.cloudShadow.strength. Only lit surfaces darken (glows and deep
 * shade keep their value), and the haze in front of a surface keeps its own light, so shade fades
 * with distance as the air takes over. The sky (nothing in the depth buffer) is left alone.
 */
import { BlendFunction, Effect, EffectAttribute, KawaseBlurPass, KernelSize, type BloomEffect } from "postprocessing";
import {
  BufferAttribute,
  BufferGeometry,
  HalfFloatType,
  Matrix4,
  Mesh,
  OrthographicCamera,
  Uniform,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Texture,
  type TextureDataType,
  type WebGLRenderer,
} from "three";
import { fogLibrary, glslFloat, nonFiniteGlsl, type FogConstants } from "@/lib/sect/glsl";
import { ATMOS } from "@/lib/sect/post";
import { getNoiseTexture, SECT_LOOK_GPU } from "../materials";
import { primePrograms, programsReady } from "../program-prime";

const CLOUD_SHADOW_FRAGMENT = (fog: FogConstants) => /* glsl */ `
uniform mat4 uProjInv;
uniform mat4 uViewInv;
uniform vec3 uCamPos;
uniform vec2 uDrift;
uniform float uStrength;
uniform vec4 uKeep;
${fogLibrary(fog)}
#define CS_DECK_Y ${glslFloat(ATMOS.cloudShadow.deckY)}
#define CS_SCALE ${glslFloat(ATMOS.cloudShadow.scale)}
#define CS_COVER_LO ${glslFloat(ATMOS.cloudShadow.cover[0])}
#define CS_COVER_HI ${glslFloat(ATMOS.cloudShadow.cover[1])}
#define CS_LIT_LO ${glslFloat(ATMOS.cloudShadow.lit[0])}
#define CS_LIT_HI ${glslFloat(ATMOS.cloudShadow.lit[1])}
#define CS_GLOW_LO ${glslFloat(ATMOS.cloudShadow.glow[0])}
#define CS_GLOW_HI ${glslFloat(ATMOS.cloudShadow.glow[1])}
// The same drifting low-frequency field breaks up the sun shafts in the air.
uniform sampler2D tCloudWeather;
float csClouds( vec2 p ) {
  float n = textureLod(tCloudWeather, p * .24, 0.).r;
  float erosion = textureLod(tCloudWeather, p * .89 + uDrift * .16, 0.).r;
  return n + (erosion - .5) * .32;
}
void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  outputColor = inputColor;
  if ( depth >= 0.999999 || uStrength <= 0.0 ) return;
  // The cheap tests come first. The shade is 1 - strength * shade * lit * tr, so when lit, the
  // keep fade or the cloud shade is exactly 0 the factor is exactly 1 and the input stays as it
  // is: most pixels (deep shade, glows, the stop's subject, clear sky between clouds) skip the
  // noise and the haze maths below, and the output is the same bit for bit.
  float l = dot( inputColor.rgb, SECT_LUMA );
  float lit = smoothstep( CS_LIT_LO, CS_LIT_HI, l ) * ( 1.0 - smoothstep( CS_GLOW_LO, CS_GLOW_HI, l ) );
  if ( lit <= 0.0 ) return;
  vec4 v = uProjInv * vec4( uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
  vec3 wp = ( uViewInv * vec4( v.xyz / v.w, 1.0 ) ).xyz;
  // With the key only seven degrees up, a metre of height spans eight
  // metres of cloud. On the far range the single-deck approximation put
  // zebra stripes across the entire valley. At that distance the ridge
  // shader already integrates the haze and the mean skylight.
  float local = (1. - smoothstep(360., 1020., distance(wp,uCamPos))) *
                (1. - smoothstep(CS_DECK_Y-120., CS_DECK_Y, wp.y));
  if (local <= 0.) return;
  // The stop's subject stays in the light (a film's key light on its hero): no shade within
  // uKeep.w metres of it, eased back in over the next uKeep.w.
  float keepFade = smoothstep( uKeep.w, 2.0 * uKeep.w, distance( wp, uKeep.xyz ) );
  if ( keepFade <= 0.0 ) return;
  // Along the sun's ray up to the deck (the sun is low: shade is long along its bearing).
  vec2 q = wp.xz + SECT_SUN_DIR.xz * ( ( CS_DECK_Y - wp.y ) / max( SECT_SUN_DIR.y, 0.02 ) );
  float shade = smoothstep( CS_COVER_LO, CS_COVER_HI, csClouds( q / CS_SCALE + uDrift ) );
  if ( shade <= 0.0 ) return;
  // The deck casts on solid surfaces. An opaque bank between here
  // and the canopy shouldn't reveal tree-shaped cutouts in the light.
  shade *= keepFade * local * clamp(inputColor.a, 0., 1.);
  // The haze between the camera and the surface is lit air, not the surface: only what still shows
  // through it darkens.
  vec3 rd = wp - uCamPos;
  float t = length( rd );
  rd /= max( t, 1e-4 );
  float tr = exp( - sectHazeDepth( uCamPos.y, rd.y, t ) - sectCloudDepth( uCamPos.y, rd.y, t ) );
  vec3 occlusion = vec3(1.26,1.06,.79) * (uStrength * shade * lit * tr);
  outputColor = vec4( inputColor.rgb * ( 1.0 - occlusion ), inputColor.a );
}
`;

export class CloudShadowEffect extends Effect {
  /** Seconds of drift so far (frozen while `frozen`, for same-frame comparisons). */
  elapsed = 0;
  frozen = false;
  /** The same time origin as the sky and cloud volumes in reduced motion. */
  still = false;
  private off = false;
  private readonly camera: Camera;

  constructor(camera: Camera, fog: FogConstants) {
    super("SectCloudShadowEffect", CLOUD_SHADOW_FRAGMENT(fog), {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ["uProjInv", new Uniform(new Matrix4())],
        ["uViewInv", new Uniform(new Matrix4())],
        ["uCamPos", new Uniform(new Vector3())],
        ["uDrift", new Uniform(new Vector2())],
        ["tCloudWeather", new Uniform(getNoiseTexture())],
        ["uStrength", new Uniform(ATMOS.cloudShadow.strength)],
        ["uKeep", new Uniform(new Vector4(0, -1e5, 0, 1e-3))],
        // The look's run-time haze (shared data, materials.ts SECT_LOOK_GPU).
        ["uSectLook", new Uniform(SECT_LOOK_GPU.uSectLook.value)],
      ]),
    });
    this.camera = camera;
  }

  /** Shared with the shaft pass so both samplers move and freeze together. */
  get drift(): Vector2 {
    return this.uniforms.get("uDrift")!.value as Vector2;
  }

  /** The strength it runs with when not suspended (ATMOS.cloudShadow's, or the journey's). */
  base: number = ATMOS.cloudShadow.strength;

  /** Takes the look's strength (while it runs). */
  setLook(strength: number): void {
    this.base = strength;
    if (!this.suspended) this.strength = strength;
  }

  get strength(): number {
    return this.uniforms.get("uStrength")!.value as number;
  }

  set strength(v: number) {
    this.uniforms.get("uStrength")!.value = v;
  }

  /**
   * Off without a recompile: the shader leaves at once on a strength of 0, which is what a chain
   * built without this pass shows. The ladder uses it for a step down (effects.ts setLive).
   */
  get suspended(): boolean {
    return this.off;
  }

  set suspended(off: boolean) {
    // The moonlit summit requests strength zero. Only the quality
    // ladder can suspend the effect through another change of light.
    if (this.off === off) return;
    this.off = off;
    this.strength = off ? 0 : this.base;
  }

  /** Keeps shade off the stop's subject: its point and radius (metres; 0 = none). */
  keep(p: Vector3 | null, radius: number): void {
    const k = this.uniforms.get("uKeep")!.value as Vector4;
    if (p && radius > 0) k.set(p.x, p.y, p.z, radius);
    else k.set(0, -1e5, 0, 1e-3);
  }

  override update(_renderer: WebGLRenderer, _input: WebGLRenderTarget, deltaTime?: number): void {
    if (!this.frozen && !this.still) this.elapsed += Math.min(Math.max(deltaTime ?? 0, 0), 0.1);
    const u = this.uniforms;
    const cam = this.camera;
    (u.get("uProjInv")!.value as Matrix4).copy(cam.projectionMatrixInverse);
    (u.get("uViewInv")!.value as Matrix4).copy(cam.matrixWorld);
    (u.get("uCamPos")!.value as Vector3).setFromMatrixPosition(cam.matrixWorld);
    const d = ATMOS.cloudShadow.drift;
    const s = ATMOS.cloudShadow.scale;
    const t = this.still ? 0 : this.elapsed;
    this.drift.set((d[0] * t) / s, (d[1] * t) / s);
  }
}

const HOLD_FOCUS_FRAGMENT = /* glsl */ `
uniform sampler2D tBlur;
uniform float uWeight;
uniform float uFocus;
#define HF_NEAR ${glslFloat(ATMOS.holdFocus.near)}
#define HF_FAR ${glslFloat(ATMOS.holdFocus.far)}
#define HF_MIX ${glslFloat(ATMOS.holdFocus.mix)}
#define HF_CAP_LO ${glslFloat(ATMOS.holdFocus.cap[0])}
#define HF_CAP_HI ${glslFloat(ATMOS.holdFocus.cap[1])}
void mainImage( const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor ) {
  outputColor = inputColor;
  if ( uWeight <= 0.0 || depth >= 0.999999 ) return;
  float d = - getViewZ( depth );
  float t = smoothstep( HF_NEAR, HF_FAR, d / max( uFocus, 1.0 ) );
  // The moon and the sky dome stay crisp (a lens would soften them too, but they are the picture).
  t *= 1.0 - smoothstep( HF_CAP_LO, HF_CAP_HI, d );
  outputColor = vec4( mix( inputColor.rgb, texture2D( tBlur, uv ).rgb, uWeight * t * HF_MIX ), inputColor.a );
}
`;

/**
 * Hold focus: while the camera rests at a stop, the background past the subject softens a little
 * (a half-resolution Kawase blur of the frame, mixed in by distance). The blur pass runs only while
 * the weight is above 0, so in motion this costs one depth read and a branch.
 */
export class HoldFocusEffect extends Effect {
  private readonly blur: KawaseBlurPass;
  private readonly target: WebGLRenderTarget;
  private off = false;

  constructor() {
    super("SectHoldFocusEffect", HOLD_FOCUS_FRAGMENT, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, Uniform>([
        ["tBlur", new Uniform<Texture | null>(null)],
        ["uWeight", new Uniform(0)],
        ["uFocus", new Uniform(60)],
      ]),
    });
    this.target = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
    this.target.texture.name = "SectHoldFocus.Blur";
    this.uniforms.get("tBlur")!.value = this.target.texture;
    this.blur = new KawaseBlurPass({ kernelSize: KernelSize.VERY_SMALL, resolutionScale: ATMOS.holdFocus.resolution });
  }

  /** 0 = off (no blur pass), 1 = full. */
  get weight(): number {
    return this.uniforms.get("uWeight")!.value as number;
  }

  set weight(v: number) {
    this.uniforms.get("uWeight")!.value = this.off ? 0 : v;
  }

  /**
   * Off without a recompile: the weight stays 0 (no blur pass, the shader leaves at its first
   * test), which is what a chain built without this pass shows. Callers skip their per-frame
   * weight work while this is set. The ladder uses it for a step down (effects.ts setLive).
   */
  get suspended(): boolean {
    return this.off;
  }

  set suspended(off: boolean) {
    this.off = off;
    if (off) this.uniforms.get("uWeight")!.value = 0;
  }

  /** Distance to the subject (metres). */
  set focus(v: number) {
    this.uniforms.get("uFocus")!.value = v;
  }

  /**
   * Gets the blur's programs ready off the frame, before the first hold draws them: compiled for a
   * half-float buffer, as the blur draws into one (three keys a program by that), then their first
   * use run (program-prime.ts). Left to the first stop the camera holds at after "Enter", the blur's
   * program linked in that frame and held it up to half a second (a blocking shader wait). Resolves
   * once done; a failure is only said (the first hold then links them, as before).
   */
  async prime(renderer: WebGLRenderer): Promise<void> {
    // The pass's last step copies with a material its types leave out.
    const copy = (this.blur as unknown as { copyMaterial?: Material }).copyMaterial;
    const mats: Material[] = copy ? [this.blur.blurMaterial, copy] : [this.blur.blurMaterial];
    // The pass's own fullscreen triangle: positions and UVs, no normals (three keys a program by
    // which attributes the geometry has: with normals it built a program the blur never used).
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    geo.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    const holder = new Mesh(geo);
    holder.frustumCulled = false;
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    const prev = renderer.getRenderTarget();
    try {
      const pending: Promise<unknown>[] = [];
      try {
        renderer.setRenderTarget(target);
        for (const m of mats) {
          holder.material = m;
          pending.push(renderer.compileAsync(holder, camera));
        }
      } finally {
        renderer.setRenderTarget(prev);
        target.dispose();
      }
      await Promise.all(pending);
      await programsReady(renderer, mats);
      await primePrograms(renderer, mats);
    } catch (e) {
      console.warn("[sect] hold focus warm-up failed", e);
    } finally {
      geo.dispose();
    }
  }

  override update(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget): void {
    if (this.weight <= 0) return;
    this.blur.render(renderer, inputBuffer, this.target);
  }

  override setSize(width: number, height: number): void {
    this.blur.setSize(width, height);
    const r = this.blur.resolution;
    this.target.setSize(r.width, r.height);
  }

  override initialize(renderer: WebGLRenderer, alpha: boolean, frameBufferType: number): void {
    this.blur.initialize(renderer, alpha, frameBufferType);
    if (frameBufferType !== undefined) this.target.texture.type = frameBufferType as TextureDataType;
  }

  override dispose(): void {
    this.blur.dispose();
    this.target.dispose();
    super.dispose();
  }
}

/** The line of postprocessing's luminance shader that glowPrefilter swaps (checked by a test). */
export const LUMINANCE_LINE = "float l=luminance(texel.rgb);";

/**
 * Bloom's threshold reads luminance mixed toward the brightest channel (ATMOS.bloom.chroma), so a
 * saturated glow (a lit window, a red rune) blooms like a white one of the same strength. Returns
 * false when the library's shader no longer has the line (the bloom then stays as it was).
 *
 * It also drops a texel that is not a number before the threshold (lib/sect/glsl.ts POW_BASE_NOTE):
 * the library multiplies the texel by its mask, and NaN times 0 is NaN, so one such pixel went down
 * the mip chain and came back as a black block a third of the frame wide.
 */
export function glowPrefilter(bloom: BloomEffect, chroma: number = ATMOS.bloom.chroma): boolean {
  const m = bloom.luminanceMaterial;
  if (!m.fragmentShader.includes(LUMINANCE_LINE)) return false;
  m.fragmentShader = m.fragmentShader.replace(
    LUMINANCE_LINE,
    `if(${nonFiniteGlsl("texel", 4)})texel=vec4(0.0);float l=mix(luminance(texel.rgb),max(max(texel.r,texel.g),texel.b),${glslFloat(chroma)});`,
  );
  m.needsUpdate = true;
  return true;
}
