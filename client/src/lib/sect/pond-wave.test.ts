import { describe, expect, it } from "vitest";
import { pondStones } from "./pond-stones";
import { walkPoint } from "./pond-walk";
import { PondWaves, prepareBasin } from "./pond-wave";
import { BANK, BLOSSOM_DROP, POND_GRID, pondLanding } from "./still-pond";

const { width, height, rate, samples } = POND_GRID;
const basin = (() => {
  const gen = prepareBasin();
  let step = gen.next();
  while (!step.done) step = gen.next();
  return step.value;
})();
const field = () => new PondWaves({ ...basin, rgba: basin.rgba.slice() });
const offset = ({ x, z }: { x: number; z: number }) => {
  const i = Math.round((x - BANK.x) * samples + (width - 1) * 0.5);
  const j = Math.round((z - BANK.z) * samples + (height - 1) * 0.5);
  return (i + width * j) * 4;
};
const local = (u: number, v: number) => {
  const [x, z] = walkPoint(u, v);
  return { x, z };
};

describe("Still Pond height field", () => {
  it("does not move dry cells or leak into the edge of the texture", () => {
    for (const p of [local(-9, -1), local(-5, -13), ...pondStones()]) {
      expect(basin.spring[offset(p) / 4]).toBe(0);
    }
    for (let i = 0; i < 25; ++i) expect(basin.spring[offset(pondLanding(i)) / 4]).toBeGreaterThan(0);
    expect(basin.spring.every((v, i) => !v || (i >= width && i < width * (height - 1) && i % width !== 0 && i % width !== width - 1))).toBe(true);
  });

  it("lets a tap diffract past the bridge pier with less energy than open water", () => {
    const sample = (u: number) => {
      const waves = field();
      const tap = { ...local(u, -11.5), time: 1 };
      const pier = offset(local(u, -13));
      const beyond = offset(local(u, -14.25));
      let at = 0, past = 0, arrival = Infinity;
      for (let i = 0; i < rate * 2.5; ++i) {
        waves.advance(0.99 + i / rate, tap);
        at = Math.max(at, Math.abs(waves.pixels[pier + 1] - 128));
        past = Math.max(past, Math.abs(waves.pixels[beyond + 1] - 128));
        if (past && i < arrival) arrival = i;
      }
      return { at, past, arrival };
    };
    // The wider footing completely shelters its centre at this depth.
    // Move the source and receiver towards the clipped corner to
    // measure the longer, indirect path around the masonry.
    const centre = sample(-5), edge = sample(-4.1), open = sample(-2);
    expect(centre.at).toBe(0);
    expect(centre.past).toBe(0);
    expect(edge.at).toBe(0);
    expect(edge.past).toBeGreaterThan(0);
    expect(edge.arrival).toBeGreaterThan(open.arrival);
    expect(edge.past).toBeLessThan(open.past * 0.4);
  });

  it("crosses the ring on the blossom clock, independently of display cadence", () => {
    const a = field(), b = field(), at = BLOSSOM_DROP.contact;
    expect(a.advance(at - 0.1)).toBe(false);
    b.advance(at - 0.1);
    const ring = offset({ x: -92.27, z: -184.49 });
    let peak = 0;
    for (let i = 0; i <= 60; ++i) {
      const clock = at + i / rate;
      a.advance(clock);
      if (i % 6 === 0) b.advance(clock);
      const delta = Math.abs(a.pixels[ring + 1] - 128);
      if (i < 12) expect(delta).toBe(0);
      peak = Math.max(peak, delta);
    }
    expect(peak).toBeGreaterThan(3);
    expect(a.pixels.every((v, i) => v === b.pixels[i])).toBe(true);
    expect(a.advance(0)).toBe(true);
    expect(a.advance(0)).toBe(false);
    expect(a.pixels.every((v, i) => i % 4 > 1 || v === 128)).toBe(true);
  });
});
