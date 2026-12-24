/**
 * Judges moving frames: are they too slow for the screen, or is there room for more? It knows nothing of
 * what a step changes, so each scene has its own ladder of steps (the old one's is quality.ts) and asks
 * this one when to take them. Pure: the caller passes the time.
 */

/** The ladder's frame budget for a tier the page picked (20 ms = under 50 fps). */
export const AUTO_FRAME_BUDGET_MS = 20;
/**
 * The ladder's frame budget for a tier the visitor picked (40 ms = under 25 fps): their choice holds
 * unless the page would feel broken.
 */
export const CHOICE_FRAME_BUDGET_MS = 40;

/** Median of frame times (ms) over budget (20 ms = under 50 fps), once there are enough samples. */
export function framesOverBudget(frameMs: readonly number[], budgetMs = AUTO_FRAME_BUDGET_MS, minSamples = 20): boolean {
  if (frameMs.length < minSamples) return false;
  return median(frameMs) > budgetMs;
}

function quantile(xs: readonly number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
}

function median(xs: readonly number[]): number {
  return quantile(xs, 0.5);
}

/**
 * A frame is slow over this: the budget, or a little over the screen's own interval when that is
 * longer (`expectMs`: 33 ms on a 30 Hz screen, where every frame takes 33 ms however fast the GPU).
 */
export function slowFrameMs(budgetMs: number, expectMs: number): number {
  return Math.max(budgetMs, 1.15 * expectMs);
}

/** How the ladder judges frames (FrameLadder; scene.tsx Driver feeds it). */
export const LADDER = {
  /** Frames are ignored this long after a set becomes ready or is first drawn, or the screen changes. */
  settleMs: 2000,
  /** At least this long between two steps. */
  spacingMs: 4000,
  /** Moving frames needed before a judgement (the last LADDER.window count). */
  minFrames: 45,
  window: 90,
  /** Seconds of moving frames, since the last step, before a climb. */
  climbAfterMs: 3000,
  /** A climb needs the next level's frame (this one's times its pixel ratio) to fit this share of a frame. */
  climbFit: 0.9,
  /**
   * After a climb its frames are watched this long: a step down then means the climb failed. The
   * watch also lasts until probeMotionMs of moving frames have been seen (a climb taken at rest,
   * scene.tsx Driver, is judged on the flight after it, not on the rest).
   */
  probeMs: 10000,
  probeMotionMs: 3000,
  /** Right after a climb, more than this share of dropped frames undoes it. */
  probeJank: 0.25,
  /** With no GPU timer and a 60 Hz or slower screen, a climb is tried when at most this share drops. */
  steadyJank: 0.05,
  /** A failed climb waits this long before the next one, doubling each time up to maxBackoffMs. */
  backoffMs: 30000,
  maxBackoffMs: 480000,
} as const;

/** What one ladder judgement looks at (FrameLadder.decide). */
export interface LadderView {
  /** Intervals of the last moving frames (ms). */
  deltas: readonly number[];
  /** GPU time of moving frames (ms, EXT_disjoint_timer_query), empty without the timer. */
  gpu: readonly number[];
  /** The screen's frame interval, or null while unknown. */
  cadenceMs: number | null;
  /** The render-rate cap's interval while it applies, else 0. */
  capMs: number;
  budgetMs: number;
  /** Moving time sampled since the last step or settle. */
  motionMs: number;
  /** The last step was a climb and its frames are still being watched. */
  probing: boolean;
  /** How much more a frame costs after the next climb (climbCost), or null: no climb. */
  climbScale: number | null;
}

/**
 * The moving frames' typical interval: the median of the means of runs of 10 frames (the latest
 * first; a shorter run left at the start is dropped). A run's mean is the frame rate over it, which
 * the median of single frames is not: a GPU-bound page gets its frames unevenly (12, 57, 17, 34,
 * 9 ms ...), and their median (20 ms) hid a real 42 fps (24 ms). The median over runs keeps a stall
 * now and then (a GC, an upload the counters missed) to its own run, where an overall mean or a
 * trimmed one let it move the answer or let bursts of long frames be cut away (23 fps read as 30).
 */
