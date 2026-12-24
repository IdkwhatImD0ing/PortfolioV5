/**
 * What the old scene draws at each tier, and the ladder of steps it goes down when frames run long (and
 * back up when they have room again). frame-ladder.ts says when to step.
 */
import { LIVE_LOOK } from "./live";
import type { Tier } from "./runtime";

/** What the renderer does at a tier; the page steps down from here when frames run long. */
export interface Quality {
  /**
   * Device-pixel-ratio cap (the canvas never renders above the screen's own ratio). Under 1 it is a
   * render scale: the ladder's last resolution step (RENDER_SCALE_MIN), whatever the screen.
   */
  maxDpr: number;
  /** MSAA samples in the postprocessing buffers (0 = off). */
  msaa: number;
  bloom: boolean;
  /** Any postprocessing at all (composer, soft cloud edges, sun haze). */
  post: boolean;
  /** The 2048 px texture set (manifest filesLow / globalLow). */
  lowTextures: boolean;
  /**
   * Render-rate cap in frames per second while things move and at rest (0 = every display frame
   * while moving). The last step of the ladder, for devices that are slow even at the bottom.
   */
  maxFps: number;
  /**
   * The areas other than the one the camera is in are drawn as the backdrop's stand-ins (their
   * proxies), though they stay loaded. A ladder step for a tier the page picked (absent: false).
   */
  standIns?: boolean;
  /**
   * Far trees are drawn as lit crown shells (lib/sect/veg.ts) in place of the baked cards: High
   * only (absent: false). A ladder step for a tier the page picked, right after live light: off,
   * the far trees show the baked cards, as on Medium. ?veg=0 / ?veg=1 overrides it (veg.ts
   * vegShellsOn).
   */
  vegShells?: boolean;
  /**
   * A stop's atlas surfaces are lit live in the shader (lib/sect/live.ts) instead of read from the
   * bake: High only (LIVE_LOOK.on; absent: false). A ladder step for a tier the page picked, the
   * first after resolution: it costs the most, and off it shows the bake, Medium's own look.
   * ?live=0 / ?live=1 overrides it (live.ts liveOn).
   */
  liveLight?: boolean;
  /**
   * Loaded areas outside their need range are drawn in full in place of their stand-ins (lib/sect/far.ts,
   * scene.tsx World): High only, and only where the page holds every area (TierOptions.holdsAll;
   * absent: false). The ladder's first step down, before resolution and for a tier the visitor picked
   * too; it does not climb back (upgradeQuality).
   */
  farFull?: boolean;
}

export interface TierOptions {
  /** A touch screen (phones and tablets): sharper pixels, lighter textures. */
  coarse?: boolean;
  /** Safari on a Mac (isAppleGpu): Medium starts at up to 1.5x there too. */
  appleGpu?: boolean;
  /**
   * The page holds every area (streaming.ts STREAM_BUDGETS.everything, before the ladder's strike;
   * ?far= overrides it, far.ts farFullOn): High then draws far areas in full (Quality.farFull).
   */
  holdsAll?: boolean;
}

/**
 * Touch screens start at up to 1.5x: at 1x a 3x phone shows a third of its resolution and every
 * edge stairs (the ladder steps back to 1x when frames run long). The mid tier there also takes the
 * 2048 px textures: about 180 MB of 4K atlases per area is too much for a tablet's shared memory.
 * Safari on a Mac lands on Medium (it names every GPU "Apple GPU"), and at 1x a Retina screen would
 * show a quarter of its pixels with no MSAA, so Medium starts at 1.5x there as well. High draws the
 * far areas in full where the page holds them all (`holdsAll`, Quality.farFull); Medium and Low never do.
 */
export function tierQuality(tier: Tier, devicePixelRatio = 1, opts: TierOptions = {}): Quality {
  const coarse = opts.coarse === true;
  if (tier === "low") return { maxDpr: coarse ? 1.5 : 1, msaa: 0, bloom: false, post: false, lowTextures: true, maxFps: 0, vegShells: false, liveLight: LIVE_LOOK.on.low };
  if (tier === "mid") return { maxDpr: coarse || opts.appleGpu ? 1.5 : 1, msaa: 0, bloom: true, post: true, lowTextures: coarse, maxFps: 0, vegShells: false, liveLight: LIVE_LOOK.on.mid };
  // Above 1x the extra pixels already smooth edges, so 2 samples do: 4x MSAA at 1.25x (a 1440p
  // screen at 125 % scaling) cost up to about 1 ms of GPU a frame, a third of a 360 Hz frame.
  // Never 0 here: tree cards need a multisampled buffer for alpha to coverage (setCardCoverage).
  const dpr = Math.min(Math.max(devicePixelRatio || 1, 1), 1.5);
  return { maxDpr: 1.5, msaa: dpr >= 1.25 ? 2 : 4, bloom: true, post: true, lowTextures: false, maxFps: 0, vegShells: true, liveLight: LIVE_LOOK.on.high, farFull: opts.holdsAll === true };
}

