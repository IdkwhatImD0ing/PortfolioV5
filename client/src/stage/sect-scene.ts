/// <reference types="@webgpu/types" />
/**
 * The new flight as the page sees it. The page hands over a finished camera, a film frame and a few flags
 * (SceneFrame) and gets a picture; it never sees the stage, and the scene never sees the page's store,
 * React or the DOM around its canvas. app/sect/experience/new-scene.tsx is the other side.
 */
import { Collision } from "@/lib/sect/collision";
import { AUTO_FRAME_BUDGET_MS, CHOICE_FRAME_BUDGET_MS, FrameLadder } from "@/lib/sect/frame-ladder";
import type { Tier } from "@/lib/sect/runtime";
import { CardTrouble } from "@/lib/sect/scene-choice";
import type { SceneSettle } from "@/lib/sect/settle";
import { openingPacks, openingTexture, textureFiles, type StageFiles } from "@/lib/sect/stage-files";
import type { Quat, SectMeta, Vec3 } from "@/lib/sect/types";
import { type AnswerName, ANSWERS, answerCode, answerOf } from "./scene/answers";
import { driftOn, momentAt } from "./scene/day";
import { pushOf } from "./scene/kicks";
import { createSolids, moonDisc } from "./scene/meta";
import { relicBox, RELICS } from "./scene/relics";
import { turnOn, type WheelClock } from "./scene/wheel";
import { openSky, openWater, poked, strokedCloud } from "./scene/poke";
import { FAR, groundOf, kindOf, nextGround, nextPack } from "./scene/order";
import type { SceneIndex } from "./scene/types";
import { HIGH, LOW, MEDIUM, type StageQuality } from "./quality";
import { Stage } from "./stage";
import { FURROW_S } from "./wgsl/air/dents";
import { BREATH_S } from "./wgsl/touch";

/** Everything the scene is told for one display frame. Plain values. */
export interface SceneFrame {
  /** Seconds since the last call, at most 0.1. */
  dt: number;
  /** The film frame the flight is on (27 to 1729). The day, streaming and detail go by this. */
  frame: number;
  /** Where a jump, a glide or a waiting far jump will land, or null. Load this first. */
  toFrame: number | null;
  /** The finished camera: path, stop framing, free look and field of view are already in it. */
  p: Vec3;
  q: Quat;
  fovY: number;
  /** Portrait screens: the picture sits this share of its height higher (0 or 0.2). */
  shiftY: number;
  /** The camera or the view is moving: keep every upload and build small. */
  moving: boolean;
  /** Nobody can see the canvas. Long work is free, and nothing should fade or grow in. */
  covered: "veil" | "ink" | null;
  /** Reduced motion: water, wind and cloth rest. */
  still: boolean;
  /** Gold glow by hotspot id, 0 to 1. An id that is not here has none. */
  glow: ReadonlyMap<string, number>;
}

export interface SceneHit {
  /** Metres along the ray to the first solid thing. */
  distance: number;
  /** The hotspot that thing belongs to, or null for plain scenery. */
  id: string | null;
}

