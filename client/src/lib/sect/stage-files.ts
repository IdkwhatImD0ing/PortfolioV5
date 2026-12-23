/**
 * The new scene's downloads. They start with the page's own scripts, before the renderer's code is here:
 * this file knows only names and sizes. Every byte is counted as it arrives, so the loading bar tells the
 * truth, and a finished file is kept as a Blob until the renderer has taken it (its loader reads the
 * blob's address as it would the file's).
 *
 * The first picture's files come first, several at once. The rest wait for the visitor to be in, the shapes the
 * pointer needs among them: until they are here it goes by the hotspots' boxes.
 */
import type { SceneIndex } from "@/stage/scene/types";
import { POSTER } from "./opening";
import { fetchUrl } from "./parse";
import { FILE_RETRY_MS, withRetries } from "./retry";

type Pack = SceneIndex["packs"][number];
type Texture = SceneIndex["textures"][number];
/** A listed file may carry the fingerprint of its bytes: its address then never changes meaning and is cached for a year. */
type Listed = { rev?: string };

/**
 * What arrives without telling how far it is, counted as one piece each: the scene's code (the browser does not
 * report a script's download), and the two files the stage fetches for itself while it is being made (the
 * rock's height map and the moon's face).
 */
export const PIECES = { code: 75_000, stage: 818_000 } as const;
/** Downloads side by side before the first picture. */
const LANES_OPENING = 8;

interface Item {
  file: string;
  url: string;
  bytes: number;
  loaded: number;
  state: "listed" | "waiting" | "loading" | "here" | "failed";
  blob: Promise<Blob> | null;
  begin: (() => void) | null;
}

/** The pack can be seen from this film frame. */
export function covers(p: Pick<Pack, "range">, frame: number): boolean {
  return frame >= p.range[0] && frame <= p.range[1];
}

/** The picture at this film frame cannot do without the pack. */
export function needs(p: Pick<Pack, "range" | "first">, frame: number): boolean {
  if (Array.isArray(p.first)) return frame >= p.first[0] && frame <= p.first[1];
  return p.first !== false && covers(p, frame);
}

/** The packs the first picture at a film frame cannot do without. */
export function openingPacks(index: Pick<SceneIndex, "packs">, frame: number): Pack[] {
  return index.packs.filter((p) => needs(p, frame));
}

const SMALL_SIZE = 1024;

/** The texture as it first comes: its half-size pictures where it has them. They land in the same place. */
export function openingTexture(t: Texture): Texture {
  return t.color1k ? { ...t, color: t.color1k, normal: t.normal1k ?? t.normal, bytes: t.bytes1k ?? t.bytes } : t;
}

/**
 * The scene's index for a tier. Low never goes past the half-size pictures, so it holds them at their own size: a
 * quarter of the memory. And it takes the light copies of the packs, without the detail it never draws. `small` says
 * which of the two this is, or null when the scene has only one size.
 */
export function indexFor(index: SceneIndex, low: boolean): { index: SceneIndex; small: boolean | null } {
  const both = index.textures.some((t) => t.color1k) || index.packs.some((p) => p.low);
  if (!both || !low) return { index, small: both ? false : null };
  const cap = (n: number) => Math.min(n, SMALL_SIZE);
  const textures = index.textures.map((t) => {
    const { name, set, layer, color, normal, bytes } = openingTexture(t);
    return { name, set, layer, color, normal, bytes, ...((t as Listed).rev ? { rev: (t as Listed).rev } : {}) };
  });
  // The other fields (range, first) stay as they are; a pack without a copy comes whole.
  const packs = index.packs.map(({ low: light, ...p }) => ({ ...p, ...light }));
  return { index: { ...index, packs, textures, sizes: { tile: cap(index.sizes.tile), scan: cap(index.sizes.scan), leaf: cap(index.sizes.leaf) } }, small: true };
}

/** What only a wide picture has room for: the island of the first picture, which an upright phone would show cut in half. */
const WIDE_ONLY = /^isle-dawn$/;
/** The index for the window's shape: a tall one leaves out what would stand half in the picture. */
export function forShape(index: SceneIndex, width: number, height: number): SceneIndex {
  return width < height * 0.9 ? { ...index, packs: index.packs.filter((p) => !WIDE_ONLY.test(p.id)) } : index;
}

/** Both pictures of a surface, as the loader asks for them. */
export function textureFiles(t: Texture): string[] {
  return [t.color, t.normal].filter((f) => f.length > 0);
}

export class StageFiles {
  /** performance.now() when the last byte came. */
  lastByte = performance.now();
  private readonly items = new Map<string, Item>();
  private readonly queue: Item[] = [];
  private readonly counted = new Set<Item>();
  private running = 0;
  private lanes = LANES_OPENING;
  private readonly pieces = new Set<keyof typeof PIECES>();
  private openedAt: number | null = null;
  private listener: ((done: number) => void) | null = null;

  constructor(
    readonly base: string,
    readonly index: SceneIndex,
    /** The collision file, listed in the scene's meta.json. */
    readonly collision: { file: string; bytes: number; rev?: string } | null,
    private readonly signal: AbortSignal,
    /** Which size of textures the index has (indexFor). */
    readonly small: boolean | null = null,
  ) {
    for (const p of index.packs) this.list(p.file, p.bytes, (p as Listed).rev);
    for (const t of index.textures) {
      for (const size of [openingTexture(t), t]) {
        const files = textureFiles(size);
        for (const f of files) this.list(f, size.bytes / files.length, (t as Listed).rev);
      }
    }
    if (collision) this.list(collision.file, collision.bytes, collision.rev);
  }