/**
 * The ladder's last resolution step: the canvas renders at 3/4 of the CSS pixels and the browser
 * scales it up. On a weak integrated GPU at the gate, 720p instead of 1080p cut the frame from 43
 * to 26 ms; that is worth more than any other step left at that point.
 */
export const RENDER_SCALE_MIN = 0.75;

/**
 * Canvas DPR for a quality on a screen: never above the screen's own ratio, never below 1 (except
 * the ladder's render scale, RENDER_SCALE_MIN).
 */
export function effectiveDpr(q: Quality, devicePixelRatio: number): number {
  if (q.maxDpr < 1) return q.maxDpr;
  return Math.max(1, Math.min(q.maxDpr, devicePixelRatio || 1));
}

/** The render-rate cap the ladder's last step sets. */
export const CAPPED_FPS = 30;

/**
 * A render-rate cap does nothing on a screen that shows no more frames than that anyway (a 30 Hz
 * cap: an iPhone in Low Power Mode, a 30 Hz screen). `cadenceMs` is the screen's frame interval,
 * null while it is not known yet.
 */
export function capIsMoot(maxFps: number, cadenceMs: number | null): boolean {
  return maxFps > 0 && cadenceMs !== null && cadenceMs >= 1000 / maxFps - 2;
}

export interface DegradeOptions {
  /**
   * The visitor picked the tier: only the far areas' full draw (farFull) and resolution step down
   * (to the render scale), never live light, the crown shells, MSAA, bloom or the render rate, so
   * what they chose still looks like it.
   */
  keepLook?: boolean;
  /** The screen's frame interval (FrameLadder.cadenceMs): no render-rate cap where it is moot. */
  cadenceMs?: number | null;
}

/**
 * One step down the quality ladder: the far areas back to their stand-ins first (farFull), then
 * resolution (to 1x), then live light off (liveLight), then the crown shells off (vegShells), then
 * MSAA, then bloom, then the render scale (RENDER_SCALE_MIN), then the other areas as their
 * stand-ins (standIns), then the render rate (30 fps while moving). Returns null at the bottom.
 *
 * The trees are never a step. Until 2026-11-20 one came after the stand-ins that stopped drawing
 * the tree cards: it saved about a fifth of the triangles left by then and a tenth of the draw
 * calls, took every far forest with it, and bared the ground under them, which the bake leaves
 * nearly black. The owner saw it as black holes in the mist (docs/sect/render-probe.md).
 *
 * The far areas go first: drawn in full they cost the most
 * (at the gate 550 to 1,077 draw calls, 8.9 M to 22 M triangles), and without them the page draws
 * what it drew before they came. Live light and the shells go before MSAA: live light costs the
 * most after them, and without both, High draws what Medium draws (the bake, the baked cards)
 * before it gets worse than Medium. A tier the visitor picked (`keepLook`) only loses the far areas'
 * full draw and resolution. Textures never change at runtime (that would need a reload).
 */
export function degradeQuality(q: Quality, devicePixelRatio: number, opts: DegradeOptions = {}): Quality | null {
  if (q.farFull) return { ...q, farFull: false };
  const d = effectiveDpr(q, devicePixelRatio);
  if (d > 1) return { ...q, maxDpr: Math.max(1, d - 0.25) };
  if (!opts.keepLook) {
    if (q.liveLight) return { ...q, liveLight: false };
    if (q.vegShells) return { ...q, vegShells: false };
    if (q.msaa > 0) return { ...q, msaa: q.msaa > 2 ? 2 : 0 };
    if (q.bloom) return { ...q, bloom: false };
  }
  if (d > RENDER_SCALE_MIN) return { ...q, maxDpr: RENDER_SCALE_MIN };
  if (opts.keepLook) return null;
  if (!q.standIns) return { ...q, standIns: true };
  if ((q.maxFps === 0 || q.maxFps > CAPPED_FPS) && !capIsMoot(CAPPED_FPS, opts.cadenceMs ?? null)) return { ...q, maxFps: CAPPED_FPS };
  return null;
}

/**
 * One step back up toward the tier's own quality (`top`) once frames have room again, in the
 * reverse order of the steps down: the render-rate cap off, the other areas back, the render
 * scale back to 1x, bloom, MSAA (to 2 samples, then the tier's own), the crown
 * shells, live light, and last the resolution above 1x, 0.25 at a time. A feature comes back only
 * when `top` has it. Null when there is nothing to climb.
 *
 * The far areas' full draw (farFull) never comes back, whatever `top` says: each far area would
 * swap from its stand-in to its full meshes again (a long frame each, and the step down after that
 * swaps them all back), so a page view gets one try.
 */
