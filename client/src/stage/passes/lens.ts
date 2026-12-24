/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, fullscreen, layout, RENDERED, texture } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { AIR_ANSWERS } from "../wgsl/answers";
import { FULLSCREEN, SCREEN_HEAD } from "../wgsl/light";
import type { FrameContext, Pass, Targets } from "./frame";

const LIFE_OVER = /* wgsl */ `
/** Petals, birds and smoke lie over the scene as light and cover (passes/life.ts). Several may add up to more than whole. */
fn lifeOver(c: vec3f, v: vec4f) -> vec3f { return c * (1.0 - min(v.a, 1.0)) + v.rgb / max(v.a, 1.0); }
`;
/** Glow around bright things: the picture halved again and again, then added back up. */
const DOWN = /* wgsl */ `
${FULLSCREEN}
${LIFE_OVER}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@group(0) @binding(2) var tLife: texture_2d<f32>;
override FIRST: bool = false;
override LIFE: bool = false;
fn at4(uv: vec2f, o: vec2f) -> vec3f {
  let q = uv + o / vec2f(textureDimensions(src));
  let c = textureSampleLevel(src, s, q, 0.0).rgb;
  if (LIFE) { return lifeOver(c, textureSampleLevel(tLife, s, q, 0.0)); }
  return c;
}
fn tame(c: vec3f) -> vec4f { let w = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let uv = p.xy * 2.0 / vec2f(textureDimensions(src));
  let a = at4(uv, vec2f(-2.0, -2.0)); let b = at4(uv, vec2f(0.0, -2.0)); let c = at4(uv, vec2f(2.0, -2.0));
  let d = at4(uv, vec2f(-2.0, 0.0)); let e = at4(uv, vec2f(0.0, 0.0)); let f = at4(uv, vec2f(2.0, 0.0));
  let g = at4(uv, vec2f(-2.0, 2.0)); let h = at4(uv, vec2f(0.0, 2.0)); let i = at4(uv, vec2f(2.0, 2.0));
  let j = at4(uv, vec2f(-1.0, -1.0)); let k = at4(uv, vec2f(1.0, -1.0)); let l = at4(uv, vec2f(-1.0, 1.0)); let m = at4(uv, vec2f(1.0, 1.0));
  if (FIRST) {
    var q = tame((j + k + l + m) * 0.25) * 0.5 + (tame((a + b + d + e) * 0.25) + tame((b + c + e + f) * 0.25) + tame((d + e + g + h) * 0.25) + tame((e + f + h + i) * 0.25)) * 0.125;
    return vec4f(min(q.rgb / q.a, vec3f(200.0)), 1.0);
  }
  return vec4f(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
}
`;
const UP = /* wgsl */ `
${FULLSCREEN}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(src));
  let uv = p.xy * 0.5 / size;
  let o = 1.0 / size;
  var c = textureSampleLevel(src, s, uv, 0.0).rgb * 4.0;
  c += (textureSampleLevel(src, s, uv + vec2f(o.x, 0.0), 0.0).rgb + textureSampleLevel(src, s, uv - vec2f(o.x, 0.0), 0.0).rgb
      + textureSampleLevel(src, s, uv + vec2f(0.0, o.y), 0.0).rgb + textureSampleLevel(src, s, uv - vec2f(0.0, o.y), 0.0).rgb) * 2.0;
  c += textureSampleLevel(src, s, uv + o, 0.0).rgb + textureSampleLevel(src, s, uv - o, 0.0).rgb
     + textureSampleLevel(src, s, uv + vec2f(o.x, -o.y), 0.0).rgb + textureSampleLevel(src, s, uv + vec2f(-o.x, o.y), 0.0).rgb;
  return vec4f(c / 16.0, 0.62);
}
`;
/** The last step: glow, tone curve, grade, a little sharpening and grain, and out to the screen. */
const FINISH = /* wgsl */ `
${SCREEN_HEAD}
${FULLSCREEN}
${LIFE_OVER}
${AIR_ANSWERS}
override LIFE: bool = false;
@group(0) @binding(6) var tDepth: texture_depth_2d;
@group(0) @binding(5) var tLife: texture_2d<f32>;
@group(0) @binding(2) var tScene: texture_2d<f32>;
@group(0) @binding(3) var tGlow: texture_2d<f32>;
@group(0) @binding(4) var s: sampler;
// AgX (Troy Sobotka): keeps bright saturated light from turning into flat neon. Fitted curve by Benjamin Wrensch.
fn agx(c0: vec3f) -> vec3f {
  let into = mat3x3f(vec3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051), vec3f(0.0784335999999992, 0.878468636469772, 0.0784336), vec3f(0.0792237451477643, 0.0791661274605434, 0.879142973793104));
  var c = max(into * c0, vec3f(1e-10));
  c = clamp((log2(c) + 12.47393) / (4.026069 + 12.47393), vec3f(0.0), vec3f(1.0));
  let c2 = c * c; let c4 = c2 * c2;
  return 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + 0.4298 * c2 + 0.1191 * c - 0.00232;
}
fn agxOut(c: vec3f) -> vec3f {
  let back = mat3x3f(vec3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438), vec3f(-0.0980208811401368, 1.15190312990417, -0.0980434501171241), vec3f(-0.0990297440797205, -0.0989611768448433, 1.15107367264116));
  return back * c;
}
/** Shade darker than this, on average around a pixel, counts as a large dark place. */
const DARK = 0.055;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(tScene));
  let uv = at.xy / size;
  let px = vec2i(at.xy);
  let top = vec2i(size) - 1;
  var bent = vec3f(0.0);
  if (env.touched.y > 0.0) {
    let d = textureLoad(tDepth, vec2i(uv * view.size.xy), 0);
    bent = pressed(uv, select(1e6, view.forward.w / d, d > 0.0));
  }
  var c = textureLoad(tScene, px, 0).rgb;
  let nx = textureLoad(tScene, max(px - vec2i(1, 0), vec2i(0)), 0).rgb + textureLoad(tScene, min(px + vec2i(1, 0), top), 0).rgb
         + textureLoad(tScene, max(px - vec2i(0, 1), vec2i(0)), 0).rgb + textureLoad(tScene, min(px + vec2i(0, 1), top), 0).rgb;
  let soft = nx * 0.25;
  let lc = luma(c); let ls = luma(soft);
  // Beside something that glows, sharpening would draw a black line round it.
  c *= clamp(1.0 + 0.55 * (lc - ls) / (max(lc, ls) + 0.02), mix(0.72, 1.0, smoothstep(0.8, 2.0, ls)), 1.35);
  if (any(bent != vec3f(0.0))) { c = textureSampleLevel(tScene, s, uv + bent.xy, 0.0).rgb * (1.0 + bent.z) + env.skyLight.rgb * bent.z * 0.06; }
  if (LIFE) { c = lifeOver(c, textureLoad(tLife, px, 0)); }
  let around = textureSampleLevel(tGlow, s, uv, 0.0).rgb;
  c = mix(c, around, env.grade.x);
  // An eye that rests on a large dark place opens up. Only wide shade is lifted, so what is small and dark stays so.
  if (env.curve.z > 0.0) { c *= clamp(pow(DARK / max(luma(around), 1e-5), env.curve.z), 1.0, 2.6); }
  let q = (uv - 0.5) * vec2f(size.x / size.y, 1.0);
  c *= 1.0 / sq(1.0 + dot(q, q) * env.grade.y);
  var v = agx(c);
  // The look: contrast around middle grey, then colour, then a cool or warm lean for shadows and lights.
  // Steeper on both sides of one middle tone, so shade gets deeper and the sun brighter, and neither clips.
  let mid = env.curve.y; let k = env.curve.x;
  v = sat3(v);
  v = select(1.0 - (1.0 - mid) * pow((1.0 - v) / (1.0 - mid), vec3f(k)), mid * pow(v / mid, vec3f(k)), v < vec3f(mid));
  let y = luma(v);
  v = y + (v - y) * env.grade.w;
  v *= mix(env.tintLow.rgb, env.tintHigh.rgb, smoothstep(0.12, 0.72, y));
  v = agxOut(v);
  let grain = hash12(at.xy + fract(env.clock.x) * 311.0) - 0.5;
  v += grain * env.grade.z * (0.35 + 0.65 * (1.0 - y));
  // Half a step of noise hides banding in the sky.
  v += (hash12(at.yx + 91.0) - 0.5) / 255.0;
  return vec4f(sat3(v), 1.0);
}
`;

