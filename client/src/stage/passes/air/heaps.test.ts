import { describe, expect, it } from "vitest";
import { Round } from "./heaps";

/** Draws on until `pictures` are done and hands back what each showed. */
function run(round: Round, count: number, pictures: number, good: Set<string>[]) {
  const seen: { older: number; newer: number; share: number; whole: boolean[] }[] = [];
  for (let i = 0; i < pictures; i++) {
    const at = round.drawn;
    const next = round.take(count);
    if (at === 0) good[next.ring] = new Set();
    for (let k = 0; k < next.count; k++) good[next.ring].add(String((next.from + k) % round.slices));
    const [older, newer] = [round.turn, (round.turn + 1) % 3];
    seen.push({ older, newer, share: round.share, whole: good.map((g) => g.size === round.slices) });
  }
  return seen;
}

describe("the turns of the three rings of heaped clouds", () => {
  it("shows no ring that is still being drawn, once the first round after a jump is done", () => {
    const round = new Round(8);
    const good = [new Set<string>(), new Set<string>(), new Set<string>()];
    round.jump(-3);
    run(round, 8, 1, good);
    for (const s of run(round, 3, 40, good)) {
      if (s.share < 1) expect(s.whole[s.older]).toBe(true);
      if (s.share > 0) expect(s.whole[s.newer]).toBe(true);
    }
  });
  it("passes from one into the next without a step", () => {
    const round = new Round(16);
    const good = [new Set<string>(), new Set<string>(), new Set<string>()];
    round.jump(0);
    const seen = run(round, 1, 120, good);
    // The weight of each ring from one picture to the next.
    const weight = (s: (typeof seen)[number]) => [0, 1, 2].map((r) => (r === s.older ? 1 - s.share : 0) + (r === s.newer ? s.share : 0));
    for (let i = 16; i < seen.length; i++) weight(seen[i]).forEach((w, r) => expect(Math.abs(w - weight(seen[i - 1])[r])).toBeLessThan(0.07));
  });
  it("begins where the picture looks and goes once round", () => {
    const round = new Round(8);
    round.jump(-3);
    expect(round.take(4)).toEqual({ ring: 1, from: 5, count: 4 });
    expect(round.share).toBe(1);
    expect(round.take(9)).toEqual({ ring: 1, from: 1, count: 4 });
    expect(round.share).toBe(0);
    expect(round.turn).toBe(1);
  });
});