export function upgradeQuality(q: Quality, top: Quality, devicePixelRatio: number): Quality | null {
  if (q.maxFps > 0 && q.maxFps !== top.maxFps) return { ...q, maxFps: top.maxFps };
  if (q.standIns && !top.standIns) return { ...q, standIns: false };
  const d = effectiveDpr(q, devicePixelRatio);
  const t = effectiveDpr(top, devicePixelRatio);
  if (d < 1 && t >= 1) return { ...q, maxDpr: 1 };
  if (!q.bloom && top.bloom) return { ...q, bloom: true };
  if (q.msaa < top.msaa) return { ...q, msaa: q.msaa === 0 ? Math.min(2, top.msaa) : top.msaa };
  if (!q.vegShells && top.vegShells) return { ...q, vegShells: true };
  if (!q.liveLight && top.liveLight) return { ...q, liveLight: true };
  if (d >= t - 1e-6) return null;
  return { ...q, maxDpr: Math.min(t, d + 0.25) };
}

/**
 * The cost the ladder assumes for a climb that adds work rather than pixels (the other areas,
 * bloom, MSAA, the crown shells, live light): the frame must be predicted to fit with this
 * much more. The margin is the ladder's hysteresis there (a step comes back only with clear room,
 * not at the edge where it was dropped); a climb that still drops frames is undone and blocked for
 * a while (FrameLadder).
 */
export const FEATURE_CLIMB_COST = 1.3;

/**
 * How much more one frame costs after a climb, for the ladder's headroom test: the pixel count's
 * ratio for a resolution step, FEATURE_CLIMB_COST for one that turns something back on, 1 for the
 * render-rate cap (it leaves each frame as it was). Null when there is no step up.
 */
export function climbCost(q: Quality, top: Quality, devicePixelRatio: number): number | null {
  const up = upgradeQuality(q, top, devicePixelRatio);
  if (!up) return null;
  if (up.maxFps !== q.maxFps) return 1;
  const r = effectiveDpr(up, devicePixelRatio) / effectiveDpr(q, devicePixelRatio);
  return Math.abs(r - 1) > 1e-6 ? r * r : FEATURE_CLIMB_COST;
}

/**
 * The next climb turns MSAA or bloom back on: that rebuilds the postprocessing pipeline (new
 * buffers, programs compiled), which stalls the frame it lands in, so the canvas waits for the
 * camera to rest before it takes it (scene.tsx Driver).
 */
export function climbRebuildsPipeline(q: Quality, top: Quality, devicePixelRatio: number): boolean {
  const up = upgradeQuality(q, top, devicePixelRatio);
  return up !== null && (up.msaa !== q.msaa || up.bloom !== q.bloom);
}

/**
 * How many times the ladder may turn live light off before it stops climbing it back for the visit
 * (ladderCeiling). Live light only costs once the camera rests at a stop with live maps and they
 * have loaded. Between stops nothing is lit live, so frames have room and the ladder climbs it back;
 * the next stop is usually more than LADDER.probeMs away, so the watch on that climb ends clean.
 * There the maps load, upload and fade in, frames run long, and live light goes off again as an
 * ordinary step with no backoff. Unchecked, that repeats at every stop, each time a full live start
 * and a visible pop. So it gets one more try, then stays off.
 */
export const LIVE_LIGHT_TRIES = 2;

/**
 * The quality the ladder climbs back to: the tier's own (`top`), less live light once the ladder has
 * turned it off LIVE_LIGHT_TRIES times (`liveOffs`). Otherwise `top` itself, the same object.
 */
export function ladderCeiling(top: Quality, liveOffs: number): Quality {
  return liveOffs >= LIVE_LIGHT_TRIES && top.liveLight ? { ...top, liveLight: false } : top;
}

/**
 * How a running page moves from one tier to another. "live": same textures and same render
 * pipeline (desktop Medium and High), so only the renderer's settings change. "restart": the
 * texture set differs (a new download), or postprocessing turns on or off (the canvas's antialias
 * is fixed when its context is made, and the low tier's world has no detail texture).
 */
export function tierChange(from: Tier, to: Tier, devicePixelRatio: number, coarse: boolean): "none" | "live" | "restart" {
  if (from === to) return "none";
  const a = tierQuality(from, devicePixelRatio, { coarse });
  const b = tierQuality(to, devicePixelRatio, { coarse });
  return a.lowTextures === b.lowTextures && a.post === b.post ? "live" : "restart";
}
