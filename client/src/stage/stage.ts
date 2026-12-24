/// <reference types="@webgpu/types" />
import { gridUniforms, PROBE_FIELDS } from "./bake/volume";
import { openGpu, type Gpu } from "./gpu/device";
import { MemoryCount } from "./gpu/memory";
import { Timers } from "./gpu/timers";
import { bind, inTurn, layout, RENDERED, shader, texture } from "./gpu/make";
import { defineUniforms } from "./gpu/uniforms";
import { cross, dot, invert, length, lookAlong, multiply, normalize, orthographic, perspective, planes, rotate, scale, sub, transform, viewMatrix, type Mat4, type Vec3 } from "./gpu/math";
import { Geometry } from "./geo/geometry";
import { FADE_SHADE_S, INSTANCE, VERTEX_BYTES, VIEW_STRIDE, viewBlock } from "./geo/layout";
import { Air, AIR } from "./passes/air";
import { Breath, handMap } from "./passes/breath";
import { Cloth } from "./passes/cloth";
import { CASCADES, envBlock, MAX_GLOWS, type EnvValues, type FrameContext, type Targets } from "./passes/frame";
import { Fx } from "./passes/fx";
import { Lens } from "./passes/lens";
import { Life, type LifeLook } from "./passes/life";
import { Wakes } from "./passes/life/wakes";
import { NOWHERE, TOUCH_FIELDS, Touches, type Hands } from "./wgsl/touch";
import { RINGS, ringsAt, STIRS } from "./wgsl/water-events";
import { Lighting } from "./passes/lighting";
import { Temporal } from "./passes/temporal";
import { Loader } from "./pack/loader";
import { GBUFFER, MATERIAL_BYTES, SHADOW } from "./wgsl/surface";
import { FORMATION_DOME, kickOf, lampKick, onDome, onRow } from "./scene/kicks";
import { swayOf } from "./scene/sway";
import { fillMovers, MAX_MOVERS, MOVERS, rideAlong } from "./scene/movers";
import type { AnswerName } from "./scene/answers";
import { SentLanterns } from "./scene/sent";
import type { SceneIndex } from "./scene/types";
import { HIGH, SHADOW_DRIFT, shadowTurns, type StageQuality } from "./quality";

export interface Pose {
  position: Vec3;
  quaternion: ArrayLike<number>;
  /** Vertical, degrees. */
  fovY: number;
}

/** Everything about the light and the air at one moment. Physical units before exposure. */
export interface Moment {
  sunDir: Vec3;
  /** Lux-like, linear rgb. */
  sunLight: Vec3;
  skyLight: Vec3;
  /** The baked bounce was worked out for a sun of 1, so this is the sun's light. */
  sunBounce: Vec3;
  sunRadius: number;
  exposure: number;
  haze: [number, number, number, number];
  cloud: [number, number, number, number];
  wind: [number, number, number];
  wet: [number, number, number, number];
  grade: [number, number, number, number];
  curve: [number, number, number, number];
  tintLow: Vec3;
  tintHigh: Vec3;
  /** Correction of the clear sky's colour (rgb), amount of high ice cloud. */
  air: [number, number, number, number];
  /** The same correction for the part of the sky the moon lights. */
  moonAir: Vec3;
  /** How much of the sky heaped clouds take, 0 to 1. */
  heaps: number;
  /** The real sun, also when it is down and `sunDir` is the moon. */
  dayDir: Vec3;
  /** The moon's light as a part of the sun's (0 by day). */
  moonPart: number;
  moonDir: Vec3;
  moonRadius: number;
  /** Candela per square metre of its face. */
  moonLight: Vec3;
  /** How strongly lanterns show. Their colours are light at one metre in the finished picture, whatever the exposure. */
  lamps: number;
}

export { HIGH, type StageQuality } from "./quality";

/** Lanterns farther off than this light nothing, metres. Seen from the summit the formation's still glow. */
const LAMPS_TO = 440;
const DEPTH: GPUTextureFormat = "depth32float";
const NEAR = 0.1;
/** How finely fire, water and smoke are walked through, by the quality of the air. */
const FX_STEPS = { high: 1, medium: 0.4, low: 0 };
const airBlock = () =>
  defineUniforms("Air", { wind: "vec4f", before: "vec4f", skyLight: "vec4f", sunBounce: "vec4f", ...PROBE_FIELDS, wet: "vec4f", touch: "vec4f", water: "vec4f", stirs: `array<vec4f,${STIRS}>`, rings: `array<vec4f,${RINGS}>`, ...TOUCH_FIELDS });

const halton = (i: number, b: number) => {
  let f = 1;
  let r = 0;
  for (let n = i; n > 0; n = Math.floor(n / b)) {
    f /= b;
    r += f * (n % b);
  }
  return r;
};

