import { describe, expect, it } from "vitest";
import { FORMATION_PERIOD, FORMATION_RUN, FX, fxLamps, RUNS, WETTING, type FxEntry } from "../scene/fx";
import { MATERIALS } from "../scene/materials";
import { FX_CODES, FX_FLOATS, MAX_FX } from "../wgsl/fx";
import { fxBox, fxFade, fxRow } from "./fx";

const fall: FxEntry = { kind: "fall", at: [0, 46, 0], foot: [6, 0, 8], width: 7, frames: [100, 200] };

describe("effects table", () => {
  it("fits on the card, every row the same length and free of holes", () => {
    expect(FX.length).toBeLessThanOrEqual(MAX_FX);
    FX.forEach((e, i) => {
      const row = fxRow(e, i);
      expect(row).toHaveLength(FX_FLOATS);
      expect(row.every(Number.isFinite)).toBe(true);
      expect(row[3]).toBe(FX_CODES[e.kind]);
    });
  });

  it("keeps where a thing starts inside the box it is drawn in", () => {
    for (const e of FX) {
      const { mid, half } = fxBox(e);
      e.at.forEach((v, i) => expect(Math.abs(v - mid[i])).toBeLessThanOrEqual(half[i] + 1e-6));
    }
  });

  it("throws a fall far enough to land on its foot", () => {
    const row = fxRow(fall, 0);
    const [width, drop, leaves, top, ox, oz] = row.slice(12, 18);
    expect([width, drop]).toEqual([7, 46]);
    const time = (top / 9.81) * Math.acosh(Math.exp((9.81 * drop) / top ** 2));
    expect(leaves * time).toBeCloseTo(10, 6);
    expect([ox, oz]).toEqual([0.6, 0.8]);
    // Slowed by the air it takes a little longer than a stone in a vacuum.
    expect(time).toBeGreaterThan(Math.sqrt((2 * drop) / 9.81));
  });

  it("comes and goes inside its frames", () => {
    expect([99, 100, 150, 200, 201].map((f) => fxFade(fall, f))).toEqual([0, 0, 1, 0, 0]);
    expect(fxFade(fall, 106)).toBeCloseTo(0.5);
  });

  it("wets rock only where water really falls on it", () => {
    expect(WETTING.length).toBeGreaterThan(0);
    expect(WETTING.every((e) => !e.veil)).toBe(true);
  });
});

describe("light that runs", () => {
  it("names glyph materials that exist, each once", () => {
    const names = MATERIALS.map((m) => m.name);
    expect(RUNS.every((r) => r.material.startsWith("glyph_") && names.includes(r.material))).toBe(true);
    expect(new Set(RUNS.map((r) => r.material)).size).toBe(RUNS.length);
  });

  it("finds the glyph materials side by side, as the shader counts them", () => {
    const at = MATERIALS.flatMap((m, i) => (m.name.startsWith("glyph_") ? [i] : []));
    expect(at[at.length - 1] - at[0]).toBe(at.length - 1);
  });

  it("goes round all eight stations and home before it starts again", () => {
    expect(FORMATION_PERIOD).toBeCloseTo(8 * FORMATION_RUN.step + FORMATION_RUN.home + FORMATION_RUN.rest);
  });

  it("gives every fire with a lamp its light above the coals", () => {
    const lamps = fxLamps();
    expect(lamps).toHaveLength(FX.filter((e) => e.kind === "flame" && e.lamp).length);
    expect(lamps.every((l) => l.reach > 0 && l.color[0] > l.color[2])).toBe(true);
  });
});
