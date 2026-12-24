/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import type { Vec3 } from "../gpu/math";
import { bind, inTurn, layout, RENDERED, seldom, shader, texture, type Seldom } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { FX, type FxEntry, type Qi } from "../scene/fx";
import { fxKick } from "../scene/kicks";
import type { Hands } from "../wgsl/touch";
import { DOME, FALL, FLAME, FX_CODES, FX_FLOATS, FX_JOB_FLOATS, FX_OVER, MAX_FX, PUFF } from "../wgsl/fx";
import { GRIT, QI, QI_STRIDE, RIBBONS } from "../wgsl/qi";
import { MOVERS } from "../scene/movers";
import type { FrameContext, Pass, Targets } from "./frame";

const LIT: GPUTextureFormat = "rgba16float";
const LIVELY: GPUTextureFormat = "r8unorm";

/** How the wind leans on smoke, metres of push for a column of full height (moment.wind.z is around 0.6). */
const RESTING_WIND = 0.6;

export interface FxBox {
  mid: Vec3;
  half: Vec3;
}

/** The box an entry stays inside, whatever the wind does (the shader marches through nothing else). */
export function fxBox(e: FxEntry): FxBox {
  const [x, y, z] = e.at;
  if (e.kind === "fall") {
    const g = e.grain ?? 1;
    const pad = e.width * 0.5 + 0.035 * (e.at[1] - e.foot[1]) + 4 * g;
    const lo = e.at.map((v, i) => Math.min(v, e.foot[i]) - (i === 1 ? 0.5 : pad)) as Vec3;
    const hi = e.at.map((v, i) => Math.max(v, e.foot[i]) + (i === 1 ? (e.bed ? 2.3 : 0.6) : pad)) as Vec3;
    return { mid: lo.map((v, i) => (v + hi[i]) / 2) as Vec3, half: lo.map((v, i) => (hi[i] - v) / 2) as Vec3 };
  }
  if (e.kind === "flame") {
    const [w, h] = e.size;
    return { mid: [x, y + h * 0.57, z], half: [w * 0.95, h * 0.69, w * 0.95] };
  }
  if (e.kind === "column") {
    const reach = e.size[1] * 1.7 + (e.lean ?? 0) * 1.35;
    return { mid: [x, y + e.size[2] / 2, z], half: [reach, e.size[2] / 2, reach] };
  }
  if (e.kind === "blast") return { mid: [x, y + e.size[1] * 0.5, z], half: [e.size[0] * 1.12, e.size[1] * 0.62, e.size[2] * 1.12] };
  if (e.kind === "qi") return { mid: [x, (e.size[1] + e.size[2]) / 2, z], half: [e.size[0], (e.size[2] - e.size[1]) / 2, e.size[0]] };
  if (e.kind === "dome") return { mid: [x, y + e.size[0] / 2, z], half: [e.size[0] * 1.01, e.size[0] * 0.51, e.size[0] * 1.01] };
  return { mid: [x, y, z], half: [...e.size] as Vec3 };
}

