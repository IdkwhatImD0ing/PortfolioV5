/**
 * On the way back down, the browser's HTTP cache can still have the latest maps but
 * lose the first ones behind the rest of the flight. Keep the first successfully
 * decoded WebPs that fit, in their compressed form. The first seven stops total
 * 59.09 MB. Replacing the oldest entries here would lose those same maps again.
 *
 * Each read still gets its own decode and GPU upload. No in-flight promise, decoded
 * bitmap, texture, or response survives in this cache.
 */
const RETURN_BYTES = 57 * 1024 * 1024;
const VERSIONED_MAP = /^\/sect\/full\/live\/[\w-]+\/[\w.-]+\.webp\?v=[0-9a-zA-Z]+$/;

/** Use only on a High desktop with positively identified RAM to spare. */
export function liveMapCacheFor(high: boolean): LiveMapCache | null {
  if (!high || typeof window === "undefined" || typeof createImageBitmap !== "function") return null;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if ((nav.deviceMemory ?? 0) < 16 || nav.maxTouchPoints > 0 || !window.matchMedia("(pointer: fine)").matches) return null;
  return new LiveMapCache();
}

export class LiveMapCache {
  private readonly files = new Map<string, Blob>();
  private used = 0;
  private limit: number;

  constructor(limit = RETURN_BYTES) {
    this.limit = limit;
  }

  get bytes(): number {
    return this.used;
  }

  get(url: string): Blob | undefined {
    return this.files.get(url);
  }

  /** Two loads can finish independently. The first good result owns the entry. */
  remember(url: string, blob: Blob, response: Response): void {
    if (!blob.size || this.used + blob.size > this.limit || this.files.has(url)) return;
    if (!VERSIONED_MAP.test(url) || response.status !== 200 || response.redirected || blob.type !== "image/webp") return;
    const policy = response.headers.get("cache-control") ?? "";
    if (!/\bpublic\b/i.test(policy) || !/\bimmutable\b/i.test(policy) || /\b(private|no-store|no-cache)\b/i.test(policy)) return;
    this.files.set(url, blob);
    this.used += blob.size;
  }

  /** A failed decode evicts only the exact file it read, even during a retry. */
  forget(url: string, blob: Blob): void {
    if (this.files.get(url) !== blob) return;
    this.files.delete(url);
    this.used -= blob.size;
  }

  dispose(): void {
    this.limit = 0;
    this.files.clear();
    this.used = 0;
  }
}
