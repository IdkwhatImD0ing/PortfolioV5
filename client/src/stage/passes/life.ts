/// <reference types="@webgpu/types" />
import type { Gpu } from "../gpu/device";
import { bind, inTurn, layout, RENDERED, seldom, shader, texture, type Seldom } from "../gpu/make";
import { viewBlock } from "../geo/layout";
import { LIFE, type LifeEntry } from "../scene/life";
import { flare } from "../scene/kicks";
import type { SentLanterns } from "../scene/sent";
import type { Hands, Tapped } from "../wgsl/touch";
import { GLOWS, JOB, LANTERNS, LIFE_JOB_FLOATS, petals, SMOKE, WINGS } from "../wgsl/life";
import { buildShapes, type Shapes } from "./life/shapes";
import type { Wakes } from "./life/wakes";
import { buildTables, fadeAt, shownAt, WIND_SPEED, type LifeTables, type Way } from "./life/tables";
import type { FrameContext, Pass, Targets } from "./frame";

const FORMAT: GPUTextureFormat = "rgba16float";
/** How long the shutter stays open, seconds: long enough to blur what is fast, short enough that a petal keeps its shape. */
const SHUTTER = 1 / 120;
/** Pictures added up for one thing: its smooth edges and its blur come from them. */
const SUBS = 12;

export interface LifeLook {
  /** Path position (camera frame). */
  at: number;
  /** The clock everything moves by. */
  seconds: number;
  /** Planes of the view, pointing inwards (gpu/math.ts). */
  planes: number[][];
  /** The tier's part of every count, 0 to 1. */
  share: number;
  /** Reduced motion: only what lies still, and a few motes. */
  calm: boolean;
  /** Only these kinds, for the lab. */
  only?: LifeEntry["kind"][];
  /** What the pointer has lately done, and the last click on water (x, z, second, how hard). */
  wakes?: Wakes;
  click?: readonly [number, number, number, number];
  /** What the hand has just done, or null: nothing gives way then, and what only a tap sets free is not there. And the lanterns the visitor has sent up. */
  hands?: Hands | null;
  sent?: SentLanterns;
}

/** No taps, and the seconds since the last two of none. */
const NONE: readonly Tapped[] = [];
const NEVER: readonly number[] = [1e3, 1e3];

/**
 * Petals, leaves, birds, fireflies, dust, smoke, sky lanterns. Drawn at the full output size after the smoothing over time and laid over the
 * picture by the lens, so small fast things neither smear nor tremble. Everything moves in the vertex shader, by the
 * clock alone; per frame the processor only says how many of each entry show.
 */
export class Life implements Pass {
  /** Set by the stage before the first frame. */
  shadow!: GPUTexture;
  reach!: GPUTexture;
  sky!: GPUTexture;
  /** The pointer's breath on what floats (passes/breath.ts). */
  breath!: GPUTexture;
  /** The mist grid, added up from the lens outwards (passes/air.ts): the haze in front of far birds. */
  mist!: GPUTexture;
  lamps!: GPUBuffer;
  /** This frame's picture of them: light, and how much of what is behind they hide. Null when there is nothing to lay over. */
  result: GPUTexture | null = null;
  /** Drawn in the last frame, by kind, for the lab. */
  readonly drawn = new Map<LifeEntry["kind"], number>();

  private tables: LifeTables;
  private shapes: Shapes;
  private things: GPUBuffer;
  private sources: GPUBuffer;
  private points: GPUBuffer;
  private index: GPUBuffer;
  private job: GPUBuffer;
  private jobData = new Float32Array(LIFE_JOB_FLOATS);
  private pipes!: Record<Way | "petal, touched", Seldom<GPURenderPipeline>>;
  private l!: GPUBindGroupLayout;
  private group?: GPUBindGroup;
  private groupFor?: GPUTexture;
  private target?: GPUTexture;
  private linear: GPUSampler;
  private compare: GPUSampler;
  private last = -1;
  /** Metres the wind has blown so far, x and z. */
  private blown: [number, number] = [0, 0];

