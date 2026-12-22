/**
 * Postprocessing for /sect, built on the postprocessing library directly (no
 * @react-three/postprocessing: it pulled in an unused ambient-occlusion pass).
 *
 * Pipeline (high and mid tiers): RenderPass (the world) -> OverlayPass (clouds, mist, light beams,
 * drawn into the same buffer while reading a copy of its depth, for soft edges) -> EffectPass
 * (bloom, sun haze, vignette, hue-preserving clip).
 *
 * HueClipEffect: glowing surfaces are their baked colour times a glow factor, so they exceed 1.0
 * and bloom. Clipping each channel at 1.0 would turn a gold mirror or an amber lantern white. This
 * scales an over-range colour down by its largest channel instead, which keeps its hue, and lets
 * only very hot cores drift toward white. Colours already in range pass through unchanged.
 *
 * SunHazeEffect meters the visible solar disc before applying lens glare.
 *
 * DitherEffect (last): about one 8-bit step of triangular noise, added in the sRGB space the pass
 * encodes to, so the long sky and haze gradients do not band on the 8-bit screen. All effects
 * merge into one shader, so it costs a few ALU ops a pixel and no extra pass.
 */
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  FXAAEffect,
  Pass,
  RenderPass,
  VignetteEffect,
} from "postprocessing";
import {
  Color,
  HalfFloatType,
  type Camera,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  Uniform,
  type Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { DITHER_GLSL, type FogConstants } from "@/lib/sect/glsl";
import { SECT_LOOK } from "@/lib/sect/look";
import { LUX, LUX_OFF, type LuxDebug, type LuxFeatures } from "@/lib/sect/lux";
import { ATMOS, type AtmosFeatures, type PipelineShape } from "@/lib/sect/post";
import { ContactShadeEffect } from "./post/ao";
import { CloudShadowEffect, glowPrefilter, HoldFocusEffect } from "./post/atmos";
import { MistVolume } from "./post/cloud-banks";
import { FinishEffect } from "./post/finish";
import { FrameGradeEffect } from "./post/grade";
import { SunShaftsEffect } from "./post/shafts";
import { SunHazeEffect } from "./post/aperture";
import { temporalDesktop } from "./post/temporal";
import { ExposurePass, TemporalResolve } from "./post/shutter";

const HUE_CLIP_FRAGMENT = /* glsl */ `
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  // Capped under the half-float buffer's largest number: past it a channel is Inf, and Inf / Inf
  // below is not a number (a black pixel where the brightest one should be).
  vec3 c = clamp( inputColor.rgb, 0.0, 60000.0 );
  float m = max( max( c.r, c.g ), c.b );
  vec3 kept = c / max( m, 1.0 );
  outputColor = vec4( mix( kept, vec3( 1.0 ), smoothstep( 1.8, 9.0, m ) * 0.55 ), inputColor.a );
}
`;

/**
 * FXAA that runs before every other effect of its pass. The effect pass sorts its effects by
 * attribute before merging them: convolution first, then the ones that read depth, then the rest.
 * The library's FXAA has no attribute, so the cloud shade (a depth effect) was sorted in front of
 * it and FXAA then drew every edge pixel from the unshaded frame. As a convolution effect it is
 * first. Only one such effect may be in a pass: the finish gives up the attribute for that reason.
 */
export class EdgeSmoothEffect extends FXAAEffect {
  constructor() {
    super();
    this.setAttributes(EffectAttribute.CONVOLUTION);
    // A little less sub-pixel blending than the library's 0.75: the lit window lattices are a pixel
    // or two wide and smeared into blobs.
    this.subpixelQuality = 0.5;
  }
}

export class HueClipEffect extends Effect {
  constructor() {
    super("SectHueClipEffect", HUE_CLIP_FRAGMENT, { blendFunction: BlendFunction.SRC });
  }
}

export { SunHazeEffect };

const DITHER_FRAGMENT = /* glsl */ `
uniform float uAmount;
${DITHER_GLSL}
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  // The pass encodes to sRGB after the effects: add the noise in that space (one step there is one
  // step on screen, also in the darks), then decode so the encode lands on it.
  vec3 s = sectSrgbEncode( inputColor.rgb ) + sectDitherNoise( gl_FragCoord.xy ) * ( uAmount / 255.0 );
  outputColor = vec4( sectSrgbDecode( s ), inputColor.a );
}
`;

export class DitherEffect extends Effect {
  /** `amount` in 8-bit steps (triangular noise spanning -amount..amount). */
  constructor(amount: number) {
    super("SectDitherEffect", DITHER_FRAGMENT, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([["uAmount", new Uniform(amount)]]),
    });
  }
}

