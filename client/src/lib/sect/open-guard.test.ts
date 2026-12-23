import { describe, expect, it } from "vitest";
import { OPEN_GUARD_MS, pressedTooSoon } from "./open-guard";

describe("presses just after something opened", () => {
  it("holds back a pointer for a moment, never a key", () => {
    expect(pressedTooSoon(1, 1000, 1150)).toBe(true);
    expect(pressedTooSoon(2, 1000, 1000 + OPEN_GUARD_MS - 1)).toBe(true);
    expect(pressedTooSoon(1, 1000, 1000 + OPEN_GUARD_MS)).toBe(false);
    expect(pressedTooSoon(0, 1000, 1001)).toBe(false);
  });
});