  private list(file: string, bytes: number, rev?: string): void {
    if (this.items.has(file)) return;
    this.items.set(file, { file, url: fetchUrl(this.base, file, rev ? { [file]: rev } : undefined), bytes, loaded: 0, state: "listed", blob: null, begin: null });
  }

  /**
   * Starts everything the first picture at `frame` needs. Again for another frame (the page found that the
   * address leads elsewhere) adds that place's files.
   */
  open(frame: number): void {
    if (this.openedAt === frame) return;
    this.openedAt = frame;
    const first = [
      ...openingPacks(this.index, frame).map((p) => p.file),
      ...this.index.textures.flatMap((t) => textureFiles(openingTexture(t))),
    ];
    for (const f of first) {
      this.counted.add(this.items.get(f)!);
      // A failure is the asker's to handle (the scene asks again); here it only must not go unheard.
      this.get(f).catch(() => {});
    }
    this.tell();
  }

  /** The file's bytes. Downloads it when nobody has asked for it yet, or when the last try failed. */
  get(file: string): Promise<Blob> {
    const it = this.items.get(file);
    if (!it) return Promise.reject(new Error(`${file} is not in the scene's list`));
    if (it.blob && it.state !== "failed") return it.blob;
    it.state = "waiting";
    it.blob = new Promise<void>((resolve) => {
      it.begin = resolve;
    }).then(() => this.download(it));
    this.queue.push(it);
    this.next();
    return it.blob;
  }

  /** The renderer has it: let the memory go. Asked for again, it comes from the browser's cache. */
  release(file: string): void {
    const it = this.items.get(file);
    if (it?.state === "here") {
      it.blob = null;
      it.state = "listed";
    }
  }

  arrived(piece: keyof typeof PIECES): void {
    this.pieces.add(piece);
    this.tell();
  }

  /** Downloads side by side from now on: once the visitor is in, they share the page's thread with the flight. */
  share(lanes: number): void {
    this.lanes = lanes;
    this.next();
  }

  /** Bytes of this file that are here, and that it has. */
  progressOf(file: string): { loaded: number; bytes: number } {
    const it = this.items.get(file);
    return it ? { loaded: it.state === "here" ? it.bytes : Math.min(it.loaded, it.bytes), bytes: it.bytes } : { loaded: 0, bytes: 0 };
  }

  /** Share of the first picture's bytes that are here. 1 only when all of them are. */
  progress(): number {
    let bytes = 0;
    let loaded = 0;
    for (const [name, size] of Object.entries(PIECES) as [keyof typeof PIECES, number][]) {
      bytes += size;
      if (this.pieces.has(name)) loaded += size;
    }
    for (const it of this.counted) {
      bytes += it.bytes;
      // Released to the renderer: it was all here.
      loaded += it.state === "here" || (it.state === "listed" && it.loaded > 0) ? it.bytes : Math.min(it.loaded, it.bytes);
    }
    return this.openedAt === null ? 0 : loaded / bytes;
  }

  onProgress(fn: ((done: number) => void) | null): void {
    this.listener = fn;
    this.tell();
  }

  /** Downloads under way or waiting for a lane. */
  get busy(): number {
    return this.running + this.queue.length;
  }

  private tell(): void {
    this.listener?.(this.progress());
  }

  private next(): void {
    while (this.running < this.lanes && this.queue.length > 0) {
      const it = this.queue.shift()!;
      this.running++;
      it.state = "loading";
      it.begin!();
    }
  }

  private async download(it: Item): Promise<Blob> {
    try {
      const blob = await withRetries(() => this.read(it), FILE_RETRY_MS, this.signal, it.url);
      it.state = "here";
      return blob;
    } catch (e) {
      it.state = "failed";
      throw e;
    } finally {
      this.running--;
      this.next();
      this.tell();
    }
  }

  private async read(it: Item): Promise<Blob> {
    it.loaded = 0;
    const res = await fetch(it.url, { signal: this.signal });
    if (!res.ok) throw new Error(`${it.url}: HTTP ${res.status}`);
    if (!res.body) return res.blob();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      it.loaded += value.length;
      this.lastByte = performance.now();
      this.tell();
    }
    return new Blob(parts);
  }
}

/**
 * About how many MB the flight loads before Enter, from the raw scene.json: what the loading bar counts.
 * That is the half-size pictures of every surface, and on Low (`low`) the light copies of the packs.
 */
export function stageMegabytes(raw: unknown, low: boolean, frame: number = POSTER.startFrame): number | null {
  const s = raw as Parameters<typeof indexFor>[0] | null;
  if (!s || typeof s !== "object" || !Array.isArray(s.packs) || !Array.isArray(s.textures)) return null;
  const sum = (list: readonly { bytes?: number }[]) => list.reduce((a, x) => a + (typeof x.bytes === "number" ? x.bytes : 0), 0);
  const index = low ? indexFor({ ...s, sizes: s.sizes ?? { tile: 0, scan: 0, leaf: 0 } }, true).index : s;
  const bytes = sum(openingPacks(index, frame)) + sum(index.textures.map(openingTexture));
  return bytes > 0 ? Math.max(1, Math.round((bytes + PIECES.code + PIECES.stage) / 1e6)) : null;
}
