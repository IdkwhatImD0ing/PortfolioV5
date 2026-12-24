/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, fullscreen, layout, RENDERED, texture } from "../gpu/make";
import type { Vec3 } from "../gpu/math";
import { viewBlock } from "../geo/layout";
import { WHEEL_NEAR, WINGS } from "../scene/movers";
import { LIVELY_ANSWERS } from "../wgsl/answers";
import { STAR_TURN, starAngle } from "../wgsl/air/atmosphere";
import { FULLSCREEN, SCREEN_HEAD } from "../wgsl/light";
import type { FrameContext, Pass, Targets } from "./frame";

/**
 * Smooth edges and calm noise by adding up many slightly shifted frames, and builds the full-size picture
 * from a smaller one when the card needs the help.
 */
const RESOLVE = /* wgsl */ `
${SCREEN_HEAD}
${FULLSCREEN}
@group(0) @binding(2) var tNow: texture_2d<f32>;
@group(0) @binding(3) var tDepth: texture_depth_2d;
@group(0) @binding(4) var tLast: texture_2d<f32>;
@group(0) @binding(5) var sLinear: sampler;
struct Job {
  /** width and height of the finished picture; history is usable; last frame's depth is usable (-1: believe nothing, for comparison in the lab) */
  out: vec4f,
  /** towards the moon a frame ago; how far the stars have turned since */
  moon: vec4f,
  /** towards the sun a frame ago */
  sun: vec4f,
}
@group(0) @binding(6) var<uniform> job: Job;
@group(0) @binding(7) var tNormal: texture_2d<f32>;
@group(0) @binding(8) var tExtra: texture_2d<f32>;
@group(0) @binding(9) var tBefore: texture_depth_2d;
@group(0) @binding(10) var tLively: texture_2d<f32>; // 0 still, 1 new every frame: falling water, fire, smoke (passes/fx.ts)
${LIVELY_ANSWERS}
${STAR_TURN}
/** A disc of the sky goes as one piece, its top staying up. */
fn carried(d: vec3f, now: vec3f, was: vec3f) -> vec3f {
  let up = vec3f(0.0, 1.0, 0.0);
  let a = normalize(cross(up, now)); let b = normalize(cross(up, was));
  return was * dot(d, now) + b * dot(d, a) + cross(was, b) * dot(d, cross(now, a));
}
/** Where on the sky the thing seen this way stood a frame ago: sun and moon go their own ways, by night the rest goes with the stars. */
fn skyBefore(d: vec3f) -> vec3f {
  if (dot(d, env.moon.xyz) > cos(env.moon.w * 1.08)) { return carried(d, env.moon.xyz, job.moon.xyz); }
  if (dot(d, env.day.xyz) > 0.9995) { return carried(d, env.day.xyz, job.sun.xyz); }
  if (env.day.y < -0.075) { return starTurn(d, job.moon.w); }
  return d;
}
fn squash(c: vec3f) -> vec3f { return c / (1.0 + luma(c)); }
fn unsquash(c: vec3f) -> vec3f { return c / max(1.0 - luma(c), 1e-3); }
fn ycc(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn rgb(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
/** A sharp read of the history: Catmull-Rom in five taps. */
fn sharp(uv: vec2f) -> vec4f {
  let size = job.out.xy;
  let p = uv * size; let c = floor(p - 0.5) + 0.5; let f = p - c;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let p12 = (c + w2 / w12) / size; let p0 = (c - 1.0) / size; let p3 = (c + 2.0) / size;
  var s = vec4f(0.0); var w = 0.0;
  let a = w12.x * w0.y; s += textureSampleLevel(tLast, sLinear, vec2f(p12.x, p0.y), 0.0) * a; w += a;
  let b = w0.x * w12.y; s += textureSampleLevel(tLast, sLinear, vec2f(p0.x, p12.y), 0.0) * b; w += b;
  let d = w12.x * w12.y; s += textureSampleLevel(tLast, sLinear, p12, 0.0) * d; w += d;
  let e = w3.x * w12.y; s += textureSampleLevel(tLast, sLinear, vec2f(p3.x, p12.y), 0.0) * e; w += e;
  let g = w12.x * w3.y; s += textureSampleLevel(tLast, sLinear, vec2f(p12.x, p3.y), 0.0) * g; w += g;
  return max(s / w, vec4f(0.0));
}
/**
 * Does something solid move by itself close by (a flag before a wall)? Its depth does not always tell: a ribbon on a post
 * lies a hand's breadth before it.
 */
fn stirred(uv: vec2f) -> f32 {
  let top = vec2i(view.size.xy) - 1; let c = vec2i(uv * view.size.xy);
  var most = 0.0;
  for (var i = 0u; i < 14u; i++) {
    let q = clamp(c + vec2i(round(vogel(i, 14u, 0.0) * view.size.y * 0.012)), vec2i(0), top);
    let k = textureLoad(tNormal, q, 0);
    if (k.w > 0.9) { most = max(most, sat(length(movedOf(k, textureLoad(tExtra, q, 0)) * view.size.xy) * 1.5 - 0.4)); }
  }
  return most;
}
/**
 * How sure it is that a surface at this depth (near / distance) was in sight at this place a frame ago. At rest one match
 * around it will do: thin things come and go between the samples. In flight all have to match, or what stood in front
 * leaves a trail.
 */
fn known(uv: vec2f, want: f32, flying: f32) -> f32 {
  let size = vec2i(textureDimensions(tBefore)); let c = vec2i(uv * vec2f(size));
  var lo = 1e9; var hi = 0.0; var same = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let d = textureLoad(tBefore, clamp(c + vec2i(x, y), vec2i(0), size - 1), 0);
    lo = min(lo, d); hi = max(hi, d); same += f32(abs(d - want) <= 0.06 * max(d, want) + 1e-6);
  } }
  let share = same / 9.0;
  return f32(want >= lo * 0.94 - 1e-6 && want <= hi * 1.06 + 1e-6) * mix(1.0, smoothstep(0.72, 1.0, share), flying);
}
/** Frames of the path at which birds built as movers are in sight. */
const WINGS = vec2f(${WINGS.map((v) => v.toFixed(1)).join(", ")}); const WHEEL_NEAR = vec2f(${WHEEL_NEAR.map((v) => v.toFixed(1)).join(", ")});
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / job.out.xy;
  let ip = uv * view.size.xy;
  let shift = view.jitter.xy * vec2f(0.5, -0.5) * view.size.xy;
  let mid = vec2i(floor(ip + shift));
  let top = vec2i(view.size.xy) - 1;
  var sum = vec3f(0.0); var weight = 0.0; var peak = 0.0;
  var m1 = vec3f(0.0); var m2 = vec3f(0.0); var lo = vec3f(1e9); var hi = vec3f(-1e9);
  var near = 0.0; var nearAt = mid;
  let ratio = job.out.x / view.size.x;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(mid + vec2i(x, y), vec2i(0), top);
    let c = ycc(squash(max(textureLoad(tNow, q, 0).rgb, vec3f(0.0))));
    let d = (vec2f(q) + 0.5 - shift - ip) * ratio;
    let w = exp(-dot(d, d) * 1.9);
    sum += c * w; weight += w; peak = max(peak, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    let dz = textureLoad(tDepth, q, 0);
    if (dz > near) { near = dz; nearAt = q; }
  } }
  var now = sum / max(weight, 1e-4);
  let w = worldAt(vec2f(nearAt) + 0.5, near);
  var old = view.prevViewProj * vec4f(w, 1.0);
  var cur = view.stillViewProj * vec4f(w, 1.0);
  if (near <= 0.0) {
    let ray = rayAt(vec2f(nearAt) + 0.5);
    old = view.prevViewProj * vec4f(view.eye.xyz + skyBefore(ray) * 60000.0, 1.0);
    cur = view.stillViewProj * vec4f(view.eye.xyz + ray * 60000.0, 1.0);
  }
  let g = textureLoad(tNormal, nearAt, 0); let e = textureLoad(tExtra, nearAt, 0);
  // Where was it a frame ago? The camera's part follows from the depth; what the wind did is written beside it.
  let drift = (old.xy / old.w - cur.xy / cur.w) * vec2f(0.5, -0.5) - movedOf(g, e);
  let back = uv + drift;
  if (job.out.z < 0.5 || any(back <= vec2f(0.0)) || any(back >= vec2f(1.0))) { return vec4f(unsquash(rgb(now)), 1.0 / 40.0); }
  let h = sharp(back);
  let mean = m1 / 9.0; let dev = sqrt(max(m2 / 9.0 - mean * mean, vec3f(0.0)));
  let speed = length(drift * job.out.xy);
  // The camera's own flight: far cloud hardly moves on the screen while a railing in front of it does.
  let flying = sat(distance(view.eye.xyz, view.eyeBefore.xyz) * 100.0 - 0.1);
  let wide = mix(1.45, 0.95, sat(speed / 24.0));
  let bl = max(lo, mean - dev * wide); let bh = min(hi, mean + dev * wide);
  var past = ycc(squash(h.rgb));
  // The night sky is carried on by less than a pixel, picture after picture, and every sharp read digs a little deeper round a
  // star: a dark rim. So there the past is never darker than what lies about it now.
  if (near <= 0.0) { past.x = max(past.x, bl.x); }
  let clipped = clamp(past, bl, bh);
  // Holding the past to the colours of this one frame makes thin things tremble: a needle, a chain, a glint that this
  // frame's sample happened to miss would be thrown away with it. So where the same surface stood here a frame ago, the
  // past is believed as it is, all but completely at rest and less the faster the picture moves. What moves by itself
  // without saying so (water, glints on wet stone while the camera goes) is held tighter.
  // In flight a long memory blurs, so stone and wood get a short one. Needles are drawn by chance and need more frames.
  let sprig = g.w > 0.2 && g.w < 0.5;
  var trust = mix(0.95, select(0.5, 0.6, sprig), sat(speed / select(2.0, 4.0, sprig))) * mix(1.0, 0.4, sat(speed / 20.0 - 0.3));
  if (g.w < 0.2) { trust *= 1.0 - 0.7 * e.w * sat(speed * 1.5); }
  if (g.w > 0.5 && g.w < 0.8) { trust *= 0.75; }
  if (job.out.w < -0.5) { trust = 0.0; } else if (job.out.w < 0.5) { trust *= 0.8; } else { trust *= known(back, select(0.0, view.forward.w / max(old.w, 1e-3), near > 0.0), flying); }
  // A colour that is nowhere around here now, next to a flag that moves: the flag has gone by and left it. Believing it
  // would draw the flag's outline behind it in dots.
  if (trust * (1.0 - flying) > 0.0 && any(abs(past - clipped) > vec3f(0.004))) { trust *= 1.0 - stirred(uv) * (1.0 - flying); }
  // Beating wings before a wall: round them the last frame's depth says neither for sure what was there, and believing it let the
  // rock shine through the bird and drew its colours out behind it. So near them the past is held to this frame's colours.
  var wake = 0.0;
  if (env.clock.z >= WINGS.x && env.clock.z <= WINGS.y) {
    for (var i = 0u; i < 16u; i++) {
      let q = clamp(mid + vec2i(round(vogel(i, 16u, 0.0) * view.size.y * 0.0075)), vec2i(0), top);
      let k = textureLoad(tNormal, q, 0);
      if (k.w > 0.9) { wake = max(wake, sat(length(movedOf(k, textureLoad(tExtra, q, 0)) * view.size.xy) * 3.0 - 0.4)); }
    }
  }
  // The same for the relics that ride round the forge, in four looks of four pixels: they are slower and never far ahead.
  if (env.clock.z >= WHEEL_NEAR.x && env.clock.z <= WHEEL_NEAR.y) {
    let o = view.size.y * 0.0028 * view.size.zw;
    let k = max(max(textureGather(3, tNormal, sLinear, uv + o), textureGather(3, tNormal, sLinear, uv - o)),
                max(textureGather(3, tNormal, sLinear, uv + vec2f(o.x, -o.y)), textureGather(3, tNormal, sLinear, uv + vec2f(-o.x, o.y))));
    wake = max(wake, step(0.9, max(max(k.x, k.y), max(k.z, k.w))));
  }
  trust *= 1.0 - wake;
  // Water, fire and smoke over it: what is behind them says nothing about where they were.
  var lively = textureLoad(tLively, clamp(mid, vec2i(0), top), 0).r;
  if (near > 0.0 && env.touched.y > 0.0) { lively = max(lively, answeringAt(w)); }
  if (near > 0.0 && env.touched.x > 0.0) { lively = max(lively, strokedAt(w)); }
  // Nor do they where they were a frame ago and are no more: a thread of qi that drifts on would leave a veil behind it.
  var left = lively; let reach = i32(ceil(view.size.y / 480.0));
  for (var i = 0; i < 4; i++) { left = max(left, textureLoad(tLively, clamp(mid + vec2i(select(-reach, reach, (i & 1) == 1), select(-reach, reach, i > 1)), vec2i(0), top), 0).r); }
  trust *= 1.0 - sat(left * 12.0);
  // Over smooth cloud or sky there is no detail to keep, and a passing edge would leave its line behind.
  trust *= mix(1.0, smoothstep(0.015, 0.06, dev.x), flying);
  let used = mix(clipped, past, trust);
  let off = length(past - used) / max(length(dev) + 0.01, 1e-3);
  // Trust grows with the number of frames gathered and drops where the past did not match.
  var age = min(h.a * 40.0 + 1.0, mix(40.0, select(6.0, mix(14.0, 6.0, sat(speed / 20.0 - 0.3)), sprig), sat(speed * 0.5)));
  age = mix(age, min(age, 4.0), sat(off * 0.5));
  let blend = clamp(peak / age, max(mix(0.02, select(0.14, 0.06, sprig), sat(speed * 0.5)), max(lively, 0.12 * wake)), 1.0);
  let res = mix(used, now, blend);
  return vec4f(unsquash(rgb(res)), age / 40.0);
}
`;

