import { LoadingManager } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkerBitmapLoader } from "./bitmap-decode";
import { LiveMapCache } from "./live-map-cache";

/** Lets every settled promise run its callbacks. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

class FakeBitmap {
  closed = false;
  close() {
    this.closed = true;
  }
}

/** A fetch that answers when told to and stops on its signal, as the browser's does. */
function fakeFetch() {
  const calls: { init: RequestInit; answer: () => void; fail: (e: unknown) => void }[] = [];
  const fn = (_url: string, init: RequestInit) =>
    new Promise<{ blob: () => Promise<Blob> }>((resolve, reject) => {
      calls.push({ init, answer: () => resolve({ blob: async () => new Blob(["webp"]) }), fail: reject });
      const signal = init.signal;
      if (!signal) return;
      if (signal.aborted) reject(signal.reason);
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  return { calls, fn };
}

/** createImageBitmap (under node there is no Worker, so the decode runs here): each waits until told. */
function fakeDecode() {
  const jobs: (() => FakeBitmap)[] = [];
  const fn = () =>
    new Promise<FakeBitmap>((resolve) => {
      jobs.push(() => {
        const b = new FakeBitmap();
        resolve(b);
        return b;
      });
    });
  return { jobs, fn };
}

let net: ReturnType<typeof fakeFetch>;
let decode: ReturnType<typeof fakeDecode>;

beforeEach(() => {
  net = fakeFetch();
  decode = fakeDecode();
  vi.stubGlobal("fetch", net.fn);
  vi.stubGlobal("createImageBitmap", decode.fn);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Starts one load; `out` collects what the loader hands back. */
function load(signal?: AbortSignal, files: LiveMapCache | null = null, url = "a.webp") {
  const manager = new LoadingManager();
  const calls = { start: vi.spyOn(manager, "itemStart"), end: vi.spyOn(manager, "itemEnd"), error: vi.spyOn(manager, "itemError") };
  const loader = new WorkerBitmapLoader(manager);
  loader.liveMaps = files;
  if (signal) loader.signal = signal;
  const out = { bitmap: null as unknown, error: null as unknown, fetched: [] as string[] };
  loader.onFetched = (u) => out.fetched.push(u);
  loader.load(
    url,
    (b) => {
      out.bitmap = b;
    },
    undefined,
    (e) => {
      out.error = e;
    },
  );
  return { loader, calls, out };
}

describe("WorkerBitmapLoader", () => {
  it("loads as before with no signal: three's own signal on the fetch, the bitmap handed over", async () => {
    const { loader, calls, out } = load();
    expect(net.calls[0].init.signal).toBe((loader as unknown as { _abortController: AbortController })._abortController.signal);
    net.calls[0].answer();
    await flush();
    expect(out.fetched).toEqual(["a.webp"]);
    const bitmap = decode.jobs[0]();
    await flush();
    expect(out.bitmap).toBe(bitmap);
    expect(out.error).toBeNull();
    expect(calls.start).toHaveBeenCalledTimes(1);
    expect(calls.end).toHaveBeenCalledTimes(1);
    expect(calls.error).not.toHaveBeenCalled();
  });

  it("stops the fetch when cancelled while downloading, with an AbortError", async () => {
    const stop = new AbortController();
    const { calls, out } = load(stop.signal);
    stop.abort();
    await flush();
    expect((out.error as Error).name).toBe("AbortError");
    expect(out.bitmap).toBeNull();
    expect(out.fetched).toEqual([]);
    expect(decode.jobs).toHaveLength(0);
    expect(calls.error).toHaveBeenCalledTimes(1);
    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it("does not decode a file cancelled once its bytes are here", async () => {
    const stop = new AbortController();
    const { out } = load(stop.signal);
    net.calls[0].answer();
    stop.abort();
    await flush();
    expect(out.fetched).toEqual(["a.webp"]);
    expect(decode.jobs).toHaveLength(0);
    expect((out.error as Error).name).toBe("AbortError");
  });

  it("closes a bitmap whose decode ends after the cancel", async () => {
    const stop = new AbortController();
    const { calls, out } = load(stop.signal);
    net.calls[0].answer();
    await flush();
    expect(decode.jobs).toHaveLength(1);
    stop.abort();
    const bitmap = decode.jobs[0]();
    await flush();
    expect(bitmap.closed).toBe(true);
    expect(out.bitmap).toBeNull();
    expect((out.error as Error).name).toBe("AbortError");
    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it("reports a failure that is not a cancel as itself", async () => {
    const stop = new AbortController();
    const { out } = load(stop.signal);
    const offline = new TypeError("Failed to fetch");
    net.calls[0].fail(offline);
    await flush();
    expect(out.error).toBe(offline);
  });

  it("leaves a bitmap already handed over alone when cancelled later", async () => {
    const stop = new AbortController();
    const { out } = load(stop.signal);
    net.calls[0].answer();
    await flush();
    const bitmap = decode.jobs[0]();
    await flush();
    stop.abort();
    await flush();
    expect(out.bitmap).toBe(bitmap);
    expect(bitmap.closed).toBe(false);
    expect(out.error).toBeNull();
  });
});

describe("live map reuse", () => {
  const url = "/sect/full/live/gate/gate_A0_albedo.webp?v=a1";
  const response = () => new Response(new Blob(["webp"], { type: "image/webp" }), {
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });

  it("decodes the original file again, gives the new owner its own bitmap and accounts for both loads", async () => {
    const files = new LiveMapCache();
    const fetch = vi.fn(async () => response());
    vi.stubGlobal("fetch", fetch);
    const decode = vi.fn<(source: Blob) => Promise<FakeBitmap>>(async () => new FakeBitmap());
    vi.stubGlobal("createImageBitmap", decode);
    const first = load(undefined, files, url);
    await flush();
    (first.out.bitmap as FakeBitmap).close();
    const next = load(undefined, files, url);
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(decode.mock.calls[1][0]).toBe(decode.mock.calls[0][0]);
    expect((next.out.bitmap as FakeBitmap).closed).toBe(false);
    for (const { calls, out } of [first, next]) {
      expect(calls.start).toHaveBeenCalledExactlyOnceWith(url);
      expect(calls.end).toHaveBeenCalledExactlyOnceWith(url);
      expect(calls.error).not.toHaveBeenCalled();
      expect(out.fetched).toEqual([url]);
    }
  });

  it("allows cancellation before or during a cache hit without losing the compressed bytes", async () => {
    const files = new LiveMapCache();
    files.remember(url, await response().blob(), response());
    const before = new AbortController();
    const early = load(before.signal, files, url);
    before.abort();
    await flush();
    expect(decode.jobs).toHaveLength(0);
    const during = new AbortController();
    const late = load(during.signal, files, url);
    await flush();
    during.abort();
    const cancelled = decode.jobs[0]();
    await flush();
    expect(cancelled.closed).toBe(true);
    for (const { out, calls } of [early, late]) {
      expect(out.bitmap).toBeNull();
      expect(out.error).toMatchObject({ name: "AbortError" });
      expect(calls.error).toHaveBeenCalledExactlyOnceWith(url);
      expect(calls.end).toHaveBeenCalledExactlyOnceWith(url);
    }
    expect(net.calls).toHaveLength(0);
    expect(files.bytes).toBe(4);
  });

  it("keeps simultaneous decodes independent and never retains a cancelled result", async () => {
    const files = new LiveMapCache();
    vi.stubGlobal("fetch", async () => response());
    const stop = new AbortController();
    const cancelled = load(stop.signal, files, url);
    const live = load(undefined, files, url);
    await flush();
    expect(files.bytes).toBe(0);
    stop.abort();
    const dropped = decode.jobs[0]();
    await flush();
    expect(dropped.closed).toBe(true);
    expect(cancelled.out.error).toMatchObject({ name: "AbortError" });
    expect(files.bytes).toBe(0);
    const retained = decode.jobs[1]();
    await flush();
    expect(live.out.bitmap).toBe(retained);
    expect(files.bytes).toBe(4);
  });

  it("never retains a failed first decode and evicts a failed cache read so the next load can retry", async () => {
    const files = new LiveMapCache();
    const fetch = vi.fn(async () => response());
    vi.stubGlobal("fetch", fetch);
    const invalid = new Error("bad map");
    const decode = vi.fn(async () => new FakeBitmap()).mockRejectedValueOnce(invalid);
    vi.stubGlobal("createImageBitmap", decode);
    const bad = load(undefined, files, url);
    await flush();
    expect(bad.out.error).toBe(invalid);
    expect(files.bytes).toBe(0);
    load(undefined, files, url);
    await flush();
    expect(files.bytes).toBe(4);
    decode.mockRejectedValueOnce(invalid);
    const failedRead = load(undefined, files, url);
    await flush();
    expect(failedRead.out.error).toBe(invalid);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(files.bytes).toBe(0);
    const recovered = load(undefined, files, url);
    await flush();
    expect(recovered.out.bitmap).toBeInstanceOf(FakeBitmap);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(files.bytes).toBe(4);
  });
});