export function typicalFrameMs(deltas: readonly number[], run = 10): number {
  if (deltas.length === 0) return 0;
  if (deltas.length < run) return deltas.reduce((a, d) => a + d, 0) / deltas.length;
  const means: number[] = [];
  for (let end = deltas.length; end - run >= 0; end -= run) {
    let sum = 0;
    for (let i = end - run; i < end; i++) sum += deltas[i];
    means.push(sum / run);
  }
  return median(means);
}

/**
 * Down when the typical moving frame is slow (slowFrameMs), or right after a climb when frames
 * drop; unless a GPU timer shows the GPU idle half the frame (a busy main thread: fewer pixels
 * would not help). Up when the next level's frame is predicted to fit: from the GPU timer, or on a
 * screen faster than 70 Hz from the frame intervals themselves; on a 60 Hz or slower screen without
 * a timer a frame's real cost is hidden under the screen's interval, so steady frames are the sign
 * and a climb that drops frames is undone (FrameLadder backs off).
 */
export function ladderStep(v: LadderView): "down" | "up" | null {
  if (v.deltas.length < LADDER.minFrames) return null;
  const expect = Math.max(v.cadenceMs ?? 0, v.capMs);
  const frame = typicalFrameMs(v.deltas);
  const gpuMed = v.gpu.length >= LADDER.minFrames / 2 ? median(v.gpu) : null;
  // Some drivers answer the timer with zeros: not a measurement.
  const gpu = gpuMed !== null && gpuMed >= 0.3 ? gpuMed : null;
  const drop = Math.max(v.budgetMs, 1.5 * (expect || 1000 / 60));
  const jank = v.deltas.filter((d) => d > drop).length / v.deltas.length;
  if (frame > slowFrameMs(v.budgetMs, expect) || (v.probing && jank > LADDER.probeJank)) {
    if (!v.probing && gpu !== null && gpu < 0.5 * frame) return null;
    return "down";
  }
  if (v.climbScale === null || v.motionMs < LADDER.climbAfterMs) return null;
  // The frame has to fit the screen's interval (at most 60 fps' worth), not the cap's: the cap is
  // the first thing a climb removes.
  const fit = LADDER.climbFit * Math.max(v.cadenceMs ?? 0, 1000 / 60);
  if (gpu !== null) return gpu * v.climbScale <= fit ? "up" : null;
  if (v.cadenceMs === null) return null;
  if (expect < 14) return frame * v.climbScale <= fit ? "up" : null;
  return frame <= 1.1 * expect && jank <= LADDER.steadyJank ? "up" : null;
}

/** What the ladder knows, for the debug HUD and inspection scripts. */
export interface LadderStatus {
  cadenceMs: number | null;
  /** The last moving frames' intervals (ms). */
  recentMs: number[];
  frames: number;
  /** typicalFrameMs of those frames. */
  frameMs: number | null;
  gpuMs: number | null;
  motionMs: number;
  settling: boolean;
  probing: boolean;
  /** No climb before this (performance.now()), after a failed one. */
  blockedUntil: number;
}

/**
 * The quality ladder's judge (pure: the caller passes the time). It learns the screen's own frame
 * interval from display frames that follow one where nothing was rendered (the browser waited on
 * nothing), keeps the intervals and GPU times of moving frames, ignores frames while sets settle,
 * spaces steps LADDER.spacingMs apart, and backs off climbs that fail.
 */
export class FrameLadder {
  private readonly quiet: number[] = [];
  private deltas: number[] = [];
  private gpu: number[] = [];
  private motionMs = 0;
  private settleUntil = 0;
  private lastStep: number;
  private probeUntil = 0;
  /** Moving time still to watch after a climb (LADDER.probeMotionMs). */
  private probeMotionLeft = 0;
  private blockedUntil = 0;
  private backoffMs: number = LADDER.backoffMs;
  /** Bumped by every settle and step: GPU times measured before arrive late and are dropped. */
  generation = 0;

