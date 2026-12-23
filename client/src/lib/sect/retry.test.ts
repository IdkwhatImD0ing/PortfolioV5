import { describe, expect, it, vi } from "vitest";
import { FILE_RETRY_MS, withRetries } from "./retry";

describe("withRetries", () => {
  it("tries a file the page cannot start without twice more, after 1 s and 3 s", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      let tries = 0;
      const got = withRetries(async () => {
        tries++;
        if (tries < 3) throw new Error("HTTP 503");
        return "ok";
      }, FILE_RETRY_MS);
      await vi.advanceTimersByTimeAsync(999);
      expect(tries).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(tries).toBe(2);
      await vi.advanceTimersByTimeAsync(3000);
      await expect(got).resolves.toBe("ok");
      expect(tries).toBe(3);
      // A third failure is thrown.
      const never = withRetries(async () => Promise.reject(new Error("gone")), FILE_RETRY_MS);
      const caught = expect(never).rejects.toThrow("gone");
      await vi.advanceTimersByTimeAsync(4000);
      await caught;
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("stops at once when the load is cancelled", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const ac = new AbortController();
      let tries = 0;
      const p = withRetries(
        async () => {
          tries++;
          throw new Error("offline");
        },
        [60_000],
        ac.signal,
      );
      await Promise.resolve();
      ac.abort();
      await expect(p).rejects.toBeDefined();
      expect(tries).toBe(1);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