/** The largest buffer the scene's geometry takes, bytes: most cards of phones hold 128 MB in one, and that is all WebGPU promises. */
export const roomNeeded = (index: Pick<SceneIndex, "packs">) => index.packs.reduce((s, p) => s + p.counts.vertices, 0) * VERTEX_BYTES;

/** The new flight's renderer: one device, one surface shader, a fixed set of passes. */
export class Stage {
  readonly timers: Timers;
  readonly geometry: Geometry;
  readonly loader: Loader;
  targets!: Targets;
  /** Free-standing switches for the lab. */
  tweak: { occlusion: boolean; jitter: boolean; believe: boolean } = { occlusion: true, jitter: true, believe: true };

  private context: GPUCanvasContext;
  private format: GPUTextureFormat;
  private views = Array.from({ length: 1 + CASCADES }, () => viewBlock());
  private env = envBlock();
  private envBuffer: GPUBuffer;
  private airUniform = airBlock();
  private airBuffer: GPUBuffer;
  private shadow: GPUTexture;
  private shadowViews: GPUTextureView[] = [];
  /** What the shadow maps now on the card were drawn with: on the lighter levels some stand for a few frames. */
  private cast = { matrices: new Float32Array(16 * CASCADES), info: new Float32Array(4 * CASCADES), middles: [] as Vec3[] };
  private turns: { of: readonly number[]; at: number[] } = { of: [], at: [] };
  private lighting: Lighting;
  private air: Air;
  private temporal: Temporal;
  private lens: Lens;
  private life: Life;
  /** Water that falls, fire, smoke, the dome, the rainbow (scene/fx.ts). */
  readonly fx: Fx;
  /** The forge's qi wheel runs on a clock of its own (seconds), which stands while the pointer is on a relic. Null: the scene's clock. */
  wheel: number | null = null;
  private wheelBefore: number | null = null;
  /** Banners, flags and ribbons (scene/cloths.ts). */
  readonly cloth: Cloth;
  /** Reduced motion: of the living things only what lies still is drawn. */
  calm = false;
  /** Only these living things, for the lab. */
  only?: LifeLook["only"];
  /** Only these effects, for the lab. */
  onlyFx?: Fx["look"]["only"];
  private lGeo!: GPUBindGroupLayout;
  private lMat!: GPUBindGroupLayout;
  private lMatShadow!: GPUBindGroupLayout;
  private pSolid!: GPURenderPipeline;
  private pSolidFading!: GPURenderPipeline;
  private pLeaf!: GPURenderPipeline;
  private pShadow!: GPURenderPipeline;
  private pShadowFading!: GPURenderPipeline;
  private pShadowLeaf!: GPURenderPipeline;
  /** By which of the two maps of the breath is the newest. */
  private gGeo!: GPUBindGroup[];
  private gMat!: GPUBindGroup;
  private gMatShadow!: GPUBindGroup;
  private materials: GPUBuffer;
  private last?: { still: Mat4; view: Mat4; proj: [number, number]; eye: Vec3 };
  private frame = 0;
  private cutNext = true;
  /** The drawing size has changed since the last frame. */
  private resized = false;
  private windBefore: number[] | null = null;
  private secondsBefore: number | null = null;
  /** Where on the path the last frame was and how many packs were up: a change of either may set things fading. */
  private before = { at: -1, loaded: 0 };
  private backwards = false;
  /** Seconds until all that comes or goes has done so. */
  private fading = 0;
  private moverRows = new Float32Array(MAX_MOVERS * 24);
  private noVolume: GPUTexture;
  lost = false;
  /** Clickable things that glow in this frame: their boxes and how much, 0 to 1. */
  glows: { center: Vec3; size: Vec3; amount: number }[] = [];
  private touched: [number, number, number, number] = [0, 0, 0, 0];
  private wakes = new Wakes();
  /** The pointer as a breath of wind, and what was tapped (wgsl/touch.ts). */
  readonly touches = new Touches();
  /** That breath as a map of the picture, for all that asks at thousands of places. */
  private breath: Breath;
  /** The last frame's matrix of it, or null when there was none. */
  private handBefore: number[] | null = null;
  /** Sky lanterns the visitor has sent up (scene/sent.ts). */
  readonly sent = new SentLanterns();
  private rings = new Float32Array(RINGS * 4);
  private seconds = 0;
  /** How far down the picture reaches, radians over the horizon. */
  private low = 0;

