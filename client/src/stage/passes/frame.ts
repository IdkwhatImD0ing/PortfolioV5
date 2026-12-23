/// <reference types="@webgpu/types" />
import { TOUCH_FIELDS } from "../wgsl/touch";
import type { Gpu } from "../gpu/device";
import type { Timers } from "../gpu/timers";
import { defineUniforms } from "../gpu/uniforms";
import type { Moment } from "../stage";

export const CASCADES = 4;
export const MAX_LAMPS = 96;
/** Clickable things that can glow at once (one fades out while the next comes in). */
export const MAX_GLOWS = 4;

/** What every full-screen pass can read: the light, the air, the lens. Written once a frame. */
export const ENV_FIELDS = {
  /** towards the sun (or the moon at night); w = its angular radius */
  sunDir: "vec4f",
  /** what a surface facing it receives above the clouds, already scaled by the exposure; w = 1 when it is the moon */
  sunLight: "vec4f",
  /** average light of the sky dome, exposed */
  skyLight: "vec4f",
  /** seconds, frame number, path position (camera frame), exposure (multiplier from physical units) */
  clock: "vec4f",
  /** mist by the cloud's surface (per metre), lowest height it gathers at, falloff per metre above, far haze (per metre) */
  haze: "vec4f",
  /** cloud sea: metres to lift it, thickness, roughness of its surface, speed of the drift and the pour (all around 1) */
  cloud: "vec4f",
  wind: "vec4f",
  shadowMatrix: `array<mat4x4f,${CASCADES}>`,
  /** per cascade: world size of a texel, depth range in metres, blend start, far distance */
  shadowInfo: `array<vec4f,${CASCADES}>`,
  /** lamps in use, shadow map width, glows in use, 1 while something may be fading (its shadow is a sieve then) */
  counts: "vec4f",
  /** bloom amount, vignette, grain, saturation */
  grade: "vec4f",
  /** contrast, middle tone it turns about, how far large dark places are opened up (0 = not), how far the far cloud sea takes on the sky's colour */
  curve: "vec4f",
  tintLow: "vec4f",
  tintHigh: "vec4f",
  /** boxes of the clickable things that glow; w of the first corner = how much */
  glowMin: `array<vec4f,${MAX_GLOWS}>`,
  glowMax: `array<vec4f,${MAX_GLOWS}>`,
  /** correction of the clear sky's colour (rgb), amount of high ice cloud */
  air: "vec4f",
  /** towards the real sun, also when it is down and the moon lights the scene; w = the moon's light as a part of the sun's */
  day: "vec4f",
  /** towards the moon; w = its angular radius */
  moon: "vec4f",
  /** what the moon's face sends to the eye, exposed */
  moonLight: "vec4f",
  /** correction of the moonlit sky's colour; w = how much of the sky heaped clouds take */
  moonAir: "vec4f",
  /** where the pointer has been and what was tapped (wgsl/touch.ts) */
  ...TOUCH_FIELDS,
} as const;
export const envBlock = () => defineUniforms("Env", ENV_FIELDS);
export type EnvValues = { [K in keyof typeof ENV_FIELDS]?: number | ArrayLike<number> };

export interface Targets {
  /** Size the scene is drawn at, and the size the temporal pass builds up. */
  width: number;
  height: number;
  outWidth: number;
  outHeight: number;
  depth: GPUTexture;
  color: GPUTexture;
  normal: GPUTexture;
  ambient: GPUTexture;
  extra: GPUTexture;
  /** Lit scene, linear, exposed. */
  hdr: GPUTexture;
}

/** Handed to every pass, every frame. */
export interface FrameContext {
  gpu: Gpu;
  enc: GPUCommandEncoder;
  timers: Timers;
  targets: Targets;
  /** The main camera's View block and the Env block. */
  view: GPUBuffer;
  viewOffset: number;
  env: GPUBuffer;
  /** Count of frames drawn. */
  index: number;
  /** The clock wind, water and clouds go by. */
  seconds: number;
  /** Which way the picture looks (turn from +x towards +z) and how far it sees to each side of that, radians. */
  sight: { turn: number; half: number };
  /** Place on the path (camera frame). */
  at: number;
  /** Nothing from the last frame's buffers may be reused: the camera jumped, or they are new. */
  cut: boolean;
  /** The camera jumped: the finished picture of the last frame is worth nothing either. */
  jump: boolean;
  /** The light and weather this frame is drawn in. */
  moment: Moment;
}

export interface Pass {
  /** Builds pipelines without blocking. Called once, before the first frame. */
  prepare(gpu: Gpu): Promise<void>;
  /** The drawing size changed (or this is the first size). */
  resize(gpu: Gpu, targets: Targets): void;
  encode(ctx: FrameContext): void;
  dispose(): void;
}