export interface SectScene {
  /** CSS pixels and the screen's pixel ratio. The scene picks its own render scale under that. */
  resize(width: number, height: number, screenDpr: number): void;
  /** Every display frame while the scene is not paused. `draw` false: stream and upload only. */
  frame(f: SceneFrame, draw: boolean): void;
  /** First solid hit of a world ray, now, on the CPU. Null: sky. */
  raycast(origin: Vec3, dir: Vec3): SceneHit | null;
  /** The moon as drawn at this film frame, seen from `eye`. */
  moon(frame: number, eye: Vec3): { position: Vec3; radius: number };
  /** A click landed on a hotspot. True: the scene used it (a ripple), so the reader waits. */
  tap(id: string, point: Vec3): boolean;
  stir(origin: Vec3, dir: Vec3, hard: number): void;
  poke(origin: Vec3, dir: Vec3): void;
  /** What a click on open sky would do there (lib/sect/tap-line.ts), until the visitor has found out. */
  offers(origin: Vec3, dir: Vec3): string | null;
  /** Everything the view at this film frame needs is on the GPU. */
  has(frame: number): boolean;
  /** `opening`: the wait for the first view, which also waits until the card has done its first work. */
  settle(frame: number, opening: boolean): SceneSettle;
  /** What a picture costs the card, in milliseconds, averaged; 0 while unknown. */
  cardMs(): number;
  /** A frame costs the card so little that the scene may move at full rate while the visitor rests. */
  easy(): boolean;
  /** Something is still downloading. */
  loading(): boolean;
  /** What the scene holds on the card in MB, or 0 where nobody counts (gpu/memory.ts). */
  cardMB(): number;
  /** False: this tier needs a new scene (the page disposes this one and makes another). */
  setTier(tier: Tier, picked: boolean): boolean;
  /** For window.__sect and the ?debug=1 readout. */
  debug(): SceneDebug;
  /** Stops downloads and frees the GPU. Never reports `lost` after this. */
  dispose(): void;
}

export interface SceneDebug {
  tier: Tier;
  /** Pixels drawn. */
  width: number;
  height: number;
  /** The visitor's share of the tier's own drawing size (the ladder's step). */
  scale: number;
  drawn: number;
  /** Runs of clusters and triangles in the last frame that was counted. */
  calls: number;
  triangles: number;
  gpuMs: number;
  resident: string[];
  loading: string[];
  failed: string[];
  collision: number;
}

export interface SceneEvents {
  /** The opening view has been drawn (three frames). */
  firstPicture(): void;
  /** The picture is about to change by itself: draw at full rate for this long. */
  wake(ms: number): void;
  failed(error: unknown): void;
  /** The graphics device went away. */
  lost(): void;
}

export interface SceneOptions {
  /** The scene's files, the first of them already on their way. They count their own bytes for the loading bar. */
  files: StageFiles;
  meta: SectMeta;
  tier: Tier;
  /** The visitor picked the tier: keep its look when frames run long. */
  picked: boolean;
  /** False for ?tier= and ?frame= captures: never change quality by itself. */
  adaptive: boolean;
  /** The film frame the page opens on. */
  frame: number;
  debug: boolean;
  signal: AbortSignal;
  on: SceneEvents;
}

export type CreateScene = (canvas: HTMLCanvasElement, opts: SceneOptions) => Promise<SectScene>;

/** What a tier draws: the stage's own settings, and how many of the screen's pixels it may use. */
interface TierLook {
  quality: StageQuality;
  /** The most pixels the canvas gets: a larger screen (4K, a phone's three pixels in one) is scaled up from this. */
  maxPixels: number;
}
export const TIER_LOOKS: Readonly<Record<Tier, TierLook>> = {
  high: { quality: HIGH, maxPixels: 5.2e6 },
  mid: { quality: MEDIUM, maxPixels: 3.7e6 },
  low: { quality: LOW, maxPixels: 1.6e6 },
};
/** Finer than two pixels a CSS pixel nobody sees. */
const MAX_DPR = 2;
/** Shares of the tier's drawing size, the first step down to the last. Resolution is the only thing the scene lowers by itself. */
const SCALES = [1, 0.85, 0.72, 0.6];

/** Work for the card on the page's own thread, in milliseconds a display frame. */
const PUMP_MS = { covered: 24, resting: 6, moving: 2.5 };
/** Nothing has moved for this long before the first picture (no byte, no upload): give up. */
const STALL_MS = 25_000;
/** Under this much card time a frame, resting at 60 pictures a second asks less than a third of the card. */
const EASY_MS = 5;
/** Frames drawn before the picture counts as up (the smoothing over time has something to go by). */
const FIRST_FRAMES = 3;
/** Packs that load side by side once the visitor is in, and under the ink, where nothing has to run smoothly. */
const LATER_LOADS = 2;
const INK_LOADS = 4;
/** The pointer's shapes let the packs that are wanted soon go first, but no longer than this. */
const SHAPES_WAIT_MS = 60_000;