/**
 * Draws a second scene into the composer's buffer after the world, with the world's depth
 * available (EffectComposer copies it into a stable texture after the RenderPass): soft edges for
 * clouds, mist and beams without a feedback loop.
 */
export class OverlayPass extends Pass {
  private readonly onDepth: (t: Texture | null) => void;
  cloudPhase?: () => number;

  private depth: Texture | null = null;

  constructor(scene: Scene, camera: Camera, onDepth: (t: Texture | null) => void, private readonly banks: MistVolume | null = null) {
    super("SectOverlayPass", scene, camera);
    this.needsSwap = false;
    this.needsDepthTexture = true;
    this.onDepth = onDepth;
  }

  override setDepthTexture(depthTexture: Texture): void {
    this.depth = depthTexture;
    this.onDepth(depthTexture);
  }

  override render(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget): void {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    let share;
    try {
      if (!this.renderToScreen) share = this.banks?.draw(renderer, inputBuffer, this.scene, this.camera, this.depth, this.cloudPhase?.());
      renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
      renderer.render(this.scene, this.camera);
    } finally {
      if (share) share.value = 0;
      renderer.autoClear = auto;
    }
  }
}

/**
 * Bloom: only what goes over 1.0 (glows, the sun) gets a halo. A softer setting (threshold 0.85,
 * intensity 0.3) was tried at the holds: it shrank the glyph and Heart-Mirror halos and did not
 * visibly help marble or sky, so the threshold stays. The threshold reads luminance mixed toward
 * the brightest channel (post/atmos.ts glowPrefilter), so saturated glows such as lit windows
 * bloom too, and the halo is a little stronger and tighter: glows read as light in the air.
 */
export const BLOOM = { luminanceThreshold: 1, luminanceSmoothing: 0.2, intensity: ATMOS.bloom.intensity } as const;

/**
 * Bloom that can be switched off without a recompile: intensity 0 adds nothing to the frame, and
 * the luminance pass and mip chain are skipped, so a ladder step down costs no shader compile. The
 * built chain is replaced by one without bloom once the camera rests (scene.tsx).
 */
export class SectBloomEffect extends BloomEffect {
  private off = false;
  /** The strength it runs with (BLOOM's, or the journey's: look-now.ts). */
  private base: number = BLOOM.intensity;

  get suspended(): boolean {
    return this.off;
  }

  set suspended(off: boolean) {
    if (off === this.off) return;
    this.off = off;
    this.intensity = off ? 0 : this.base;
  }

  /** Takes the look's strength (while it runs). */
  setBase(intensity: number): void {
    this.base = intensity;
    if (!this.off) this.intensity = intensity;
  }

  override update(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget, deltaTime?: number): void {
    if (this.off) return;
    super.update(renderer, inputBuffer, deltaTime);
  }
}

export interface PipelineOptions {
  msaa: number;
  bloom: boolean;
  vignette: number;
  sunDir: Vector3;
  sunHaze: { color: string; strength: number };
  /** Dither in 8-bit steps at the end of the frame (default: the look's; 0 = none). */
  dither?: number;
  /** Atmosphere passes (post/atmos.ts) and the haze they read; none when left out. */
  atmos?: { fog: FogConstants; features: AtmosFeatures };
  /** The lux passes to build (lib/sect/lux.ts luxBuilt); none when left out. `debug` is ?lux=. */
  lux?: { features: LuxFeatures; debug?: LuxDebug };
  /**
   * Build the grade of the whole frame (post/grade.ts): with a look or the journey, whose numbers
   * it reads as uniforms. Left out (today's dusk), there is no such term.
   */
  grade?: boolean;
}