  constructor(private gpu: Gpu, private views: GPUBuffer, private env: GPUBuffer, table: readonly LifeEntry[] = LIFE) {
    const { device } = gpu;
    this.tables = buildTables(table);
    this.shapes = buildShapes();
    const upload = (label: string, data: ArrayBuffer | Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>, usage: number) => {
      const b = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
      gpu.queue.writeBuffer(b, 0, data);
      return b;
    };
    this.things = upload("life things", this.tables.things, GPUBufferUsage.STORAGE);
    this.sources = upload("life sources", this.tables.sources, GPUBufferUsage.STORAGE);
    this.points = upload("life shapes", this.shapes.points, GPUBufferUsage.STORAGE);
    this.index = upload("life corners", this.shapes.index, GPUBufferUsage.INDEX);
    this.job = device.createBuffer({ label: "life job", size: this.jobData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.linear = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.compare = device.createSampler({ compare: "greater-equal", magFilter: "linear", minFilter: "linear" });
  }

  async prepare(gpu: Gpu) {
    const V = GPUShaderStage.VERTEX;
    const F = GPUShaderStage.FRAGMENT;
    this.l = layout(
      gpu,
      { 0: "uniform", 1: "uniform", 2: "depth", 3: "depth-array", 4: "compare", 5: "tex", 6: "tex", 7: "sampler", 8: "uniform", 9: "read", 10: "read", 11: "read", 12: "read", 13: "tex-3d", 14: "tex" },
      V | F,
      "life",
    );
    const at = gpu.device.createPipelineLayout({ bindGroupLayouts: [this.l] });
    // Light and cover are added up: the pictures of one thing share its pixels, and two things rarely do.
    const add: GPUBlendComponent = { srcFactor: "one", dstFactor: "one" };
    const make = (label: string, code: string, vs: string, fs: string) =>
      seldom(gpu, () =>
        inTurn(gpu, () => {
          const program = shader(gpu, code, `life ${label}`);
          return gpu.device.createRenderPipelineAsync({
            label: `life ${label}`,
            layout: at,
            vertex: { module: program, entryPoint: vs },
            fragment: { module: program, entryPoint: fs, targets: [{ format: FORMAT, blend: { color: add, alpha: add } }] },
            primitive: { topology: "triangle-list", cullMode: "none" },
          });
        }),
      );
    this.pipes = {
      petal: make("petal", petals(false), "petal", "solid"),
      "petal, touched": make("petal, touched", petals(true), "petal", "solid"),
      wing: make("wing", WINGS, "wing", "solid"),
      glow: make("glow", GLOWS, "glow", "spot"),
      smoke: make("smoke", SMOKE, "smoke", "wisp"),
      lantern: make("lantern", LANTERNS, "lantern", "paper"),
    };
    await Promise.all(Object.values(this.pipes).map((p) => p.ready));
  }

  /** The picture is made when the first thing shows: a visit without any never pays for it. */
  resize() {}

  private fit(t: Targets) {
    if (this.target?.width !== t.outWidth || this.target.height !== t.outHeight) {
      this.target?.destroy();
      this.target = texture(this.gpu, "life", t.outWidth, t.outHeight, FORMAT, RENDERED);
    }
    if (this.groupFor !== t.depth) {
      this.groupFor = t.depth;
      this.group = bind(this.gpu, this.l, {
        0: { buffer: this.views, size: viewBlock().size },
        1: this.env,
        2: t.depth,
        3: this.shadow.createView({ dimension: "2d-array" }),
        4: this.compare,
        5: this.reach,
        6: this.sky,
        7: this.linear,
        8: this.job,
        9: this.things,
        10: this.sources,
        11: this.points,
        12: this.lamps,
        13: this.mist,
        14: this.breath,
      });
    }
  }

  /** What to draw next. Set before `encode`. */
  look: LifeLook = { at: 0, seconds: 0, planes: [], share: 1, calm: false };

  encode(ctx: FrameContext) {
    const { enc, timers, targets: t, moment } = ctx;
    const { at, seconds: now, planes, share, calm, only, hands: touch, sent } = this.look;
    const flying = calm ? 0 : (sent?.settle(now) ?? 0);
    this.result = null;
    this.drawn.clear();
    const live = this.jobData;
    const runs: { way: Way; shape: keyof Shapes["at"]; first: number; count: number; whole: boolean }[] = [];
    for (const g of this.tables.groups) {
      const slot = 12 + g.source * 4;
      const fade = fadeAt(g.entry, at);
      // What answers a tap: seconds since its last two, the even and the odd one (1e3: none), so that the second does not cut off the first.
      const { kind, on, tap } = g.entry;
      const asks = touch && (tap ?? on);
      const taps = asks ? touch.taps(asks) : NONE;
      const sinces = taps.length ? [0, 1].map((side) => Math.min(...taps.filter((t) => t.turn % 2 === side).map((t) => t.age), 1e3)) : NEVER;
      const shown = fade > 0 && (kind !== "sent" || flying) && (!only || only.includes(kind)) ? shownAt(g, at, share, calm, taps.length) : 0;
      const seen = shown > 0 && (!g.ball || planes.every((p) => p[0] * g.ball!.center[0] + p[1] * g.ball!.center[1] + p[2] * g.ball!.center[2] + p[3] > -g.ball!.radius));
      live[slot] = seen ? shown : 0;
      live[slot + 1] = kind === "smoke" || kind === "embers" ? fade * (1 + 2 * Math.min(1.2, flare(sinces[0] * 1.1) + flare(sinces[1] * 1.1))) : fade;
      live.set(sinces, slot + 2);
      if (!seen) continue;
      const count = Math.min(g.count, Math.ceil(shown));
      this.drawn.set(g.entry.kind, (this.drawn.get(g.entry.kind) ?? 0) + count);
      const before = runs[runs.length - 1];
      if (before?.whole && before.shape === g.shape && before.first + before.count === g.first) {
        before.count += count;
        before.whole = count === g.count;
      } else runs.push({ way: g.way, shape: g.shape, first: g.first, count, whole: count === g.count });
    }
    const [wx, wz, strength] = moment.wind;
    const wl = Math.hypot(wx, wz) || 1;
    const speed = strength * WIND_SPEED;
    const dt = this.last < 0 ? 0 : now - this.last;
    // Added up, not speed times the clock: then another wind at the next stop moves nothing by a jump.
    const step = this.last < 0 ? now : dt;
    this.blown = [this.blown[0] + (wx / wl) * speed * step, this.blown[1] + (wz / wl) * speed * step];
    this.last = now;
    if (!runs.length) return;
    this.fit(t);
    const still = calm || dt <= 0;
    live.set([t.outWidth, t.outHeight, SUBS, still ? 0 : SHUTTER, now, still ? 0 : Math.min(1, SHUTTER / dt), ...this.blown, wx / wl, wz / wl, speed, 0]);
    // The hands of the visitor: nothing of them with reduced motion.
    const hands = calm ? undefined : this.look.wakes?.forLife(now);
    live.set(calm ? [0, 0, 0, 0] : (this.look.click ?? [0, 0, 0, 0]), JOB.click);
    live.set([0, hands?.startleCount ?? 0, calm ? 0 : 1, 0], JOB.hands);
    if (hands) live.set(hands.startles, JOB.startles);
    if (flying) live.set(sent!.rows, JOB.sent);
    this.gpu.queue.writeBuffer(this.job, 0, live);
    const p = enc.beginRenderPass({
      label: "life",
      colorAttachments: [{ view: this.target!.createView(), loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" }],
      timestampWrites: timers.pass("life"),
    });
    p.setBindGroup(0, this.group!);
    p.setIndexBuffer(this.index, "uint16");
    let pipe: Way | null = null;
    for (const r of runs) {
      // The plain petals fall on until the ones that give way to a hand are there.
      const built = (r.way === "petal" && touch && this.pipes["petal, touched"].get()) || this.pipes[r.way].get();
      if (!built) continue;
      if (r.way !== pipe) p.setPipeline(built);
      pipe = r.way;
      const subs = r.way === "petal" || r.way === "wing" ? SUBS : 1;
      const s = this.shapes.at[r.shape];
      p.drawIndexed(s.indices, r.count * subs, s.firstIndex, s.firstPoint, r.first * subs);
    }
    p.end();
    this.result = this.target!;
  }

  dispose() {
    this.target?.destroy();
    for (const b of [this.things, this.sources, this.points, this.index, this.job]) b.destroy();
  }
}