/** The canvas in device pixels for a view of `width` x `height` CSS pixels. `tall`: how much taller than the view the picture is. */
export function drawSize(width: number, height: number, tall: number, screenDpr: number, look: Pick<TierLook, "maxPixels">, scale: number): [number, number] {
  const dpr = Math.min(Math.max(screenDpr || 1, 1), MAX_DPR);
  const full = width * height * tall * dpr * dpr;
  const k = dpr * Math.sqrt(Math.min(1, look.maxPixels / Math.max(full, 1))) * scale;
  return [Math.max(64, Math.round(width * k)), Math.max(64, Math.round(height * tall * k))];
}

/** The view has jumped: the last picture says nothing about this one. */
export function isCut(a: { p: Vec3; q: Quat; frame: number }, b: { p: Vec3; q: Quat; frame: number }): boolean {
  const moved = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
  const turned = Math.abs(a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3]);
  // 30 degrees between two frames is no hand on a mouse.
  return moved > 30 || Math.abs(a.frame - b.frame) > 40 || turned < Math.cos(Math.PI / 12);
}

type PackState = "waiting" | "coming" | "uploading" | "up" | "failed";

class StageScene implements SectScene {
  private readonly packs = new Map<string, PackState>();
  /** Settled once the pack is up or given up. */
  private readonly loads = new Map<string, Promise<void>>();
  /** Textures that so far have only their half-size pictures. */
  private readonly soft: SceneIndex["textures"];
  private sharpening = false;
  private rested = false;
  private solids: ReturnType<typeof createSolids>;
  private collision: Collision | null = null;
  private opened = false;
  /** When the visitor came in (performance.now()), 0 before that. */
  private entered = 0;
  private shapes = false;
  private gpuDone = false;
  private disposed = false;
  private drawn = 0;
  private lastStep = performance.now();
  private lastCall = 0;
  private lastDrew = false;
  private lastMoving = false;
  private seconds = 0;
  /** The forge's qi wheel: its own clock, and how fast it runs now. */
  private wheel: WheelClock = { seconds: 0, pace: 1 };
  /** How far the day has gone on without the visitor (path frames), and how long he has rested. */
  private lead = 0;
  private atRest = 0;
  private since = 0;
  private view = { width: 1, height: 1, dpr: 1, tall: 0 };
  private size: [number, number] = [0, 0];
  private share = 0;
  /** Card time of a frame, smoothed (ms); 0 until it is known. */
  private cost = 0;
  private scale = 0;
  private last: { p: Vec3; q: Quat; frame: number } | null = null;
  private readonly ladder = new FrameLadder(performance.now());
  private counts = { calls: 0, triangles: 0, busy: false, at: 0 };
  private readonly hiddenPump: ReturnType<typeof setInterval>;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly stage: Stage,
    /** The stage's own copy of the index: a pack's file is swapped for its blob just before it loads. */
    private readonly index: SceneIndex,
    /** The stage reads this same object, so a change of it is a change of tier. */
    private readonly quality: StageQuality,
    private readonly opts: SceneOptions,
    private tier: Tier,
    private picked: boolean,
  ) {
    this.solids = createSolids(opts.meta.hotspots, null);
    for (const p of index.packs) this.packs.set(p.id, "waiting");
    this.soft = index.textures.filter((t) => t.color1k);
    stage.gpu.device.lost.then(() => {
      if (!this.disposed) opts.on.lost();
    });
    // A hidden tab gets no display frames; the loading goes on without them.
    this.hiddenPump = setInterval(() => {
      if (document.hidden && !this.disposed) this.pump(100);
    }, 400);
    void this.open();
  }

  /** Loads the first picture's files, then says so. */
  private async open(): Promise<void> {
    const { files, on, frame } = this.opts;
    files.open(frame);
    try {
      await Promise.all([
        ...this.index.textures.map((t) => this.loadTexture(openingTexture(t))),
        ...openingPacks(this.index, frame).map((p) => this.loadPack(p.id)),
      ]);
      if (this.disposed) return;
      if (this.stage.loader.errors.length > 0) throw new CardTrouble(this.stage.loader.errors[0]);
      this.opened = true;
      on.wake(3000);
    } catch (e) {
      if (!this.disposed && !this.opts.signal.aborted) on.failed(e);
    }
  }

  /** The shapes the pointer's rays meet. It can do with the boxes: a missing file is no reason to stop. */
  private loadShapes(): void {
    this.shapes = true;
    const { files, meta } = this.opts;
    if (!files.collision) return;
    files.get(files.collision.file).then(
      async (b) => {
        this.collision = new Collision(await b.arrayBuffer());
        this.solids = createSolids(meta.hotspots, this.collision, () => {
          const frame = this.last?.frame ?? 0;
          return { seconds: this.seconds, wheel: this.wheel.seconds, frame, moonDir: momentAt(frame, this.lead).moonDir };
        });
      },
      (e) => console.warn("[sect] no collision file; the pointer goes by boxes", e),
    );
  }

  /** Runs `load` with the files' blobs in place of their names, and lets the blobs go afterwards. */
  private async withFiles(names: readonly string[], load: (urls: string[]) => Promise<void>): Promise<void> {
    const { files } = this.opts;
    const blobs = await Promise.all(names.map((n) => files.get(n)));
    if (this.disposed) return;
    const urls = blobs.map((b) => URL.createObjectURL(b));
    try {
      await load(urls);
    } finally {
      urls.forEach((u) => URL.revokeObjectURL(u));
      names.forEach((n) => files.release(n));
      this.lastStep = performance.now();
    }
  }

  private loadTexture(t: SceneIndex["textures"][number]): Promise<void> {
    return this.withFiles(textureFiles(t), (urls) => {
      const at = (f: string) => (f ? urls[textureFiles(t).indexOf(f)] : f);
      return this.stage.loader.loadTexture({ ...t, color: at(t.color), normal: at(t.normal) });
    });
  }

  private loadPack(id: string): Promise<void> {
    if (this.packs.get(id) !== "waiting") return this.loads.get(id) ?? Promise.resolve();
    this.packs.set(id, "coming");
    const load = this.bringPack(id);
    this.loads.set(id, load.catch(() => {}));
    return load;
  }

  private async bringPack(id: string): Promise<void> {
    const entry = this.index.packs.find((p) => p.id === id)!;
    const name = entry.file;
    try {
      await this.withFiles([name], async ([url]) => {
        // Nothing stands in the air: what stands on rock waits for it here. Behind the veil the order shows to nobody.
        if (this.entered) await this.loads.get(groundOf(id) ?? "");
        if (this.disposed) return;
        this.packs.set(id, "uploading");
        const errors = this.stage.loader.errors.length;
        entry.file = url;
        await this.stage.loader.loadPack(id);
        entry.file = name;
        if (this.stage.loader.errors.length > errors) throw new Error(this.stage.loader.errors.at(-1));
      });
      this.packs.set(id, "up");
      // It fades in (geo/layout.ts FADE_S).
      if (this.opened && !this.disposed) this.opts.on.wake(1300);
    } catch (e) {
      this.packs.set(id, "failed");
      throw e;
    }
  }

  /** Packs on their way to the card. */
  private going(): number {
    let n = 0;
    for (const s of this.packs.values()) if (s === "coming" || s === "uploading") n++;
    return n;
  }

  private waiting(): SceneIndex["packs"] {
    return this.index.packs.filter((p) => this.packs.get(p.id) === "waiting");
  }

  private missed(what: string) {
    return (e: unknown) => {
      if (!this.disposed && !this.opts.signal.aborted) console.warn(`[sect] ${what} did not load; the flight goes on without it`, e);
    };
  }

  /** Rock is still on the line. */
  private groundComing(): boolean {
    for (const p of this.index.packs) {
      if (this.packs.get(p.id) !== "coming" || kindOf(p.id) !== "ground") continue;
      const { loaded, bytes } = this.opts.files.progressOf(p.file);
      if (loaded < bytes) return true;
    }
    return false;
  }

  /**
   * What the first picture did not need, in the order of scene/order.ts; then the shapes for the pointer; then, while
   * the view rests, the full pictures.
   */
  private feed(target: number, moving: boolean, inked: boolean): void {
    const going = this.going();
    if (going >= (inked ? INK_LOADS : LATER_LOADS)) return;
    // The ink waits for what the place needs, and nothing else shares the line with that.
    const wanted = inked && !this.has(target) ? openingPacks(this.index, target) : null;
    const next = nextPack(wanted ? wanted.filter((p) => this.packs.get(p.id) === "waiting") : this.waiting(), target, moving);
    if (wanted && !next) return;
    if (!this.shapes && (!next || next.wait >= FAR || performance.now() - this.entered > SHAPES_WAIT_MS)) this.loadShapes();
    if (next) {
      // Rock gets the line to itself: what stands on it could not show any sooner.
      if (!inked && this.groundComing()) return;
      this.loadPack(next.pack.id).catch(this.missed(next.pack.id));
    } else if (going > 0 || this.sharpening || moving) return;
    else if (this.soft.length > 0) {
      const t = this.soft.shift()!;
      this.sharpening = true;
      this.loadTexture(t)
        .catch(this.missed(t.name))
        .finally(() => (this.sharpening = false));
    } else if (!this.rested) {
      this.rested = true;
      this.stage.loader.rest();
    }
  }

  /** Runs waiting uploads for about `ms`. True when there were any. */
  private pump(ms: number): boolean {
    const { loader } = this.stage;
    const before = loader.pending;
    loader.pump(ms);
    if (loader.pending === before) return false;
    this.lastStep = performance.now();
    return true;
  }

  resize(width: number, height: number, screenDpr: number): void {
    this.view = { ...this.view, width: Math.max(1, width), height: Math.max(1, height), dpr: screenDpr };
  }

  /**
   * Gives the canvas its pixels when the view, the tier or the ladder asks for others. A portrait screen
   * sees the picture higher up, and the stage only draws straight ahead: so the canvas is made taller
   * than the view by twice the shift and its top hangs out above, where nobody sees it.
   */
  private fit(shiftY: number): void {
    const tall = 1 + 2 * shiftY;
    const v = this.view;
    if (v.tall !== tall) {
      v.tall = tall;
      this.canvas.style.top = `${-200 * shiftY}%`;
      this.canvas.style.height = `${100 * tall}%`;
    }
    // Only what is drawn gets smaller under load. The canvas keeps its size, so the picture never jumps.
    const [w, h] = drawSize(v.width, v.height, tall, v.dpr, TIER_LOOKS[this.tier], 1);
    const share = SCALES[this.scale];
    if (w === this.size[0] && h === this.size[1] && share === this.share) return;
    this.size = [w, h];
    this.share = share;
    this.stage.resize(w, h, share);
    this.ladder.settle(performance.now(), 600);
  }

  frame(f: SceneFrame, draw: boolean): void {
    if (this.disposed) return;
    const now = performance.now();
    const interval = now - this.lastCall;
    this.lastCall = now;
    // A full picture's upload is heavy and changes little, so it waits for the view to rest. A pack does not.
    const wait = f.moving && !f.covered && this.going() === 0;
    // The first picture's files are here and the visitor is not in yet: the line brings the rock he comes to next.
    if (f.covered === "veil" && !this.entered && this.opts.files.busy === 0) {
      const next = nextGround(this.waiting(), f.frame);
      if (next) this.loadPack(next.id).catch(this.missed(next.id));
    }
    const uploaded = !wait && this.pump(f.covered ? PUMP_MS.covered : f.moving ? PUMP_MS.moving : PUMP_MS.resting);
    if (!this.opened) {
      const idle = now - Math.max(this.lastStep, this.opts.files.lastByte);
      if (idle > STALL_MS && !this.opts.signal.aborted) {
        this.lastStep = Infinity;
        this.opts.on.failed(new Error("the scene's files stopped coming"));
      }
      return;
    }
    if (f.covered !== "veil") {
      if (!this.entered) {
        this.entered = now;
      }
      const inked = f.covered === "ink";
      this.opts.files.share(inked ? INK_LOADS : LATER_LOADS);
      this.feed(f.toFrame ?? f.frame, f.moving && !inked, inked);
    }
    this.adapt(now, interval, f.moving, uploaded);
    // Water and wind stand still while nothing is drawn, so nothing leaps when the picture comes back.
    this.since = Math.min(this.since + f.dt, 0.1);
    this.lastDrew = draw;
    this.lastMoving = f.moving;
    if (!draw) return;
    this.fit(f.shiftY);
    if (!f.still) this.seconds += this.since;
    this.turnWheel(f);
    const went = this.last ? f.frame - this.last.frame : 0;
    this.atRest = f.moving || Math.abs(went) > 0.02 ? 0 : this.atRest + this.since;
    this.lead = f.still ? 0 : driftOn(this.lead, went, this.atRest, this.since);
    this.since = 0;
    if (!this.last || isCut(this.last, f)) {
      this.stage.cut();
      this.lead = 0;
    }
    this.last = { p: f.p, q: f.q, frame: f.frame };
    const fovY = f.shiftY > 0 ? (2 * Math.atan(Math.tan((f.fovY * Math.PI) / 360) * (1 + 2 * f.shiftY)) * 180) / Math.PI : f.fovY;
    this.stage.calm = f.still;
    this.stage.glows = this.opts.meta.hotspots.flatMap((h) => {
      // A pond is a sheet of water, and gold all over it looks like paint.
      const amount = h.id.endsWith("-pond") ? 0 : (f.glow.get(h.id) ?? 0);
      return amount > 0.01 ? [{ center: h.center, size: h.size, amount }] : [];
    });
    this.stage.render({ position: f.p, quaternion: f.q, fovY }, momentAt(f.frame, this.lead), f.frame, this.seconds);
    this.drawn++;
    if (this.drawn === FIRST_FRAMES) {
      // The first frames bring everything to the card at once; the page waits for it behind the veil.
      this.stage.gpu.queue.onSubmittedWorkDone().then(
        () => (this.gpuDone = true),
        () => (this.gpuDone = true),
      );
      setTimeout(() => {
        if (!this.disposed) this.opts.on.firstPicture();
      }, 0);
    }
    if (this.opts.debug) this.count(now);
  }

  /**
   * The qi wheel stands while the pointer or the keyboard is on a relic, so that a moving thing can be clicked. The page
   * finds a relic, its label and its gold rim by its box in meta: that goes round with it.
   */
  private turnWheel(f: SceneFrame): void {
    const held = [...f.glow].some(([id, amount]) => amount > 0.15 && id.startsWith("project:"));
    this.wheel = turnOn(this.wheel, f.still ? 0 : this.since, held, pushOf(this.stage.touches.hands(this.seconds)));
    this.stage.wheel = this.wheel.seconds;
    for (const r of RELICS) {
      const h = this.opts.meta.hotspots.find((x) => x.id === `project:${r.id}`);
      if (h) Object.assign(h, relicBox(r, this.wheel.seconds));
    }
  }

  /** Lowers the drawing size a step when moving frames run long, and raises it again when they have room. */
  private adapt(now: number, interval: number, moving: boolean, uploaded: boolean): void {
    if (!this.lastDrew) this.ladder.quietTick(interval);
    else if (this.opts.adaptive && moving && this.lastMoving && !uploaded) {
      this.ladder.frame(now, interval);
      const up = this.scale > 0 ? (SCALES[this.scale - 1] / SCALES[this.scale]) ** 2 : null;
      const dir = this.ladder.decide(now, this.picked ? CHOICE_FRAME_BUDGET_MS : AUTO_FRAME_BUDGET_MS, 0, up);
      if (!dir || (dir === "down" && this.scale === SCALES.length - 1)) return;
      this.scale += dir === "down" ? 1 : -1;
      this.ladder.stepped(now, dir);
    }
  }

  raycast(origin: Vec3, dir: Vec3): SceneHit | null {
    return this.solids(origin, dir);
  }

  moon(frame: number, eye: Vec3) {
    return moonDisc(momentAt(frame, this.lead), eye);
  }

  /** A pointer moving over the picture: whatever is light under it gives way, cloud keeps a furrow, water rings. */
  stir(origin: Vec3, dir: Vec3, hard: number): void {
    const solid = this.solids(origin, dir)?.distance ?? Infinity;
    const cloud = strokedCloud(origin, dir, solid, this.last?.frame ?? 0);
    this.stage.breathe(origin, dir, cloud);
    this.opts.on.wake((cloud ? FURROW_S : BREATH_S) * 1000 + 200);
    const water = openWater(origin, dir, solid);
    if (!water) return;
    this.stage.stir(water[0], water[2], hard);
    this.opts.on.wake(2800);
  }

  /** A click that no hotspot took: it does what scene/poke.ts says lies there. */
  poke(origin: Vec3, dir: Vec3): void {
    const hit = poked(origin, dir, this.solids(origin, dir)?.distance ?? Infinity, this.last?.frame ?? 0);
    if ("water" in hit) {
      this.stage.touchWater(hit.water[0], hit.water[2]);
      this.opts.on.wake(8000);
      return;
    }
    if (hit.name === "LANTERN") this.found = true;
    this.answer(hit.name, hit.at);
  }

  private answer(name: AnswerName, at: Vec3): void {
    const { lasts, wait } = ANSWERS[answerCode(name) - 1];
    this.stage.answer(name, at);
    this.opts.on.wake((lasts + (wait ?? 0)) * 1000);
  }

  /** The visitor has sent up a lantern: the label need not say any more that one can. */
  private found = false;
  offers(origin: Vec3, dir: Vec3): string | null {
    return !this.found && openSky(dir, this.solids(origin, dir)?.distance ?? Infinity, this.last?.frame ?? 0) ? "offer:LANTERN" : null;
  }

  tap(id: string, point: Vec3): boolean {
    const answer = answerOf(id);
    if (answer) {
      this.answer(answer.name, point);
      if (answer.name === "LOTUS") this.stage.touchWater(point[0], point[2]);
      return true;
    }
    if (id !== "mirror-pond") return false;
    this.stage.touchWater(point[0], point[2]);
    this.opts.on.wake(7000);
    return true;
  }

  has(frame: number): boolean {
    return this.opened && openingPacks(this.index, frame).every((p) => this.done(p.id));
  }

  cardMs(): number {
    let ms = 0;
    for (const t of this.stage.timers.ms.values()) ms += t;
    if (ms > 0) this.cost += (ms - this.cost) * 0.05;
    return this.cost;
  }

  easy(): boolean {
    // Without the card's own clock nothing is known: then the lower rate.
    return this.tier !== "low" && this.cost > 0 && this.cost < EASY_MS;
  }

  private done(id: string): boolean {
    const s = this.packs.get(id);
    return s === "up" || s === "failed";
  }

  /** What the picture at this frame cannot do without. The rest of what can be seen from there fades in when it comes. */
  settle(frame: number, opening: boolean): SceneSettle {
    const { files } = this.opts;
    const chunks: { id: string; done: number; weight: number }[] = [];
    const arriving: string[] = [];
    for (const p of openingPacks(this.index, frame)) {
      const state = this.packs.get(p.id);
      const { loaded, bytes } = state === "waiting" || state === "coming" ? files.progressOf(p.file) : { loaded: p.bytes, bytes: p.bytes };
      const here = loaded >= bytes;
      chunks.push({ id: p.id, done: this.done(p.id) ? 1 : here ? 0.9 : (0.8 * loaded) / Math.max(bytes, 1), weight: p.bytes });
      if (!here) arriving.push(p.id);
    }
    return {
      frames: this.drawn,
      chunks,
      leaving: 0,
      busy: opening && !this.gpuDone ? ["gpu"] : [],
      gpu: `${chunks.filter((c) => c.done === 1).length}:${this.size.join("x")}`,
      late: [],
      lateMs: 0,
      arriving,
    };
  }

  loading(): boolean {
    return this.opts.files.busy > 0;
  }

  cardMB(): number {
    return (this.stage.gpu.memory?.bytes ?? 0) / 1e6;
  }

  setTier(tier: Tier, picked: boolean): boolean {
    this.picked = picked;
    if (this.opts.files.small !== null && this.opts.files.small !== (tier === "low")) return false;
    this.tier = tier;
    this.scale = 0;
    // The size of the shadow maps and the air's volumes is fixed when the stage is made; the rest follows.
    const { renderScale, lodPixels, minPixels, cascades, shadowError, shadowMin, shadowEvery, life } = TIER_LOOKS[tier].quality;
    Object.assign(this.quality, { renderScale, lodPixels, minPixels, cascades, shadowError, shadowMin, shadowEvery, life });
    this.size = [0, 0];
    this.opts.on.wake(600);
    return true;
  }

  /** What the last frame drew, now and then: reading it back waits for the card. */
  private count(now: number): void {
    const c = this.counts;
    if (c.busy || now - c.at < 500) return;
    c.busy = true;
    this.stage.readCounts().then(
      (n) => {
        Object.assign(c, { calls: n[0], triangles: Math.round((n[4] + n[5]) / 3), busy: false, at: performance.now() });
      },
      () => {},
    );
  }

  debug(): SceneDebug {
    const by = (...states: PackState[]) => [...this.packs].filter(([, s]) => states.includes(s)).map(([id]) => id);
    return {
      tier: this.tier,
      width: this.size[0],
      height: this.size[1],
      scale: SCALES[this.scale],
      drawn: this.drawn,
      calls: this.counts.calls,
      triangles: this.counts.triangles,
      gpuMs: [...this.stage.timers.ms.values()].reduce((a, b) => a + b, 0),
      resident: by("up"),
      loading: by("coming", "uploading"),
      failed: by("failed"),
      collision: this.collision?.triangles ?? 0,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    clearInterval(this.hiddenPump);
    this.stage.dispose();
  }
}

export const createSectScene: CreateScene = async (canvas, opts) => {
  const { files, signal } = opts;
  const index = structuredClone(files.index);
  // Light files hold no more detail than Low draws, and a card that was given them for want of room can do no more.
  const tier: Tier = files.small ? "low" : opts.tier;
  const quality = structuredClone(TIER_LOOKS[tier].quality);
  if (quality.thrift) index.sizes.tile = Math.min(index.sizes.tile, quality.thrift.tiles);
  const stage = await Stage.create(canvas, index, `${files.base}/`, { debug: opts.debug, quality }).catch((e: unknown) => {
    throw new CardTrouble(e instanceof Error ? e.message : String(e), { cause: e });
  });
  if (!stage) throw new CardTrouble("WebGPU gave no device");
  files.arrived("stage");
  if (signal.aborted) {
    stage.dispose();
    signal.throwIfAborted();
  }
  return new StageScene(canvas, stage, index, quality, opts, tier, opts.picked);
};