  constructor(now: number) {
    this.lastStep = now;
  }

  /** A display frame's interval when nothing was rendered in the frame before it. */
  quietTick(intervalMs: number): void {
    if (!(intervalMs > 0 && intervalMs < 100)) return;
    this.quiet.push(intervalMs);
    if (this.quiet.length > 32) this.quiet.shift();
  }

  /**
   * The screen's frame interval (ms), once 8 quiet frames have been seen: their lower quartile (a
   * busy main thread only ever makes an interval longer than the screen's).
   */
  cadenceMs(): number | null {
    return this.quiet.length >= 8 ? quantile(this.quiet, 0.25) : null;
  }

  /** Ignore frames for a while (a set became ready or drew for the first time, the canvas resized). */
  settle(now: number, ms: number = LADDER.settleMs): void {
    this.settleUntil = Math.max(this.settleUntil, now + ms);
    this.clear();
  }

  /**
   * A moving frame's interval (ms). Over a second it was no frame (a hidden tab, a debugger); a
   * stall counts as 250 ms at most.
   */
  frame(now: number, deltaMs: number): void {
    if (now < this.settleUntil || !(deltaMs > 0) || deltaMs > 1000) return;
    const d = Math.min(deltaMs, 250);
    this.deltas.push(d);
    if (this.deltas.length > LADDER.window) this.deltas.shift();
    this.motionMs += d;
    this.probeMotionLeft = Math.max(0, this.probeMotionLeft - d);
  }

  /** A climb is still watched: within LADDER.probeMs of it, or before LADDER.probeMotionMs of motion. */
  private probing(now: number): boolean {
    return now < this.probeUntil || this.probeMotionLeft > 0;
  }

  /** A moving frame's GPU time (ms), measured in `generation`. */
  gpuTime(now: number, ms: number, generation: number): void {
    if (generation !== this.generation || now < this.settleUntil || !(ms >= 0)) return;
    this.gpu.push(ms);
    if (this.gpu.length > LADDER.window) this.gpu.shift();
  }

  /** The step to take now, if any. `climbScale`: climbCost of the next step up, or null. */
  decide(now: number, budgetMs: number, capMs: number, climbScale: number | null): "down" | "up" | null {
    if (now < this.settleUntil || now - this.lastStep < LADDER.spacingMs) return null;
    return ladderStep({
      deltas: this.deltas,
      gpu: this.gpu,
      cadenceMs: this.cadenceMs(),
      capMs,
      budgetMs,
      motionMs: this.motionMs,
      probing: this.probing(now),
      climbScale: now < this.blockedUntil ? null : climbScale,
    });
  }

  /** The caller took a step: judging starts over, and a step down soon after a climb blocks climbing. */
  stepped(now: number, dir: "down" | "up"): void {
    if (dir === "up") {
      this.probeUntil = now + LADDER.probeMs;
      this.probeMotionLeft = LADDER.probeMotionMs;
    } else if (this.probing(now)) {
      this.probeUntil = 0;
      this.probeMotionLeft = 0;
      this.blockedUntil = now + this.backoffMs;
      this.backoffMs = Math.min(this.backoffMs * 2, LADDER.maxBackoffMs);
    }
    this.lastStep = now;
    this.clear();
  }

  status(now: number): LadderStatus {
    return {
      cadenceMs: this.cadenceMs(),
      recentMs: this.deltas.slice(-24).map((d) => Math.round(d * 10) / 10),
      frames: this.deltas.length,
      frameMs: this.deltas.length ? typicalFrameMs(this.deltas) : null,
      gpuMs: this.gpu.length ? median(this.gpu) : null,
      motionMs: Math.round(this.motionMs),
      settling: now < this.settleUntil,
      probing: this.probing(now),
      blockedUntil: this.blockedUntil,
    };
  }

  private clear(): void {
    this.deltas = [];
    this.gpu = [];
    this.motionMs = 0;
    this.generation++;
  }
}
