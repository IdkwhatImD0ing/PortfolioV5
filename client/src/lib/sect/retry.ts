/** Files the page cannot start without: tried again when a connection drops or a server restarts. */

/** Waits before the second and third try of a file: a dropped connection is usually back within seconds. */
export const FILE_RETRY_MS: readonly number[] = [1000, 3000];

/** Waits `ms`, or rejects as soon as `signal` aborts. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener("abort", stop);
      resolve();
    }
    function stop() {
      clearTimeout(t);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", stop, { once: true });
  });
}

/**
 * Runs `fn`, and again after each wait in `delays` while it fails (not once `signal` has aborted):
 * the last failure is thrown.
 */
export async function withRetries<T>(fn: () => Promise<T>, delays: readonly number[], signal?: AbortSignal, what = "a file"): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (signal?.aborted || i >= delays.length) throw e;
      console.warn(`[sect] ${what} failed; trying again in ${delays[i] / 1000} s`, e);
      await pause(delays[i], signal);
    }
  }
}

/**
 * A JSON file. `revisioned`: the URL carries ?v=<fingerprint> (parse.ts fetchUrl), so the browser may
 * keep it and use it as is; without one the file is checked with the server every time.
 */
export async function fetchJson(url: string, signal?: AbortSignal, revisioned = false): Promise<unknown> {
  return withRetries(
    async () => {
      const res = await fetch(url, revisioned ? { signal } : { cache: "no-cache", signal });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      return res.json();
    },
    FILE_RETRY_MS,
    signal,
    url,
  );
}