/** One entry as the card reads it (Thing in wgsl/fx.ts). */
export function fxRow(e: FxEntry, i: number): number[] {
  const { mid, half } = fxBox(e);
  const seed = (i * 0.61803) % 1;
  const row = [...mid, FX_CODES[e.kind], ...half, seed, ...e.at, 0];
  if (e.kind === "fall") {
    const drop = e.at[1] - e.foot[1];
    const [ox, oz] = [e.foot[0] - e.at[0], e.foot[2] - e.at[2]];
    const out = Math.hypot(ox, oz) || 1;
    const top = 22 * Math.sqrt(Math.max(1, e.grain ?? 1));
    // How fast it has to leave the lip to land on the foot.
    const time = (top / 9.81) * Math.acosh(Math.exp(Math.min(30, (9.81 * drop) / (top * top))));
    row.push(e.width, drop, (e.bed ? out + 0.8 : out) / time, top, ox / out, oz / out, e.veil ?? 0, e.grain ?? 1, e.dense ?? 1, ...(e.bed ?? [0, 0]), e.free ? 1 : 0);
  } else if (e.kind === "flame") row.push(...e.size, e.heat ?? 1, 0);
  else if (e.kind === "column") row.push(...e.size, e.speed, e.dense, e.grain, e.lean ?? 0, 0, ...e.tint, 0, ...(e.glow?.color ?? [0, 0, 0]), e.glow?.reach ?? 1);
  else if (e.kind === "blast" || e.kind === "bank") row.push(...e.size, e.speed, e.dense, e.grain, 0, 0, ...e.tint, 0);
  else if (e.kind === "bow") row.push(...e.size, 0, e.dense, 1, 0, 0);
  else if (e.kind === "qi") {
    // The floor. Then for books: how far their mover swings (radians), its period and phase, and the two places.
    const swing = e.books && MOVERS.find((m) => m.name === e.books!.mover)?.moves.find((v) => v.kind === "swing");
    const turn = (p: Vec3) => [(p[0] * Math.PI) / 180, p[1], p[2]];
    row.push(e.size[1], swing ? 1 : 0, swing ? (swing.angle * Math.PI) / 180 : 0, swing?.period ?? 1);
    if (e.books) row.push(swing?.phase ?? 0, ...turn(e.books.from), 0, ...turn(e.books.to));
  }
  else row.push(...e.size, 0);
  while (row.length < FX_FLOATS) row.push(0);
  return row;
}

/** How much of an entry is there at a path position: 0 outside its frames, 1 well inside them. */
export function fxFade(e: FxEntry, at: number): number {
  const over = e.fade ?? 12;
  const t = Math.min(1, Math.max(0, Math.min(at - e.frames[0], e.frames[1] - at) / over));
  return t * t * (3 - 2 * t);
}

export interface FxLook {
  /** Path position (camera frame), and the clock everything moves by. */
  at: number;
  seconds: number;
  /** The forge's qi wheel's own clock (stage.ts). */
  wheel?: number;
  /** Planes of the view, pointing inwards. */
  planes: number[][];
  eye: Vec3;
  /** How many steps a ray takes, 1 on High. */
  steps: number;
  /** Only these kinds, for the lab. */
  only?: FxEntry["kind"][];
  /** What the visitor has just touched, if anything. */
  hands?: Hands | null;
}

type Pipe = "fall" | "flame" | "dome" | "puff" | "bow" | "qi" | "grit";

/** Smoke, spray and the rainbow: drawn at half size and laid over the scene. */
const isSoft = (e: FxEntry) => e.kind === "column" || e.kind === "blast" || e.kind === "bank" || e.kind === "bow";
/** The pipelines that draw it. */
const pipesOf = (e: FxEntry): (Pipe | "over")[] => (e.kind === "qi" ? ["qi", "grit"] : isSoft(e) ? [e.kind === "bow" ? "bow" : "puff", "over"] : [e.kind as Pipe]);

/**
 * Falling water, fire, smoke, steam, spray, the dome and the rainbow. Laid over the lit picture before the smoothing over
 * time, so that whatever stands in front of them has smooth edges and wet ground mirrors them. A second small picture
 * says how fast each place changes, and there the smoothing keeps less of the past. Everything moves by the clock in the
 * shader; a frame without any of them costs nothing.
 */
export class Fx implements Pass {
  /** Set by the stage before the first frame. */
  shadow!: GPUTexture;
  reach!: GPUTexture;
  sky!: GPUTexture;
  mist!: GPUTexture;
  noise!: GPUTexture;
  lamps!: GPUBuffer;
  /** How fast the picture changes at each place (read by passes/temporal.ts). */
  lively!: GPUTexture;
  /** Drawn in the last frame, for the lab. */
  readonly drawn: FxEntry[] = [];
  look: FxLook = { at: 0, seconds: 0, planes: [], eye: [0, 0, 0], steps: 1 };

