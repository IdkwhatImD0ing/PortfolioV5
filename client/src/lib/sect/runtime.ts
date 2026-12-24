/**
 * Small runtime helpers for the sect page: frame-rate independent damping, URL parameters, the device
 * probe's tier and the visitor's own pick of it (stored). Pure functions with plain inputs, so they are
 * unit-testable. Both scenes and the loading screen use this file, so it imports nothing: the old
 * scene's quality ladder lives in quality.ts, the judge both scenes' ladders ask in frame-ladder.ts.
 */

/** Exponential damping toward target; frame-rate independent. dt is clamped to 0.1 s. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  const step = Math.min(Math.max(dt, 0), 0.1);
  if (lambda <= 0) return current;
  const next = current + (target - current) * (1 - Math.exp(-lambda * step));
  return Math.abs(target - next) < 1e-4 ? target : next;
}

export interface SectParams {
  /** Blender frame to jump to (?frame=N), or null. */
  frame: number | null;
  debug: boolean;
  flyer: boolean;
  /** ?ui=0 hides the overlays (for screenshot comparisons with the Blender renders). */
  ui: boolean;
  /** ?tier=low|mid|high forces a quality tier (testing: the picker hides and nothing is stored). */
  tier: Tier | null;
  /**
   * ?set=<name> loads public/sect/<name>/manifest.json (default "full"; "proto" is the first test).
   * Development only: a production build always loads "full".
   */
  set: string;
  /** ?open=<hotspot id> opens that item's reader once the page is ready, or null. */
  open: string | null;
  /**
   * ?look=<id> shows the scene in one of the looks (lib/sect/looks.ts). Development only: a
   * production build never has it. Absent (not null) when there is none.
   */
  look?: LookId;
  /**
   * The look by time of day in Pacific time (lib/sect/day-look.ts). Development only: ?look=auto
   * follows the clock at page load, ?time=HH:MM (24 hour, Pacific) shows that time today and
   * ?date=YYYY-MM-DD another day. Absent when none is given, and when ?look=<id> forces a look.
   */
  day?: DayOptions;
  /**
   * ?look=journey (true) forces the journey (lib/sect/journey.ts: the day along the flight) and
   * ?look=dusk (false) today's dusk with no journey. Development only. Absent when neither is given.
   */
  journey?: boolean;
}

/** ?look=journey: true; ?look=dusk: false; anything else: null. */
export function parseJourneyParam(v: string | null): boolean | null {
  const s = (v ?? "").trim().toLowerCase();
  return s === "journey" ? true : s === "dusk" ? false : null;
}

/** The looks ?look= can pick (lib/sect/looks.ts LOOKS says what each one changes). */
export const LOOK_IDS = ["gold", "moon", "ink", "day"] as const;

export type LookId = (typeof LOOK_IDS)[number];

/** ?look=<id>: one of LOOK_IDS (case and spaces ignored), else null. */
export function parseLookParam(v: string | null): LookId | null {
  const s = (v ?? "").trim().toLowerCase();
  return (LOOK_IDS as readonly string[]).includes(s) ? (s as LookId) : null;
}

/** A calendar date (month 1 to 12). */
export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

/** What the time-of-day look shows instead of the clock (each absent: the clock's own). */
export interface DayOptions {
  /** Minutes since midnight, Pacific time. */
  time?: number;
  /** The day (its sunrise and sunset). */
  date?: CivilDate;
}