export class Temporal implements Pass {
  private pipe!: GPURenderPipeline;
  private l!: GPUBindGroupLayout;
  private history: GPUTexture[] = [];
  private groups: GPUBindGroup[] = [];
  private turn = 0;
  private job: GPUBuffer;
  private fresh = true;
  /** Last frame's depth: tells a thing that was hidden until now from one that only flickered. */
  private before: GPUTexture | null = null;
  private beforeReady = false;
  /** Off in the lab: how it looks when the past is held to each single frame. */
  believe = true;
  /** Where things change by themselves, and how fast. Set by the stage before every resize. */
  lively!: GPUTexture;
  private linear: GPUSampler;
  private out: [number, number] = [1, 1];
  /** Where the lights of the sky stood in the last frame, and its second. */
  private sky: { moon: Vec3; sun: Vec3; seconds: number } | null = null;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer) {
    this.job = gpu.device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.linear = gpu.device.createSampler({ magFilter: "linear", minFilter: "linear" });
  }
  async prepare(gpu: Gpu) {
    this.l = layout(gpu, { 0: "uniform", 1: "uniform", 2: "tex", 3: "depth", 4: "tex", 5: "sampler", 6: "uniform", 7: "tex", 8: "tex", 9: "depth", 10: "tex" }, GPUShaderStage.FRAGMENT, "temporal");
    this.pipe = await fullscreen(gpu, RESOLVE, [this.l], ["rgba16float"], "temporal");
  }
  resize(gpu: Gpu, t: Targets) {
    // A new drawing size under the same picture: what has been gathered stays good.
    if (this.history.length === 0 || this.out[0] !== t.outWidth || this.out[1] !== t.outHeight) {
      for (const h of this.history) h.destroy();
      this.out = [t.outWidth, t.outHeight];
      this.history = [0, 1].map((i) => texture(gpu, `history ${i}`, t.outWidth, t.outHeight, "rgba16float", RENDERED));
      this.fresh = true;
    }
    this.before?.destroy();
    const before = (this.before = texture(gpu, "depth before", t.width, t.height, t.depth.format, GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING));
    this.beforeReady = false;
    this.groups = [0, 1].map((i) =>
      bind(gpu, this.l, {
        0: { buffer: this.views, size: viewBlock().size },
        1: this.env,
        2: t.hdr,
        3: t.depth,
        4: this.history[1 - i],
        5: this.linear,
        6: this.job,
        7: t.normal,
        8: t.extra,
        9: before,
        10: this.lively,
      }),
    );
  }
  /** What the last frame ended up as (before this frame's `encode`). */
  last = () => this.history[1 - this.turn];
  /** What this frame ended up as (after `encode`). */
  result!: GPUTexture;

  encode(ctx: FrameContext) {
    const now = { moon: ctx.moment.moonDir, sun: ctx.moment.dayDir, seconds: ctx.seconds };
    const was = this.sky ?? now;
    this.sky = now;
    const turned = starAngle(now.seconds) - starAngle(was.seconds);
    this.gpu.queue.writeBuffer(this.job, 0, new Float32Array([
      ...this.out, this.fresh || ctx.jump ? 0 : 1, !this.believe ? -1 : this.beforeReady ? 1 : 0,
      ...was.moon, turned,
      ...was.sun, 0,
    ]));
    this.fresh = false;
    const p = ctx.enc.beginRenderPass({
      label: "temporal",
      colorAttachments: [{ view: this.history[this.turn].createView(), loadOp: "clear", storeOp: "store" }],
      timestampWrites: ctx.timers.pass("temporal"),
    });
    p.setPipeline(this.pipe);
    p.setBindGroup(0, this.groups[this.turn]);
    p.draw(3);
    p.end();
    const { depth, width, height } = ctx.targets;
    ctx.enc.copyTextureToTexture({ texture: depth }, { texture: this.before! }, [width, height]);
    this.beforeReady = true;
    this.result = this.history[this.turn];
    this.turn = 1 - this.turn;
  }
  dispose() {
    for (const h of this.history) h.destroy();
    this.before?.destroy();
    this.job.destroy();
  }
}
