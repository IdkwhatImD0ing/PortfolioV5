import { afterEach, describe, expect, it, vi } from "vitest";
import { liveMapFile } from "@/lib/sect/live";
import { fetchUrl } from "@/lib/sect/parse";
import { LiveMapCache, liveMapCacheFor } from "./live-map-cache";

const file = liveMapFile("gate", "gate_A0_ambient.webp");
const key = (revision: string) => fetchUrl("/sect/full", file, { [file]: revision });
const url = key("341ece27");
const policy = "public, max-age=31536000, immutable";
const response = (control = policy, status = 200) => new Response(null, { headers: { "Cache-Control": control }, status });
const image = (payload = "webp") => new Blob([payload], { type: "image/webp" });

afterEach(() => vi.unstubAllGlobals());

describe("live map memory budget", () => {
  function device(deviceMemory?: number, maxTouchPoints = 0, fine = true) {
    vi.stubGlobal("window", { matchMedia: (query: string) => ({ matches: query === "(pointer: fine)" && fine }) });
    vi.stubGlobal("navigator", { deviceMemory, maxTouchPoints, hardwareConcurrency: 32 });
    vi.stubGlobal("createImageBitmap", vi.fn());
  }

  it("requires High and at least 16 GB of reported memory", () => {
    device(16);
    expect(liveMapCacheFor(true)).toBeInstanceOf(LiveMapCache);
    expect(liveMapCacheFor(false)).toBeNull();
    device(8);
    expect(liveMapCacheFor(true)).toBeNull();
    device();
    expect(liveMapCacheFor(true)).toBeNull();
  });

  it("keeps touch, non-fine pointers and the ImageLoader fallback out", () => {
    device(32, 1);
    expect(liveMapCacheFor(true)).toBeNull();
    device(32, 0, false);
    expect(liveMapCacheFor(true)).toBeNull();
    device(32);
    vi.stubGlobal("createImageBitmap", undefined);
    expect(liveMapCacheFor(true)).toBeNull();
  });
});

describe("compressed live map files", () => {
  it("keeps the first files within the byte cap, including distinct revisions of a map", () => {
    const cache = new LiveMapCache(8);
    const first = image();
    const next = image();
    cache.remember(url, first, response());
    cache.remember(url, image(), response());
    cache.remember(key("2"), image("oversized"), response());
    expect(cache.bytes).toBe(4);
    cache.remember(key("2"), next, response());
    cache.remember(key("3"), image(), response());
    expect(cache.bytes).toBe(8);
    expect(cache.get(url)).toBe(first);
    expect(cache.get(key("2"))).toBe(next);
    expect(cache.get(key("3"))).toBeUndefined();
  });

  it("requires a versioned URL under the same site's live map folder", () => {
    const cache = new LiveMapCache();
    for (const other of [fetchUrl("/sect/full", file), key(""), url + "&extra=1", "https://example.org" + url, url.replace("/live/", "/fx/")]) {
      cache.remember(other, image(), response());
    }
    expect(cache.bytes).toBe(0);
  });

  it("excludes uncacheable responses, partial files, redirects, wrong types and empty bytes", () => {
    const cache = new LiveMapCache();
    for (const control of ["", "public", "immutable", policy + ", private", policy + ", no-store", policy + ", no-cache"]) {
      cache.remember(url, image(), response(control));
    }
    for (const status of [206, 404, 503]) cache.remember(url, image(), response(policy, status));
    cache.remember(url, image(), Object.defineProperty(response(), "redirected", { value: true }));
    cache.remember(url, new Blob(["error"], { type: "text/html" }), response());
    cache.remember(url, image(""), response());
    expect(cache.bytes).toBe(0);
  });

  it("lets a failed read give back space without evicting a concurrent replacement", () => {
    const cache = new LiveMapCache(4);
    const first = image();
    const retry = image();
    cache.remember(url, first, response());
    cache.forget(url, first);
    expect(cache.bytes).toBe(0);
    cache.remember(url, retry, response());
    cache.forget(url, first);
    expect(cache.get(url)).toBe(retry);
    expect(cache.bytes).toBe(4);
  });

  it("releases the canvas's files and ignores late decodes after a downgrade or unmount", () => {
    const cache = new LiveMapCache();
    cache.remember(url, image(), response());
    cache.dispose();
    cache.dispose();
    cache.remember(url, image(), response());
    expect(cache.get(url)).toBeUndefined();
    expect(cache.bytes).toBe(0);
  });
});