/** ?time=HH:MM, 24 hour (00:00 to 23:59), as minutes since midnight; else null. */
export function parseTimeParam(v: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((v ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** ?date=YYYY-MM-DD, a date that exists; else null. */
export function parseDateParam(v: string | null): CivilDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((v ?? "").trim());
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(year, month - 1, day));
  return t.getUTCFullYear() === year && t.getUTCMonth() === month - 1 && t.getUTCDate() === day ? { year, month, day } : null;
}

/** ?look=auto, ?time= and ?date= as DayOptions, or null when none of them is there. */
function parseDayParams(q: URLSearchParams): DayOptions | null {
  const auto = (q.get("look") ?? "").trim().toLowerCase() === "auto";
  const time = parseTimeParam(q.get("time"));
  const date = parseDateParam(q.get("date"));
  if (!auto && time === null && date === null) return null;
  return { ...(time !== null ? { time } : {}), ...(date ? { date } : {}) };
}

/**
 * The loading screen waits for the visitor's "Enter" once the scene is ready, so the
 * graphics and sound can be set first. The screenshot views (?ui=0, ?frame=N) open at once: the
 * tools that capture them wait for body[data-sect-ready] and press nothing.
 */
export function waitsForEnter(p: Pick<SectParams, "ui" | "frame">): boolean {
  return p.ui && p.frame === null;
}

function flag(v: string | null): boolean {
  return v !== null && v !== "0" && v.toLowerCase() !== "false";
}

/**
 * high: discrete or Apple-silicon GPUs on a desktop (bloom, MSAA, up to 1.5x resolution).
 * mid: integrated laptop GPUs and strong tablets (bloom, no MSAA, 1x resolution).
 * low: phones, small devices and software renderers (no postprocessing, 1x, 2048 px textures).
 */
export type Tier = "high" | "mid" | "low";

const TIERS: readonly string[] = ["high", "mid", "low"];

/** Asset folder names under public/sect/ (lower-case letters, digits and dashes only). */
export function assetSet(v: string | null): string {
  const s = (v ?? "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,31}$/.test(s) ? s : "full";
}

/**
 * Where an asset set's files live: /sect/<set> on this site, or under NEXT_PUBLIC_SECT_ASSET_BASE
 * (a CDN or storage bucket; the GLBs need not ship with the site).
 */
export function sectAssetBase(set: string, base?: string | null): string {
  const root = (base ?? "").trim().replace(/\/+$/, "");
  return `${root || "/sect"}/${set}`;
}

function openParam(v: string | null): string | null {
  const s = (v ?? "").trim();
  return s.length > 0 && s.length <= 80 && /^[\w:.-]+$/.test(s) ? s : null;
}

/**
 * The page's URL options. `dev` allows ?set=, ?look=, ?time= and ?date= (a production build ignores
 * them, so the test sets and the looks are neither loaded nor reachable there).
 */
export function parseSectParams(search: string, dev = process.env.NODE_ENV !== "production"): SectParams {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const raw = q.get("frame");
  const n = raw !== null && raw.trim() !== "" ? Number(raw) : NaN;
  const t = q.get("tier");
  const look = dev ? parseLookParam(q.get("look")) : null;
  // A forced look wins over the clock.
  const day = dev && !look ? parseDayParams(q) : null;
  const journey = dev && !look && !day ? parseJourneyParam(q.get("look")) : null;
  return {
    frame: Number.isFinite(n) ? n : null,
    debug: flag(q.get("debug")),
    flyer: flag(q.get("flyer")),
    ui: q.get("ui") === null || flag(q.get("ui")),
    tier: t !== null && TIERS.includes(t) ? (t as Tier) : null,
    set: dev ? assetSet(q.get("set")) : "full",
    open: openParam(q.get("open")),
    ...(look ? { look } : {}),
    ...(day ? { day } : {}),
    ...(journey !== null ? { journey } : {}),
  };
}

export interface DeviceInfo {
  coarsePointer: boolean;
  /** navigator.deviceMemory in GB, when the browser exposes it (Chrome caps it at 8; Safari hides it). */
  deviceMemory?: number;
  hardwareConcurrency?: number;
  maxTextureSize: number;
  /** UNMASKED_RENDERER_WEBGL (WEBGL_debug_renderer_info), when the browser exposes it. */
  renderer?: string;
}

export type GpuClass = "software" | "mobile" | "integrated" | "discrete" | "unknown";

/**
 * Entry-level and old NVIDIA parts: GeForce MX and GT, the 9x0M laptop chips, Kepler Quadros and
 * the small Maxwell and Pascal ones, NVS. About as fast as an integrated GPU, with 2-4 GB, so they
 * get the integrated class (mid) rather than High, whose stream keeps five areas (and the next one)
 * at full detail: about 1.2 GB of textures at the worst point of the flight.
 */
const ENTRY_NVIDIA = /geforce (mx|gt )|geforce \d{3}mx?\b|quadro (fx|nvs|k\d)|quadro [mp]\d{3}\b|\bnvs \d/;

/** Rough GPU class from the WebGL renderer string (ANGLE wraps it, e.g. "ANGLE (Intel, Intel(R) UHD ...)"). */
export function classifyGpu(renderer: string | undefined): GpuClass {
  const r = (renderer ?? "").toLowerCase();
  if (!r) return "unknown";
  if (/swiftshader|llvmpipe|softpipe|basic render|software/.test(r)) return "software";
  if (/mali|adreno|powervr|xclipse|immortalis|videocore|tegra|apple a\d/.test(r)) return "mobile";
  if (ENTRY_NVIDIA.test(r)) return "integrated";
  if (/nvidia|geforce|quadro|rtx|gtx|radeon rx|radeon pro|arc\(tm\)|intel\(r\) arc|apple m\d/.test(r)) return "discrete";
  if (/intel|uhd|iris|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d|apple gpu/.test(r)) return "integrated";
  return "unknown";
}

/**
 * Safari's renderer name ("Apple GPU": it hides the real one, on a Mac and on an iPhone alike). In
 * Chrome the same Mac says "Apple M1 ..." and gets High.
 */
export function isAppleGpu(renderer: string | undefined): boolean {
  return (renderer ?? "").trim().toLowerCase() === "apple gpu";
}

/**
 * Touch devices start on low unless they look strong (8 GB, 8 cores, a GPU that is not a known
 * phone GPU); integrated laptop GPUs and small machines get mid; other desktops get high.
 */
export function chooseTier(d: DeviceInfo): Tier {
  if (d.maxTextureSize < 4096) return "low";
  const gpu = classifyGpu(d.renderer);
  if (gpu === "software") return "low";
  if (d.coarsePointer) {
    const strong =
      (d.deviceMemory ?? 0) >= 8 && (d.hardwareConcurrency ?? 0) >= 8 && (gpu === "integrated" || gpu === "discrete");
    return strong ? "mid" : "low";
  }
  if (gpu === "integrated" || gpu === "mobile") return "mid";
  const small =
    (d.deviceMemory !== undefined && d.deviceMemory <= 4) || (d.hardwareConcurrency !== undefined && d.hardwareConcurrency <= 4);
  return small ? "mid" : "high";
}

/** The tiers from lowest to highest, in the picker's order. */
export const TIER_ORDER: readonly Tier[] = ["low", "mid", "high"];

/** What the picker calls each tier. */
export const TIER_LABELS: Readonly<Record<Tier, string>> = { low: "Low", mid: "Medium", high: "High" };

/** localStorage key of the visitor's pick. */
export const TIER_KEY = "sect.quality";

export function isTier(v: unknown): v is Tier {
  return typeof v === "string" && TIERS.includes(v);
}

/** The pick stored by an earlier visit, or null (none, junk, or storage blocked). */
export function readTierChoice(storage: Pick<Storage, "getItem"> | null): Tier | null {
  try {
    const v = storage?.getItem(TIER_KEY) ?? null;
    return isTier(v) ? v : null;
  } catch {
    return null;
  }
}

/** Stores the pick; false when storage is blocked (the pick then lasts for this visit only). */
export function writeTierChoice(storage: Pick<Storage, "setItem"> | null, tier: Tier): boolean {
  if (!storage) return false;
  try {
    storage.setItem(TIER_KEY, tier);
    return true;
  } catch {
    return false;
  }
}

/**
 * Where the tier came from: "link" (?tier=, testing: no picker, nothing stored), "choice" (the
 * visitor picked it, now or on an earlier visit) or "auto" (the device probe).
 */
export type TierSource = "link" | "choice" | "auto";

/** ?tier= wins over the visitor's pick, which wins over the probe's. */
export function resolveTier(o: { recommended: Tier; stored: Tier | null; forced: Tier | null }): { tier: Tier; source: TierSource } {
  if (o.forced) return { tier: o.forced, source: "link" };
  if (o.stored) return { tier: o.stored, source: "choice" };
  return { tier: o.recommended, source: "auto" };
}

/** Combined download progress (0..1) from per-file byte counts; unknown totals count as one file each. */
export function combinedProgress(files: readonly { loaded: number; total: number; done: boolean }[]): number {
  if (files.length === 0) return 0;
  let sum = 0;
  for (const f of files) {
    if (f.done) sum += 1;
    else if (f.total > 0) sum += Math.min(f.loaded / f.total, 0.999);
  }
  const byFile = sum / files.length;
  const known = files.every((f) => f.total > 0 || f.done);
  if (!known) return byFile;
  const total = files.reduce((a, f) => a + Math.max(f.total, 1), 0);
  const loaded = files.reduce((a, f) => a + (f.done ? Math.max(f.total, 1) : Math.min(f.loaded, f.total)), 0);
  return Math.min(loaded / total, 1);
}

/**
 * Workers for decoding meshopt-compressed geometry off the main thread: half the logical cores,
 * at least 1 and at most 4 (a chunk loads a handful of files at once; more workers would only
 * hold memory).
 */
export function meshoptWorkerCount(hardwareConcurrency: number | undefined): number {
  const n = Math.floor((hardwareConcurrency || 2) / 2);
  return Math.min(4, Math.max(1, n));
}

/** True when the bytes start with the gzip magic number (1f 8b). */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