const LEVELS = 6;
export class Lens implements Pass {
  /** The first and the last step, alone and with the living things laid over. */
  private down0!: GPURenderPipeline;
  private down0Life!: GPURenderPipeline;
  private finishLife!: GPURenderPipeline;
  private down!: GPURenderPipeline;
  private up!: GPURenderPipeline;
  private finish!: GPURenderPipeline;
  private lBlur!: GPUBindGroupLayout;
  private lFinish!: GPUBindGroupLayout;
  /** Stands in for the living things when there are none. */
  private none: GPUTexture;
  private levels: GPUTexture[] = [];
  private first = new Map<GPUTexture, GPUBindGroup>();
  private last = new Map<GPUTexture, GPUBindGroup>();
  private chain: GPUBindGroup[] = [];
  private linear: GPUSampler;
  /** What the groups above were made with. */
  private life: GPUTexture | null = null;
  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, private format: GPUTextureFormat) {
    this.linear = gpu.device.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.none = texture(gpu, "no life", 1, 1, "rgba16float", RENDERED);
  }
  async prepare(gpu: Gpu) {
    const F = GPUShaderStage.FRAGMENT;
    this.lBlur = layout(gpu, { 0: "tex", 1: "sampler", 2: "tex" }, F, "glow");
    this.lFinish = layout(gpu, { 0: "uniform", 1: "uniform", 2: "tex", 3: "tex", 4: "sampler", 5: "tex", 6: "depth" }, F, "finish");
    const add: GPUBlendState = { color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "zero", dstFactor: "one" } };
    const f: GPUTextureFormat = gpu.has.rg11 ? "rg11b10ufloat" : "rgba16float";
    const on = (code: string, name: string) => code.replace(`${name}: bool = false`, `${name}: bool = true`);
    // Where memory is short the ones for living things do both: laid over with nothing they draw the same.
    const alone = <T,>(build: () => Promise<T>) => (gpu.thrift ? null : build());
    const [down0, finish] = [alone(() => fullscreen(gpu, on(DOWN, "FIRST"), [this.lBlur], [f], "glow first")), alone(() => fullscreen(gpu, FINISH, [this.lFinish], [this.format], "finish"))];
    [this.down, this.up, this.down0Life, this.finishLife] = await Promise.all([
      fullscreen(gpu, DOWN, [this.lBlur], [f], "glow down"),
      fullscreen(gpu, UP, [this.lBlur], [{ format: f, blend: add }], "glow up"),
      fullscreen(gpu, on(on(DOWN, "FIRST"), "LIFE"), [this.lBlur], [f], "glow first with life"),
      fullscreen(gpu, on(FINISH, "LIFE"), [this.lFinish], [this.format], "finish with life"),
    ]);
    this.down0 = (await down0) ?? this.down0Life;
    this.finish = (await finish) ?? this.finishLife;
  }
  resize(gpu: Gpu, t: Targets) {
    for (const l of this.levels) l.destroy();
    const f: GPUTextureFormat = gpu.has.rg11 ? "rg11b10ufloat" : "rgba16float";
    this.levels = Array.from({ length: LEVELS }, (_, i) => texture(gpu, `glow ${i}`, t.outWidth >> (i + 1), t.outHeight >> (i + 1), f, RENDERED));
    this.chain = this.levels.map((l) => bind(gpu, this.lBlur, { 0: l, 1: this.linear, 2: this.none }));
    this.first.clear();
    this.last.clear();
  }
  /** Draws `scene` (linear light) into `out` (the canvas), with `life` (passes/life.ts) over it if there is any. */
  finishInto(ctx: FrameContext, scene: GPUTexture, out: GPUTextureView, life: GPUTexture | null = null) {
    const { enc, timers } = ctx;
    if (life !== this.life) {
      this.first.clear();
      this.last.clear();
      this.life = life;
    }
    const over = life ?? this.none;
    let f = this.first.get(scene);
    if (!f) this.first.set(scene, (f = bind(this.gpu, this.lBlur, { 0: scene, 1: this.linear, 2: over })));
    const run = (pipe: GPURenderPipeline, group: GPUBindGroup, into: GPUTextureView, load: GPULoadOp, name?: string) => {
      const p = enc.beginRenderPass({ colorAttachments: [{ view: into, loadOp: load, storeOp: "store" }], timestampWrites: name ? timers.pass(name) : undefined });
      p.setPipeline(pipe);
      p.setBindGroup(0, group);
      p.draw(3);
      p.end();
    };
    run(life ? this.down0Life : this.down0, f, this.levels[0].createView(), "clear", "glow");
    for (let i = 1; i < LEVELS; i++) run(this.down, this.chain[i - 1], this.levels[i].createView(), "clear");
    for (let i = LEVELS - 1; i > 0; i--) run(this.up, this.chain[i], this.levels[i - 1].createView(), "load");
    let l = this.last.get(scene);
    if (!l) {
      l = bind(this.gpu, this.lFinish, { 0: { buffer: this.views, size: viewBlock().size }, 1: this.env, 2: scene, 3: this.levels[0], 4: this.linear, 5: over, 6: ctx.targets.depth });
      this.last.set(scene, l);
    }
    run(life ? this.finishLife : this.finish, l, out, "clear", "finish");
  }
  encode() {}
  dispose() {
    for (const l of this.levels) l.destroy();
    this.none.destroy();
  }
}
