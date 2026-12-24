import { describe, expect, it } from "vitest";
import { LIGHTING } from "../wgsl/light";
import { LEAN, SHADE } from "./lighting";

describe("the lean light for phones", () => {
  it("finds every count it lowers, once: a rewritten shader needs its line in LEAN rewritten too", () => {
    for (const [from] of LEAN.shade) expect(SHADE.split(from), from).toHaveLength(2);
    for (const [from] of LEAN.light) expect(LIGHTING.split(from), from).toHaveLength(2);
  });
});
