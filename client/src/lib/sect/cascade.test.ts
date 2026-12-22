import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CASCADE_BEARING, CASCADE_DROP, CASCADE_FOOT, CASCADE_LEVEL, CASCADE_TIME,
  PLUNGE, PLUNGE_START, SPILL, SPILL_FOOT, SPILL_TIME, SPUR, STRIKE_TIME, spillTravel,
} from "./cascade";
import { POOL_JET, REBOUND } from "./cascade-pool";
import { parseMeta } from "./parse";
import { fromPour, poursFor, toPour } from "./pour";
import { fallFeet, skirtRadius } from "./water";
import { FALL, fallDistance, fallSpeed } from "./waterfall";

describe("Cave Abode waterfall", () => {
  const meta = join(process.cwd(), "public/sect/full/meta.json");
  it.skipIf(!existsSync(meta))("aligns the pool, overlay and foam coordinates with the surveyed sheets", () => {
    const m = parseMeta(JSON.parse(readFileSync(meta, "utf8")));
    const { spec, frame } = poursFor(m.waterfalls)[0];
    const foot = fallFeet(m.waterfalls, m.areas, m.cloudSea.fogTopY).find(ft => ft.name === spec.sheet)!;
    const [a, o] = toPour(frame, foot.center);
    expect(CASCADE_FOOT.across).toBeCloseTo(a, 5);
    expect(CASCADE_FOOT.out).toBeCloseTo(o, 5);
    expect(CASCADE_LEVEL).toBeCloseTo(foot.level, 5);
    expect(POOL_JET.width).toBeCloseTo(foot.width, 5);
    expect(POOL_JET.spread).toBeCloseTo(foot.spread, 5);
    expect(frame.origin[1] + spec.level - CASCADE_DROP).toBeCloseTo(foot.level, 5);

    // The side plume must be centred on the same point in metres on
    // the foam grid (first axis = pour) and the pool (first = across).
    const dx = SPILL_FOOT.across - a, dz = SPILL_FOOT.out - o;
    const { across: c, out: s } = CASCADE_BEARING;
    const forward = dx * c + dz * s, left = dz * c - dx * s;
    const [x, , z] = fromPour(frame, [SPILL_FOOT.across, SPILL_FOOT.out, foot.level - frame.origin[1]]);
    expect(foot.center[0] + foot.pour[0] * forward - foot.pour[1] * left).toBeCloseTo(x, 4);
    expect(foot.center[2] + foot.pour[1] * forward + foot.pour[0] * left).toBeCloseTo(z, 4);
    expect(Math.hypot(forward, left) + 2.48).toBeLessThan(skirtRadius(foot));
  });

  it.skipIf(!existsSync(meta))("keeps the ends of all three moving curtains below the receiving surface", () => {
    const m = parseMeta(JSON.parse(readFileSync(meta, "utf8")));
    const sheets = m.waterfalls.filter(w => w.kind === "sheet" && w.chunk === "abode");
    expect(sheets).toHaveLength(3);
    for (const sheet of sheets) {
      // The other silhouette corner can be three rows above the end.
      // As in fallFeet, the lowest corner gives the last row's height.
      const end = Math.min(...sheet.corners!.slice(2).map(v => v[1]));
      const d = CASCADE_DROP + CASCADE_LEVEL - end;
      const t = Math.min(1, Math.max(0, (d - PLUNGE_START) / (CASCADE_DROP - PLUNGE_START)));
      const sink = PLUNGE * t * t * (3 - 2 * t);
      expect(end - sink).toBeLessThan(CASCADE_LEVEL - .61);
    }
  });

  it("transfers the grazed water to a slower arc, with a measurable delay before the second impact", () => {
    expect(fallDistance(STRIKE_TIME) + SPUR.up).toBeCloseTo(.9, 5);
    expect(fallDistance(CASCADE_TIME)).toBeCloseTo(CASCADE_DROP, 5);
    expect(STRIKE_TIME + SPILL_TIME).toBeGreaterThan(CASCADE_TIME);
    expect(SPILL.down + FALL.g * SPILL_TIME).toBeLessThan(fallSpeed(CASCADE_DROP));
    const departed = SPUR.up + SPILL.lift;
    const travel = (1 - Math.exp(-SPILL.drag * SPILL_TIME)) / SPILL.drag;
    expect(spillTravel(0)).toBeCloseTo(0);
    expect(spillTravel(SPILL_TIME)).toBeCloseTo(travel, 7);
    expect(SPUR.across + SPILL.lateral * travel).toBeCloseTo(SPILL_FOOT.across, 5);
    expect(SPUR.out + SPILL.reach + SPILL.forward * travel).toBeCloseTo(SPILL_FOOT.out, 5);
    expect(departed - SPILL.down * SPILL_TIME - .5 * FALL.g * SPILL_TIME ** 2).toBeCloseTo(.9 - CASCADE_DROP, 6);

    // Both sides of the fan must pass the last completely transparent
    // point even on low, where each of the five segments is very long.
    for (const channel of [-1, 1]) {
      const age = SPILL_TIME + .13;
      const h = departed - .12 * channel - (SPILL.down + .61 * channel + .5 * FALL.g * age) * age;
      expect(h).toBeLessThan(.9 - CASCADE_DROP - .48);
    }
  });

  it("allows the last bubbles from the strongest rebound to disperse before reusing a strip", () => {
    const up = REBOUND.up[1]*REBOUND.maxGain;
    const landing = (up + Math.sqrt(up*up + 2*FALL.g*REBOUND.lift))/FALL.g;
    const last = REBOUND.span[1] + landing + REBOUND.foamLife;
    expect(last).toBeLessThan(REBOUND.period[0]);
    expect(REBOUND.lift + up*landing - .5*FALL.g*landing**2).toBeCloseTo(0, 6);
  });
});