  private things: GPUBuffer;
  private job: GPUBuffer;
  private jobSoft: GPUBuffer;
  private data = new Float32Array(FX_JOB_FLOATS);
  private boxes: FxBox[];
  private pipes!: Record<Pipe | "over", Seldom<GPURenderPipeline>>;
  private l!: GPUBindGroupLayout;
  private lSoft!: GPUBindGroupLayout;
  private group?: GPUBindGroup;
  private groupSoft?: GPUBindGroup;
  private gOver?: GPUBindGroup;
  private soft: GPUTexture[] = [];
  private targets?: Targets;
  /** The small picture still holds what was drawn into it. */
  private marked = true;
  private failed = false;
  private last = -1;
  private linear: GPUSampler;
  private wrap: GPUSampler;
  private compare: GPUSampler;

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, private table: readonly FxEntry[] = FX) {
    const { device } = gpu;
    if (table.length > MAX_FX) throw new Error(`${table.length} effects, room for ${MAX_FX}`);
    this.boxes = table.map(fxBox);
    this.things = device.createBuffer({ label: "effects", size: Math.max(1, table.length) * FX_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    gpu.queue.writeBuffer(this.things, 0, new Float32Array(table.flatMap(fxRow)));
    const uniform = (label: string) => device.createBuffer({ label, size: this.data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.job = uniform("effects job");
    this.jobSoft = uniform("effects job, half size");
    this.linear = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.wrap = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" });
    this.compare = device.createSampler({ compare: "greater-equal", magFilter: "linear", minFilter: "linear" });
  }

  /** A shader that fails costs the visitor the effects, not the flight. */
  async prepare(gpu: Gpu) {
    try {
      await this.build(gpu);
    } catch (e) {
      this.failed = true;
      console.error(e);
    }
  }

  private async build(gpu: Gpu) {
    const V = GPUShaderStage.VERTEX;
    const F = GPUShaderStage.FRAGMENT;
    this.l = layout(gpu, { 0: "uniform", 1: "uniform", 2: "depth", 3: "depth-array", 4: "compare", 5: "tex", 6: "tex", 7: "sampler", 8: "uniform", 9: "read", 10: "tex-3d", 11: "sampler", 12: "read", 13: "tex-3d" }, V | F, "effects");
    this.lSoft = layout(gpu, { 0: "tex", 1: "tex" }, F, "effects, half size");
    const over: GPUBlendComponent = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
    const most: GPUBlendComponent = { srcFactor: "one", dstFactor: "one", operation: "max" };
    const onScene: GPUColorTargetState[] = [
      { format: LIT, blend: { color: over, alpha: { srcFactor: "zero", dstFactor: "one" } } },
      { format: LIVELY, blend: { color: most, alpha: most } },
    ];
    const half: GPUColorTargetState[] = [0, 1].map(() => ({ format: LIT, blend: { color: over, alpha: over } }));
    const at = gpu.device.createPipelineLayout({ bindGroupLayouts: [this.l] });
    const make = (name: Pipe, code: string, targets: GPUColorTargetState[], [vs, fs] = ["box", name as string]) =>
      seldom(gpu, () =>
        inTurn(gpu, () => {
          const program = shader(gpu, code, name, [vs, fs]);
          return gpu.device.createRenderPipelineAsync({
            label: `effects ${name}`,
            layout: at,
            vertex: { module: program, entryPoint: vs },
            fragment: { module: program, entryPoint: fs, targets },
            // A box shows its far sides. A ribbon is a list of loose triangles, seen from both sides.
            primitive: { topology: name === "qi" ? "triangle-list" : "triangle-strip", cullMode: vs === "box" ? "front" : "none" },
          });
        }),
      );
    const last = seldom(gpu, () =>
      inTurn(gpu, () => {
        const program = shader(gpu, FX_OVER, "effects over");
        return gpu.device.createRenderPipelineAsync({
          label: "effects over",
          layout: gpu.device.createPipelineLayout({ bindGroupLayouts: [this.l, this.lSoft] }),
          vertex: { module: program, entryPoint: "screen" },
          fragment: { module: program, entryPoint: "over", targets: onScene },
          primitive: { topology: "triangle-list" },
        });
      }),
    );
    this.pipes = {
      fall: make("fall", FALL, onScene),
      flame: make("flame", FLAME, onScene),
      dome: make("dome", DOME, onScene),
      puff: make("puff", PUFF, half),
      bow: make("bow", PUFF, half),
      qi: make("qi", QI, onScene, ["silk", "thread"]),
      grit: make("grit", QI, onScene, ["grit", "grain"]),
      over: last,
    };
    await Promise.all(Object.values(this.pipes).map((p) => p.ready));
  }

  resize(gpu: Gpu, t: Targets) {
    this.lively?.destroy();
    for (const s of this.soft) s.destroy();
    this.soft = [];
    this.targets = t;
    this.group = this.gOver = undefined;
    this.lively = texture(gpu, "how fast it changes", t.width, t.height, LIVELY, RENDERED);
    this.marked = true;
  }

  private bindAll(t: Targets) {
    const items = (job: GPUBuffer) => ({
      0: { buffer: this.views, size: viewBlock().size },
      1: this.env,
      2: t.depth,
      3: this.shadow.createView({ dimension: "2d-array" }),
      4: this.compare,
      5: this.reach,
      6: this.sky,
      7: this.linear,
      8: job,
      9: this.things,
      10: this.noise,
      11: this.wrap,
      12: this.lamps,
      13: this.mist,
    });
    this.group = bind(this.gpu, this.l, items(this.job));
    this.groupSoft = bind(this.gpu, this.l, items(this.jobSoft));
  }

  encode(ctx: FrameContext) {
    const { enc, timers, targets: t, moment } = ctx;
    const { at, seconds, planes, eye, steps, only, hands } = this.look;
    this.drawn.length = 0;
    // The smoothing forgets by time, not by frames, and with the clock at rest (reduced motion) it forgets nothing.
    const passed = this.last < 0 ? 1 : Math.min(1.6, Math.max(0, seconds - this.last) * 60);
    this.last = seconds;
    const live = this.data;
    const seen: { i: number; e: FxEntry; far: number }[] = [];
    this.table.forEach((e, i) => {
      const fade = !this.failed && (!only || only.includes(e.kind)) ? fxFade(e, at) : 0;
      live[12 + i * 4] = fade;
      if (fade <= 0) return;
      // Asked for before it comes into view: where memory is short it is built only now.
      for (const name of pipesOf(e)) this.pipes[name].get();
      // How far a stoked fire has flared up, or how a thread of books has flown.
      live.set(hands ? fxKick(e, hands) : [0, 0, 0], 13 + i * 4);
      const { mid, half } = this.boxes[i];
      // The box against each plane by its corner furthest inside.
      if (!planes.every((p) => p[0] * mid[0] + p[1] * mid[1] + p[2] * mid[2] + p[3] > -(Math.abs(p[0]) * half[0] + Math.abs(p[1]) * half[1] + Math.abs(p[2]) * half[2]))) return;
      seen.push({ i, e, far: Math.hypot(e.at[0] - eye[0], mid[1] - eye[1], e.at[2] - eye[2]) });
    });
    if (!seen.length) {
      if (this.marked) this.clear(enc);
      return;
    }
    if (!this.group) this.bindAll(t);
    seen.sort((a, b) => b.far - a.far);
    this.drawn.push(...seen.map((s) => s.e));
    const [wx, wz, strength] = moment.wind;
    const wl = Math.hypot(wx, wz) || 1;
    live.set([wx / wl, wz / wl, strength / RESTING_WIND, seconds, 1, moment.lamps, steps, passed, this.look.wheel ?? seconds]);
    this.gpu.queue.writeBuffer(this.job, 0, live, 0, 12 + this.table.length * 4);
    const soft = seen.filter((s) => isSoft(s.e));
    const crisp = seen.filter((s) => !isSoft(s.e) && s.e.kind !== "qi");
    const qi = seen.filter((s) => s.e.kind === "qi");
    // It winds round a fire and its smoke: what is behind them is drawn before them, what is in front after them.
    const wind = (p: GPURenderPassEncoder, front: boolean) => {
      for (const s of qi) {
        const { books } = s.e as Qi;
        if (books && !front) continue;
        const silk = this.pipes.qi.get();
        const grit = this.pipes.grit.get();
        if (!silk || !grit) continue;
        p.setPipeline(silk);
        for (const r of books ? [RIBBONS.page] : [RIBBONS.stream, RIBBONS.wake, RIBBONS.rise]) p.draw(r.along * r.across * (steps < 1 ? 3 : 6), r.count, 0, (2 * s.i + (front ? 1 : 0)) * QI_STRIDE + r.first);
        if (books) continue;
        p.setPipeline(grit);
        p.draw(4, Math.round(GRIT * (steps < 1 ? 0.5 : 1)), 0, (2 * s.i + (front ? 1 : 0)) * 4096);
      }
    };
    const draw = (p: GPURenderPassEncoder, list: typeof seen, pipe: (e: FxEntry) => Pipe) => {
      let last: Pipe | null = null;
      for (const s of list) {
        const want = pipe(s.e);
        const built = this.pipes[want].get();
        if (!built) continue;
        if (want !== last) p.setPipeline(built);
        last = want;
        p.draw(14, 1, 0, s.i);
      }
    };
    if (soft.length) {
      live[4] = 2;
      this.gpu.queue.writeBuffer(this.jobSoft, 0, live, 0, 12 + this.table.length * 4);
      if (!this.soft.length) this.soft = ["effects, half size", "where they are"].map((label) => texture(this.gpu, label, Math.ceil(t.width / 2), Math.ceil(t.height / 2), LIT, RENDERED));
      if (!this.gOver) this.gOver = bind(this.gpu, this.lSoft, { 0: this.soft[0], 1: this.soft[1] });
      const p = enc.beginRenderPass({
        label: "smoke and spray",
        colorAttachments: this.soft.map((x) => ({ view: x.createView(), loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" })),
        timestampWrites: timers.pass("smoke and spray"),
      });
      p.setBindGroup(0, this.groupSoft!);
      draw(p, soft, (e) => (e.kind === "bow" ? "bow" : "puff"));
      p.end();
    }
    const p = enc.beginRenderPass({
      label: "water and fire",
      colorAttachments: [
        { view: t.hdr.createView(), loadOp: "load", storeOp: "store" },
        { view: this.lively.createView(), loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" },
      ],
      timestampWrites: timers.pass("water and fire"),
    });
    p.setBindGroup(0, this.group!);
    wind(p, false);
    draw(p, crisp, (e) => e.kind as Pipe);
    const over = soft.length ? this.pipes.over.get() : undefined;
    if (over) {
      p.setPipeline(over);
      p.setBindGroup(1, this.gOver!);
      p.draw(3);
    }
    wind(p, true);
    p.end();
    this.marked = true;
  }

  private clear(enc: GPUCommandEncoder) {
    enc.beginRenderPass({ label: "nothing changes", colorAttachments: [{ view: this.lively.createView(), loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" }] }).end();
    this.marked = false;
  }

  dispose() {
    this.lively?.destroy();
    for (const s of this.soft) s.destroy();
    for (const b of [this.things, this.job, this.jobSoft]) b.destroy();
  }
}