/** What the look sets in the post pass at run time (look-now.ts LookNow's tables). */
export interface PipelineLook {
  lux: typeof LUX;
  bloom: number;
  cloudShadow: number;
  sunHaze: { color: string; strength: number };
  vignette: number;
}

export interface Pipeline {
  composer: EffectComposer;
  temporal: TemporalResolve | null;
  sunHaze: SunHazeEffect;
  /** Drifting cloud shade (High and Medium), or null. */
  cloudShadow: CloudShadowEffect | null;
  /** Soft background while resting at a stop (High), or null. */
  holdFocus: HoldFocusEffect | null;
  bloom: SectBloomEffect | null;
  /** Contact shade from the depth buffer (High), or null. */
  ao: ContactShadeEffect | null;
  /** The low sun's light in the haze, cut by what stands in its way (High), or null. */
  shafts: SunShaftsEffect | null;
  /** The print: toe, sharpening, grain (High and Medium), or null. */
  finish: FinishEffect | null;
  /** Takes the look's run-time numbers (the journey's, as the camera moves): no compile. */
  setLook(look: PipelineLook): void;
  /** Which of the built lux passes run now (lib/sect/lux.ts luxLive); the others rest, no recompile. */
  setLux(live: LuxFeatures): void;
  /**
   * Takes the built chain to `live` without a shader compile (planPipeline): MSAA changes in
   * place (the composer reallocates its two buffers), and passes not in `live` are switched off.
   * A pass that was not built cannot be switched on.
   */
  setLive(live: PipelineShape): void;
  dispose(): void;
}