  private constructor(readonly gpu: Gpu, readonly canvas: HTMLCanvasElement | OffscreenCanvas, readonly index: SceneIndex, base: string, readonly quality: StageQuality) {
    const { device } = gpu;
    this.context = canvas.getContext("webgpu") as GPUCanvasContext;
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.context.configure({ device, format: this.format, alphaMode: "opaque" });
    this.timers = new Timers(gpu);
    const sum = (k: keyof SceneIndex["packs"][0]["counts"]) => index.packs.reduce((s, p) => s + p.counts[k], 0);
    this.geometry = new Geometry(
      gpu,
      {
        vertices: sum("vertices"),
        lights: Math.max(1, sum("lights")),
        tris: sum("tris"),
        clusters: sum("clusters"),
        meshes: sum("meshes"),
        instances: sum("instances"),
        ...quality.room,
      },
      1 + CASCADES,
    );
    const uniform = (label: string, size: number) => device.createBuffer({ label, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.envBuffer = uniform("env", this.env.size);
    this.airBuffer = uniform("air", this.airUniform.size);
    this.materials = device.createBuffer({ label: "materials", size: MATERIAL_BYTES * 256, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.shadow = device.createTexture({ label: "sun shadows", size: [quality.shadowSize, quality.shadowSize, CASCADES], format: DEPTH, usage: RENDERED });
    this.shadowViews = Array.from({ length: CASCADES }, (_, i) => this.shadow.createView({ dimension: "2d", baseArrayLayer: i, arrayLayerCount: 1 }));
    this.noVolume = device.createTexture({ label: "no volume", size: [1, 4, 1], dimension: "3d", format: "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING });
    const views = this.geometry.views;
    this.lighting = new Lighting(gpu, views, this.envBuffer, quality.lean);
    this.air = new Air(gpu, views, this.envBuffer, AIR[quality.air ?? "high"]);
    this.air.shadow = this.shadow;
    this.air.lamps = this.lighting.lamps;
    this.air.base = base;
    this.breath = new Breath(gpu, views, this.envBuffer);
    this.air.breath = this.breath.drift;
    this.temporal = new Temporal(gpu, views, this.envBuffer);
    this.lens = new Lens(gpu, views, this.envBuffer, this.format);
    this.life = new Life(gpu, views, this.envBuffer);
    Object.assign(this.life, { breath: this.breath.drift, shadow: this.shadow, reach: this.air.cloudShade, sky: this.air.sky, mist: this.air["mistSum"], lamps: this.lighting.lamps });
    this.fx = new Fx(gpu, views, this.envBuffer);
    Object.assign(this.fx, { shadow: this.shadow, reach: this.air.cloudShade, sky: this.air.sky, mist: this.air["mistSum"], noise: this.air["maps"].noise, lamps: this.lighting.lamps });
    this.lighting.shadow = this.shadow;
    this.lighting.sky = this.air.sky;
    this.lighting.cloudShade = this.air.cloudShade;
    this.lighting.last = this.temporal.last;
    this.loader = new Loader(gpu, index, base, this.geometry, this.materials, quality.bumps);
    this.cloth = new Cloth(gpu);
    this.loader.onPack = (pack, at) => this.cloth.hang(pack, at.meshes);
    device.lost.then(() => (this.lost = true));
  }

  static async create(canvas: HTMLCanvasElement | OffscreenCanvas, index: SceneIndex, base: string, opts: { debug?: boolean; quality?: StageQuality; bare?: boolean } = {}): Promise<Stage | null> {
    const gpu = await openGpu(opts.debug, opts.bare);
    if (!gpu) return null;
    const need = roomNeeded(index);
    if (need > Math.min(gpu.device.limits.maxStorageBufferBindingSize, gpu.device.limits.maxBufferSize)) {
      gpu.device.destroy();
      throw new Error(`this card's buffers end at ${Math.round(gpu.device.limits.maxStorageBufferBindingSize / 1048576)} MB and the scene needs ${Math.round(need / 1048576)}`);
    }
    gpu.thrift = opts.quality?.thrift;
    if (gpu.thrift) gpu.memory ??= new MemoryCount(gpu.device);
    const s = new Stage(gpu, canvas, index, base, opts.quality ?? HIGH);
    await s.prepare();
    return s;
  }

  private async prepare() {
    const { gpu } = this;
    const { device } = gpu;
    const V = GPUShaderStage.VERTEX;
    const F = GPUShaderStage.FRAGMENT;
    this.lGeo = layout(gpu, { 0: "uniform+offset", 1: "read", 2: "read", 3: "read", 4: "read", 5: "read", 6: "read", 7: "uniform", 8: "tex-3d", 9: "tex-3d", 10: "sampler", 11: "uniform", 12: "read:vertex", 13: "tex", 14: "tex", 15: "sampler" }, V | F, "surface");
    this.lMat = layout(gpu, { 0: "read", 1: "tex-array", 2: "tex-array", 3: "tex-array", 4: "tex-array", 5: "tex-array", 6: "tex-array", 7: "sampler" }, F, "materials");
    this.lMatShadow = layout(gpu, { 0: "read", 5: "tex-array", 7: "sampler" }, F, "shadow materials");
    // Each is made for the first of the three that share it.
    let gbuffer: GPUShaderModule | undefined;
    let shades: GPUShaderModule | undefined;
    const full = device.createPipelineLayout({ bindGroupLayouts: [this.lGeo, this.lMat] });
    const shadowLayout = device.createPipelineLayout({ bindGroupLayouts: [this.lGeo, this.lMatShadow] });
    const targets: GPUColorTargetState[] = [
      { format: "rgba8unorm-srgb" },
      { format: "rgb10a2unorm" },
      { format: gpu.has.rg11 ? "rg11b10ufloat" : "rgba16float" },
      { format: "rgba8unorm" },
    ];
    const surface = (label: string, entry: string, cull: GPUCullMode) =>
      inTurn(gpu, () => {
        const program = (gbuffer ??= shader(gpu, GBUFFER, "surface"));
        return device.createRenderPipelineAsync({
          label,
          layout: full,
          vertex: { module: program, entryPoint: "vs" },
          fragment: { module: program, entryPoint: entry, targets },
          primitive: { topology: "triangle-list", cullMode: cull },
          depthStencil: { format: DEPTH, depthCompare: "greater", depthWriteEnabled: true },
        });
      });
    const cast = (label: string, vs: string, fs?: string) =>
      inTurn(gpu, () => {
        const program = (shades ??= shader(gpu, SHADOW, "shadow"));
        return device.createRenderPipelineAsync({
          label,
          layout: shadowLayout,
          vertex: { module: program, entryPoint: vs },
          fragment: fs ? { module: program, entryPoint: fs, targets: [] } : undefined,
          primitive: { topology: "triangle-list", cullMode: "none" },
          depthStencil: { format: DEPTH, depthCompare: "greater", depthWriteEnabled: true, depthBias: -2, depthBiasSlopeScale: -1.6 },
        });
      });
    [this.pSolid, this.pSolidFading, this.pLeaf, this.pShadow, this.pShadowFading, this.pShadowLeaf] = await Promise.all([
      surface("solid", "fs", "none"),
      surface("solid, fading", "fsFading", "none"),
      surface("leaves", "leaf", "none"),
      cast("solid shadow", "vs"),
      cast("solid shadow, fading", "vsFading", "fading"),
      cast("leaf shadow", "vsLeaf", "cut"),
      this.geometry.prepare(),
      this.lighting.prepare(gpu),
      this.air.prepare(gpu),
      this.temporal.prepare(gpu),
      this.lens.prepare(gpu),
      this.life.prepare(gpu),
      this.fx.prepare(gpu),
      this.loader.prepare(),
      this.cloth.prepare(),
      this.breath.prepare(),
    ]);
    this.bindSurface();
    this.loader.onVolume = () => this.bindSurface();
  }

  private bindSurface() {
    const { gpu, geometry: o, loader } = this;
    const smooth = gpu.device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    const aniso = gpu.device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: this.quality.aniso });
    const { swing } = this.breath;
    this.gGeo = ([0, 1] as const).map((turn) => bind(gpu, this.lGeo, {
      0: { buffer: o.views, size: viewBlock().size },
      1: o.meshes.buffer,
      2: o.instances.buffer,
      3: o.clusters.buffer,
      4: o.vertices.buffer,
      5: o.lights.buffer,
      6: o.visible,
      7: this.airBuffer,
      8: loader.volumeSky ?? this.noVolume,
      9: loader.volumeSun ?? this.noVolume,
      10: smooth,
      11: o.movers,
      12: this.cloth.points,
      13: swing[turn],
      14: swing[1 - turn],
      15: smooth,
    }));
    const t = loader.sets;
    this.gMat = bind(gpu, this.lMat, { 0: this.materials, 1: t.tile.color.view, 2: t.tile.normal.view, 3: t.scan.color.view, 4: t.scan.normal.view, 5: t.leaf.color.view, 6: t.leaf.normal.view, 7: aniso });
    this.gMatShadow = bind(gpu, this.lMatShadow, { 0: this.materials, 5: t.leaf.color.view, 7: aniso });
  }

  /**
   * `share`: how much of the tier's drawing size is used (a side). A change of it alone keeps the picture on the screen:
   * the smoothing over time goes on building it up at full size, from fewer new pixels.
   */
  resize(outWidth: number, outHeight: number, share = 1) {
    const { gpu } = this;
    const width = Math.max(64, Math.round(outWidth * this.quality.renderScale * share));
    const height = Math.max(64, Math.round(outHeight * this.quality.renderScale * share));
    const old = this.targets;
    const same = old && old.outWidth === outWidth && old.outHeight === outHeight;
    if (!same) {
      this.canvas.width = outWidth;
      this.canvas.height = outHeight;
    }
    if (old) for (const t of [old.depth, old.color, old.normal, old.ambient, old.extra, old.hdr]) t.destroy();
    const make = (label: string, f: GPUTextureFormat, more = 0) => texture(gpu, label, width, height, f, RENDERED | more);
    this.targets = {
      width,
      height,
      outWidth,
      outHeight,
      depth: make("depth", DEPTH, GPUTextureUsage.COPY_SRC),
      color: make("colour", "rgba8unorm-srgb"),
      normal: make("normal", "rgb10a2unorm"),
      ambient: make("ambient", gpu.has.rg11 ? "rg11b10ufloat" : "rgba16float"),
      extra: make("extra", "rgba8unorm"),
      hdr: make("lit", "rgba16float"),
    };
    this.geometry.resize(width, height, this.targets.depth);
    if (this.air.shape(width, height)) this.fx.mist = this.life.mist = this.air["mistSum"];
    this.fx.resize(gpu, this.targets);
    this.temporal.lively = this.fx.lively;
    for (const p of [this.temporal, this.lighting, this.air, this.lens]) p.resize(gpu, this.targets);
    this.resized = true;
    if (!same) this.cutNext = true;
  }

  /** A finger through the water at (x, z): small rings, and at a quick one the koi shy away. */
  stir(x: number, z: number, hard: number) {
    this.wakes.stir(x, z, this.seconds, hard);
  }

  /** The pointer looks along this ray: whatever is light under it gives way. `sea`: where that meets the open sea of cloud, if it does. */
  breathe(eye: Vec3, dir: Vec3, sea: Vec3 | null = null) {
    this.touches.breathe(eye, dir, this.seconds);
    if (sea) this.air.dents.draw(sea, eye, this.seconds);
  }

  /** Something was tapped that answers by itself (scene/answers.ts). */
  answer(name: AnswerName, at: Vec3) {
    const eye = this.last?.eye;
    if (name === "LANTERN") {
      if (eye) this.sent.send(eye, normalize(sub(at, eye)), this.low, this.seconds);
      return;
    }
    // The formation is touched where the hand goes through its skin, the jade at the slip that hangs nearest.
    const place = name === "ARRAY" && eye ? onDome(eye, at, FORMATION_DOME) : name === "CHIMES" ? onRow(at) : at;
    this.touches.tap(name, place, this.seconds);
  }

  /** Rings on the pond, from this point. */
  touchWater(x: number, z: number) {
    this.touched = [x, z, this.seconds, 1];
  }

  /** The next frame shares nothing with the last one (a jump on the map). */
  cut() {
    this.cutNext = true;
  }

  /** Says which maps have to be drawn in this frame: all with `all`, else those whose turn it is and those the view has left. */
  private writeCascades(eye: Vec3, q: ArrayLike<number>, tanX: number, tanY: number, sun: Vec3, at: number, lodScale: number, all: boolean) {
    const size = this.quality.shadowSize;
    const forward = rotate(q, [0, 0, -1]);
    const { matrices, info, middles } = this.cast;
    const every = this.quality.shadowEvery;
    if (this.turns.of !== every) this.turns = { of: every, at: shadowTurns(every) };
    const due: number[] = [];
    let near = NEAR;
    const diag = tanX * tanX + tanY * tanY;
    for (let c = 0; c < CASCADES; c++) {
      const far = this.quality.cascades[c];
      // The smallest ball around this slice of the view.
      let mid = Math.min(far, ((near + far) * (1 + diag)) / 2);
      let radius = Math.max(Math.hypot(far - mid, far * Math.sqrt(diag)), Math.hypot(mid - near, near * Math.sqrt(diag)));
      // A map that stands while the view goes on needs a border to go into.
      if (every[c] > 1) radius *= 1.03;
      mid = Math.min(mid, far);
      const texel = (radius * 2) / size;
      const center: Vec3 = [eye[0] + forward[0] * mid, eye[1] + forward[1] * mid, eye[2] + forward[2] * mid];
      near = far * 0.9;
      if (!all && middles[c] && this.frame % every[c] !== this.turns.at[c] && length(sub(center, middles[c])) < radius * SHADOW_DRIFT) continue;
      middles[c] = center;
      due.push(c);
      const dir = scale(sun, -1);
      const lookAt = lookAlong([0, 0, 0], dir, Math.abs(dir[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]);
      const cc = transform(lookAt, center);
      // Whole texels only, so shadow edges do not crawl as the camera moves.
      const x = Math.round(cc[0] / texel) * texel;
      const y = Math.round(cc[1] / texel) * texel;
      const front = 3600;
      const range = front + radius * 2;
      const zn = -cc[2] - radius - front;
      const proj = orthographic(x - radius, x + radius, y - radius, y + radius, zn, zn + range);
      const m = multiply(proj, lookAt);
      matrices.set(m, c * 16);
      info.set([texel, range, 0, far], c * 4);
      const pl = planes(m).flat();
      const error = 1.6 + c * 0.6;
      this.views[1 + c].set({
        viewProj: m,
        stillViewProj: m,
        prevViewProj: m,
        invViewProj: m,
        view: lookAt,
        prevView: lookAt,
        planes: pl,
        eye: [...center, 1],
      eyeBefore: [...center, 1],
        size: [size, size, 1 / size, 1 / size],
        lodEye: [...eye, lodScale],
        forward: [...dir, 0],
        jitter: [0, 0, 0, 1],
        flags: [1, 0, 1, INSTANCE.castShadow | (INSTANCE.hidden << 16)],
        tune: [at, error, Math.max(1.5 + c, (error * this.quality.shadowMin) / this.quality.shadowError), error / (this.quality.shadowError * texel)],
        proj: [1, 1, 1, 1],
      });
      this.gpu.queue.writeBuffer(this.geometry.views, (1 + c) * VIEW_STRIDE, this.views[1 + c].data);
    }
    return due;
  }

  render(pose: Pose, moment: Moment, at: number, seconds: number, target?: GPUTextureView) {
    const { gpu, geometry, targets: t } = this;
    this.seconds = seconds;
    const jump = this.cutNext;
    // New buffers hold nothing of the last frame either, though the finished picture does.
    const cut = jump || this.resized;
    this.cutNext = false;
    this.resized = false;
    this.frame++;
    const aspect = t.outWidth / t.outHeight;
    const fov = (pose.fovY * Math.PI) / 180;
    const tanY = Math.tan(fov / 2);
    const tanX = tanY * aspect;
    const proj = perspective(fov, aspect, NEAR);
    const view = viewMatrix(pose.position, pose.quaternion);
    const still = multiply(proj, view);
    const phases = Math.max(16, Math.ceil(16 / this.quality.renderScale ** 2));
    const j = this.tweak.jitter ? [halton((this.frame % phases) + 1, 2) - 0.5, halton((this.frame % phases) + 1, 3) - 0.5] : [0, 0];
    const jx = (j[0] * 2) / t.width;
    const jy = (j[1] * 2) / t.height;
    const shifted = proj.slice() as Mat4;
    // clip.xy += j * clip.w, and clip.w is -z here.
    shifted[8] -= jx;
    shifted[9] -= jy;
    const vp = multiply(shifted, view);
    const p: [number, number] = [proj[0], proj[5]];
    const last = this.last && !jump ? this.last : { still, view, proj: p, eye: pose.position };
    const lodScale = t.height / (2 * tanY);
    const forward = rotate(pose.quaternion, [0, 0, -1]);
    this.low = Math.asin(Math.max(-1, Math.min(1, forward[1]))) - fov / 2;
    this.views[0].set({
      viewProj: vp,
      invViewProj: invert(vp),
      stillViewProj: still,
      prevViewProj: last.still,
      view,
      prevView: last.view,
      planes: planes(vp).flat(),
      eye: [...pose.position, 1],
      eyeBefore: [...last.eye, 1],
      size: [t.width, t.height, 1 / t.width, 1 / t.height],
      lodEye: [...pose.position, lodScale],
      forward: [...forward, NEAR],
      jitter: [jx, jy, 0, 1],
      flags: [0, this.tweak.occlusion && !cut ? 1 : 0, geometry.hizMips, (INSTANCE.hidden | INSTANCE.shadowOnly) << 16],
      // The first picture at a new size has no last depth to hide things by and would overrun the lists: it is drawn a little coarser.
      tune: [at, this.quality.lodPixels * (cut && !jump ? 1.8 : 1), this.quality.minPixels, 1e9],
      proj: [...p, ...last.proj],
    });
    this.last = { still, view, proj: p, eye: pose.position };
    const { matrices, info } = this.cast;
    const due = this.writeCascades(pose.position, pose.quaternion, tanX, tanY, moment.sunDir, at, lodScale, jump);
    gpu.queue.writeBuffer(geometry.views, 0, this.views[0].data);

    // With reduced motion the clock stands still, so there things are there or not at once.
    const whole = jump || this.calm;
    const dt = Math.min(Math.max(seconds - (this.secondsBefore ?? seconds), 0), 0.1);
    const { loaded } = this.loader;
    if (this.before.at !== at || this.before.loaded !== loaded) this.fading = FADE_SHADE_S + 0.1;
    this.fading = whole ? 0 : Math.max(0, this.fading - dt);
    if (at !== this.before.at) this.backwards = at < this.before.at;
    this.before = { at, loaded };
    const [solid, shade] = this.fading > 0 ? [this.pSolidFading, this.pShadowFading] : [this.pSolid, this.pShadow];

    const ex = moment.exposure;
    const wheel = this.wheel ?? seconds;
    const hands = this.calm ? null : this.touches.hands(seconds);
    const handsBefore = hands && this.touches.hands(this.secondsBefore ?? seconds);
    const lamps = this.writeLamps(pose.position, planes(still), seconds, moment.lamps, hands);
    const glows = this.glows.slice(0, MAX_GLOWS);
    const values: EnvValues = {
      sunDir: [...moment.sunDir, moment.sunRadius],
      sunLight: [...scale(moment.sunLight, ex), 0],
      skyLight: [...scale(moment.skyLight, ex), 0],
      clock: [seconds, this.frame, at, ex],
      haze: moment.haze,
      cloud: moment.cloud,
      wind: [...moment.wind, seconds],
      shadowMatrix: matrices,
      shadowInfo: info,
      counts: [lamps, this.quality.shadowSize, glows.length, this.fading > 0 ? 1 : 0],
      glowMin: glows.flatMap((g) => [...g.center.map((v, i) => v - g.size[i] / 2 - 0.2), g.amount]),
      glowMax: glows.flatMap((g) => [...g.center.map((v, i) => v + g.size[i] / 2 + 0.2), 0]),
      grade: moment.grade,
      curve: moment.curve,
      tintLow: [...moment.tintLow, 0],
      tintHigh: [...moment.tintHigh, 0],
      air: moment.air,
      moonAir: [...moment.moonAir, moment.heaps],
      day: [...moment.dayDir, moment.moonPart],
      moon: [...moment.moonDir, moment.moonRadius],
      moonLight: [...scale(moment.moonLight, ex), 0],
    };
    const touch = this.touches.rows(seconds, this.calm);
    this.lighting.answering = touch.touched[1] > 0;
    // Dents in the cloud: what the pointer drew there, or a tap on it.
    const blown = touch.touched[0] > 0;
    if (blown) {
      const map = handMap(still);
      Object.assign(touch, { handMap: map, handBefore: this.handBefore ?? NOWHERE, handRight: [view[0], view[4], view[8], 0], handUp: [view[1], view[5], view[9], 0] });
      this.handBefore = map;
    } else this.handBefore = null;
    const level = this.air.dents.settle(seconds) ?? this.touches.all("CLOUD").at(-1)?.at[1] ?? null;
    this.air.dented = level !== null && !this.calm;
    if (this.air.dented) touch.touched.splice(2, 2, 1, level!);
    this.env.set({ ...values, ...touch });
    gpu.queue.writeBuffer(this.envBuffer, 0, this.env.data);
    const wind = [...moment.wind, seconds];
    const grid = gridUniforms(this.loader.volumeSky ? (this.index.volume?.grids ?? []) : [], this.loader.lit);
    this.airUniform.set({
      wind,
      before: this.windBefore ?? wind,
      skyLight: [...scale(moment.skyLight, ex), this.frame],
      sunBounce: [...scale(moment.sunBounce, ex), wheel],
      probeMin: grid.min,
      probeScale: grid.scale,
      probeDim: grid.dim,
      wet: moment.wet,
      touch: this.touched,
      water: [this.calm ? 0 : 1, this.calm ? 0 : this.wakes.settle(seconds), this.calm ? 0 : ringsAt(seconds, pose.position, this.rings, this.touches.all("BLOSSOM").map((b) => b.second)), 0],
      stirs: this.wakes.stirs,
      rings: this.rings,
      ...touch,
    });
    this.windBefore = wind;
    const passed = seconds - (this.secondsBefore ?? seconds);
    if (MOVERS.length) {
      fillMovers(this.moverRows, seconds, this.secondsBefore ?? seconds, MOVERS, [wheel, this.wheelBefore ?? wheel], (m, when) => swayOf(m, when ? (this.secondsBefore ?? seconds) : seconds, wind) ?? (hands && handsBefore ? kickOf(m, when ? handsBefore : hands) : null));
      gpu.queue.writeBuffer(geometry.movers, 0, this.moverRows);
    }
    this.secondsBefore = seconds;
    this.wheelBefore = wheel;
    gpu.queue.writeBuffer(this.airBuffer, 0, this.airUniform.data);
    geometry.writeCaps(whole, dt, this.backwards);

    const enc = gpu.device.createCommandEncoder({ label: "frame" });
    this.timers.begin();
    // Steeply up or down it sees more of the round than it is wide.
    const flat = Math.hypot(forward[0], forward[2]);
    const sight = { turn: Math.atan2(forward[2], forward[0]), half: Math.atan2(tanX, Math.max(flat - tanY * Math.abs(forward[1]), 0)) };
    const ctx: FrameContext = { gpu, enc, timers: this.timers, targets: t, view: geometry.views, viewOffset: 0, env: this.envBuffer, index: this.frame, seconds, sight, at, cut, jump, moment };

    if (blown) this.breath.encode(enc, this.timers);
    const { rate, share } = this.quality.cloth ?? { rate: 480, share: 1 };
    this.cloth.encode(enc, this.timers, { eye: pose.position, seconds, dt: passed, wind: moment.wind, jump, calm: this.calm, rate, share, touch, touches: this.touches });
    for (const c of due) {
      const offset = (1 + c) * VIEW_STRIDE;
      geometry.cull(enc, this.timers, offset, `shadow ${c}`, 1, () => {
        const pass = enc.beginRenderPass({
          label: `shadow ${c}`,
          colorAttachments: [],
          depthStencilAttachment: { view: this.shadowViews[c], depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "store" },
          timestampWrites: this.timers.pass(`shadow ${c}`),
        });
        pass.setBindGroup(0, this.gGeo[this.breath.turn], [offset]);
        pass.setBindGroup(1, this.gMatShadow);
        pass.setPipeline(shade);
        geometry.drawSolid(pass);
        pass.setPipeline(this.pShadowLeaf);
        geometry.drawLeaves(pass);
        pass.end();
      });
    }
    const colorViews = [t.color, t.normal, t.ambient, t.extra].map((x) => x.createView());
    const depthView = t.depth.createView();
    geometry.cull(enc, this.timers, 0, "main", 2, (round) => {
      const op: GPULoadOp = round ? "load" : "clear";
      const pass = enc.beginRenderPass({
        label: `surfaces ${round}`,
        colorAttachments: colorViews.map((view) => ({ view, loadOp: op, storeOp: "store", clearValue: [0, 0, 0, 0] })),
        depthStencilAttachment: { view: depthView, depthLoadOp: op, depthClearValue: 0, depthStoreOp: "store" },
        timestampWrites: this.timers.pass(`surfaces ${round}`),
      });
      pass.setBindGroup(0, this.gGeo[this.breath.turn], [0]);
      pass.setBindGroup(1, this.gMat);
      pass.setPipeline(solid);
      geometry.drawSolid(pass);
      pass.setPipeline(this.pLeaf);
      geometry.drawLeaves(pass);
      pass.end();
    });
    this.air.encodeSky(ctx);
    this.lighting.encode(ctx);
    this.air.encode(ctx);
    this.fx.look = { at, seconds, wheel, planes: planes(still), eye: pose.position, steps: FX_STEPS[this.quality.air ?? "high"], only: this.onlyFx, hands };
    this.fx.encode(ctx);
    this.temporal.believe = this.tweak.believe;
    this.temporal.encode(ctx);
    this.life.look = { at, seconds, planes: planes(still), share: this.quality.life ?? 1, calm: this.calm, only: this.only, wakes: this.wakes, click: this.touched, hands, sent: this.sent };
    this.life.encode(ctx);
    this.lens.finishInto(ctx, this.temporal.result, target ?? this.context.getCurrentTexture().createView(), this.life.result);
    const read = this.timers.end(enc);
    gpu.queue.submit([enc.finish()]);
    read?.();
  }

  private lampData = new Float32Array(96 * 8);
  /** The lamps whose light can reach the picture, nearest first. Every pixel asks every one of them, so the fewer the better. */
  private writeLamps(eye: Vec3, sides: number[][], seconds: number, ex: number, hands: Hands | null): number {
    const own = this.calm ? [] : this.sent.lamps(seconds);
    const near = (own.length ? [...this.index.lamps, ...own] : this.index.lamps)
      .map((l) => (l.rides ? { ...l, position: rideAlong(l.rides, l.position, this.wheel ?? seconds) } : l))
      .map((l, i) => ({ l, i, d: length(sub(l.position, eye)) - l.reach }))
      .filter(({ l, d }) => d < LAMPS_TO && sides.every((s) => s[0] * l.position[0] + s[1] * l.position[1] + s[2] * l.position[2] + s[3] > -l.reach))
      .sort((a, b) => a.d - b.d)
      .slice(0, 96);
    near.forEach(({ l, i, d }, k) => {
      const f = l.flicker ?? 0.06;
      // Far ones come up slowly, or a court would light up from one frame to the next.
      const s = Math.min(1, (LAMPS_TO - d) / 120) * (1 + f * (Math.sin(seconds * 7.3 + i * 1.7) * 0.5 + Math.sin(seconds * 12.9 + i * 2.9) * 0.3 + Math.sin(seconds * 3.1 + i) * 0.4)) * (hands ? lampKick(l.position, hands) : 1);
      this.lampData.set([...l.position, l.reach, l.color[0] * s * ex, l.color[1] * s * ex, l.color[2] * s * ex, l.size ?? 0.15], k * 8);
    });
    if (near.length) this.gpu.queue.writeBuffer(this.lighting.lamps, 0, this.lampData, 0, near.length * 8);
    return near.length;
  }

  /** What the last frame drew, for the lab: waits for the card. */
  async readCounts(): Promise<Uint32Array> {
    const buf = this.gpu.device.createBuffer({ size: 64, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = this.gpu.device.createCommandEncoder();
    enc.copyBufferToBuffer(this.geometry.counters, 0, buf, 0, 64);
    this.gpu.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const out = new Uint32Array(buf.getMappedRange().slice(0));
    buf.destroy();
    return out;
  }

  dispose() {
    this.loader.dispose();
    this.geometry.dispose();
    for (const p of [this.lighting, this.air, this.temporal, this.lens, this.life, this.fx, this.cloth, this.breath]) p.dispose();
    this.shadow.destroy();
    this.gpu.device.destroy();
  }
}
export { cross, dot, normalize };