export function createPipeline(
  gl: WebGLRenderer,
  scene: Scene,
  overlay: Scene,
  camera: Camera,
  o: PipelineOptions,
  onDepth: (t: Texture | null) => void,
): Pipeline {
  const clean = typeof window !== "undefined" && /[?&]proof=clean\b/.test(window.location.search);
  const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: o.msaa });
  composer.addPass(new RenderPass(scene, camera));
  const banks = o.lux?.features.shafts && o.atmos && typeof window !== "undefined" && !/[?&]banks=0\b/.test(window.location.search)
    && MistVolume.supported(gl.getContext() as WebGL2RenderingContext)
    ? MistVolume.acquire(overlay, o.atmos.fog) : null;
  const air = new OverlayPass(overlay, camera, onDepth, banks);
  composer.addPass(air);
  const sunHaze = new SunHazeEffect(o.sunDir, o.sunHaze.color, o.sunHaze.strength);
  const effects: Effect[] = [];
  // Contact shade first: it belongs to the surfaces, under everything the air and the lens add.
  const lux = o.lux?.features ?? LUX_OFF;
  const ao = lux.ao ? new ContactShadeEffect(camera) : null;
  if (ao) {
    ao.debug = o.lux?.debug === "ao";
    effects.push(ao);
  }
  // A chain built without MSAA (Medium) had no anti-aliasing at all: FXAA smooths its edges. It
  // rebuilds each edge pixel from the frame as drawn, dropping whatever ran before it, so it must
  // run first (EdgeSmoothEffect sees to that whatever its place in this list).
  const fxaa = lux.finish && o.msaa === 0 ? new EdgeSmoothEffect() : null;
  if (fxaa) effects.unshift(fxaa);
  // Hold focus next (it mixes in a blur of the frame as drawn), then cloud shade (it darkens the
  // surfaces, not the glow bloom adds over them).
  const holdFocus = o.atmos?.features.holdFocus ? new HoldFocusEffect() : null;
  if (holdFocus) effects.push(holdFocus);
  const cloudShadow = o.atmos?.features.cloudShadows ? new CloudShadowEffect(camera, o.atmos.fog) : null;
  if (cloudShadow) effects.push(cloudShadow);
  // The sun's shafts after the surfaces' shade and before bloom: light in the air, under the lens.
  const shafts = lux.shafts && o.atmos ? new SunShaftsEffect(scene, camera, o.atmos.fog, cloudShadow?.drift, banks?.sight) : null;
  if (shafts) {
    shafts.debug = o.lux?.debug === "shafts";
    effects.push(shafts);
  }
  const lighting = effects.length;
  // A look's grade of the frame as drawn, before the bloom adds its halos (a lantern's halo keeps
  // its colour under a night grade) and the sun's haze and the lens.
  if (o.grade && !clean) effects.push(new FrameGradeEffect());
  const bloom = o.bloom && !clean ? new SectBloomEffect({ mipmapBlur: true, radius: ATMOS.bloom.radius, ...BLOOM }) : null;
  if (bloom) {
    glowPrefilter(bloom);
    effects.push(bloom);
  }
  const vignette = new VignetteEffect({ offset: 0.3, darkness: Math.min(0.9, o.vignette * 2.3) });
  if (clean) effects.push(sunHaze);
  else effects.push(sunHaze, vignette);
  // The finish (toe, sharpening on the tier with MSAA, grain) before the hue clip takes the glows.
  const finish = lux.finish && !clean ? new FinishEffect({ sharpen: o.msaa > 0 }) : null;
  if (finish) effects.push(finish);
  effects.push(new HueClipEffect());
  const dither = o.dither ?? SECT_LOOK.dither;
  if (dither > 0) effects.push(new DitherEffect(dither));
  // Resolve a finite set of independently lit views on High. The lower
  // tiers keep the single merged effect pass.
  const plates = temporalDesktop(o.msaa, !!o.lux?.debug)
    ? new ExposurePass(camera as PerspectiveCamera, ...effects.splice(0, lighting)) : null;
  if (plates) {
    air.cloudPhase = () => plates.cloudPhase;
    composer.addPass(plates);
    plates.needsSwap = false;
  }
  const temporal = plates ? new TemporalResolve(camera as PerspectiveCamera, () => plates, ...effects) : null;
  if (temporal) composer.addPass(temporal);
  else composer.addPass(new EffectPass(camera, ...effects));
  return {
    composer,
    temporal,
    sunHaze,
    cloudShadow,
    holdFocus,
    bloom,
    ao,
    shafts,
    finish,
    setLook(look) {
      ao?.setLook(look.lux.ao);
      shafts?.setLook(look.lux.shafts);
      finish?.setLook(look.lux.finish);
      bloom?.setBase(look.bloom);
      cloudShadow?.setLook(look.cloudShadow);
      const u = sunHaze.uniforms;
      (u.get("uColor")!.value as Color).set(look.sunHaze.color);
      u.get("uStrength")!.value = look.sunHaze.strength;
      vignette.darkness = Math.min(0.9, look.vignette * 2.3);
    },
    setLux(live) {
      if (ao) ao.suspended = !live.ao;
      if (banks) banks.coarse = !live.shafts;
      if (shafts) shafts.suspended = !live.shafts;
      if (finish) finish.suspended = !live.finish;
    },
    setLive(live) {
      // The MSAA 0 step still recompiles the tree card programs (their alpha-to-coverage switch,
      // assets.ts setCardCoverageOf sets needsUpdate on the card materials). Left as it is: it is
      // a handful of small programs, and pre-warming the other variant in the shader warm-up was
      // not judged safe to add here.
      composer.multisampling = live.msaa;
      if (temporal) temporal.active = live.msaa > 0;
      if (bloom) bloom.suspended = !live.bloom;
      if (cloudShadow) cloudShadow.suspended = !live.cloudShadows;
      if (holdFocus) holdFocus.suspended = !live.holdFocus;
    },
    dispose() {
      onDepth(null);
      banks?.release(overlay);
      composer.dispose();
    },
  };
}
