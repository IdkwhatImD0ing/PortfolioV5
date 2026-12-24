import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PORTRAIT_SHIFT as PAGE_SHIFT } from "../../app/sect/experience/flight-rig";
import { cameraOf, eyeAt, landOf, placed, PORTRAIT_SHIFT, standing } from "../../../scripts/stage/isles/sight.mjs";
import { ISLES, type Isle } from "./isles";

/**
 * The floating islands as the flight sees them, asked of the packs themselves: their stone against the hills behind and
 * before it (the cloud's map of the rock, the green ranges beyond it). A checkout without the big files has nothing to ask.
 */
const DIR = "public/sect/stage";
const real = (f: string) => existsSync(`${DIR}/${f}`) && readFileSync(`${DIR}/${f}`)[0] === 0x1f;
const here = ["height.bin", "rock-green.spk", "rock-range.spk", ...new Set(ISLES.map((i) => `${i.pack}.spk`))].every(real);

type View = NonNullable<ReturnType<typeof standing>>;
interface Shape { P: Float32Array; r: number; foot: number }
const STEP = 4;
/** The page's camera stands still where a flight's fade would have gone on: this many frames pass in it at a common pace. */
const FADE = 14;
/** Where one comes or goes though it is in the picture, and what hides it there. */
const HIDDEN: Record<string, string> = { "east 88": "behind the gate's roof" };

describe.skipIf(!here)("the floating islands in the flight's pictures", () => {
  let camera: ReturnType<typeof cameraOf>;
  let land: ReturnType<typeof landOf>;
  const shapes = new Map<string, Shape>();
  const views = new Map<string, [number, View][]>();
  const halfAt = (f: number) => (f < 230 ? 0 : 1);
  const see = (i: Isle, f: number, w = 16, h = 9) => {
    const s = shapes.get(i.name)!;
    return standing(eyeAt(camera, f, w, h), s.P, land, halfAt(f), i.at, s.r);
  };

  beforeAll(() => {
    camera = cameraOf(DIR);
    land = landOf(DIR);
    for (const pack of new Set(ISLES.map((i) => i.pack))) {
      const mine = ISLES.filter((i) => i.pack === pack);
      for (const { name, P } of placed(`${DIR}/${pack}.spk`, (n: string) => mine.some((i) => `isle-${i.body}` === n), 900) as Iterable<{ name: string; P: Float32Array }>) {
        const range = [0, 1, 2].map((k) => {
          let [a, b] = [Infinity, -Infinity];
          for (let v = k; v < P.length; v += 3) [a, b] = [Math.min(a, P[v]), Math.max(b, P[v])];
          return [a, b];
        });
        const off = (i: Isle) => Math.hypot(i.at[0] - (range[0][0] + range[0][1]) / 2, i.at[2] - (range[2][0] + range[2][1]) / 2);
        const isle = mine.filter((i) => `isle-${i.body}` === name).sort((a, b) => off(a) - off(b))[0];
        shapes.set(isle.name, { P, r: Math.max(range[0][1] - range[0][0], range[2][1] - range[2][0]) / 2, foot: range[1][0] });
      }
    }
    for (const i of ISLES) {
      const list: [number, View][] = [];
      for (let f = Math.max(27, i.frames[0]); f <= Math.min(1729, i.frames[1]); f += STEP) {
        const v = see(i, f);
        if (v && v.seen > 0.1 && v.inside > 0.05) list.push([f, v]);
      }
      views.set(i.name, list);
    }
  }, 120000);

  it("are all in their packs, and every one is seen", () => {
    for (const i of ISLES) expect(views.get(i.name)?.length, i.name).toBeGreaterThan(1);
  });

  // A stone of forty metres near the path shows by itself that it floats; a mountain in the distance does not. Three looks
  // (half a second) are let through: one may pass behind something as it leaves.
  it("hang in clear air: none of the large ones ends on a crest or goes down behind one", () => {
    const wrong: string[] = [];
    for (const i of ISLES) {
      const well = views.get(i.name)!.filter(([, v]) => v.seen > 0.5 && v.inside > 0.3 && v.away > 320);
      const bad = well.filter(([, v]) => v.fault > 0.15);
      if (shapes.get(i.name)!.r > 24 && bad.length > 3) wrong.push(`${i.name}: ${bad.map(([f, v]) => `${f} (${(v.air * 100).toFixed(1)}%)`).join(" ")}`);
    }
    expect(wrong).toEqual([]);
  });

  it("touch nothing: the highest ground anywhere under one lies deeper than its tip", () => {
    for (const i of ISLES) {
      const { P, foot } = shapes.get(i.name)!;
      const halves = [...(i.frames[0] < 200 ? [0] : []), ...(i.frames[1] > 260 ? [1] : [])];
      let high = -Infinity;
      for (let v = 0; v < P.length; v += 3) for (const h of halves) high = Math.max(high, land.ground(P[v], P[v + 2], h));
      expect(foot - high, i.name).toBeGreaterThan(5);
    }
  });

  it("never show the same outline twice within 250 frames", () => {
    const near: string[] = [];
    for (const a of ISLES) for (const b of ISLES) {
      if (a.name >= b.name || a.body !== b.body) continue;
      const [u, v] = [a, b].map((i) => views.get(i.name)!.map(([f]) => f));
      const gap = Math.min(...u.map((f) => Math.min(...v.map((g) => Math.abs(f - g)))));
      if (gap < 250) near.push(`${a.name} and ${b.name}, both ${a.body}: ${gap} frames`);
    }
    expect(near).toEqual([]);
  });

  it.each([
    [16, 9],
    [21, 9],
  ])("come and go unseen at %i : %i", (w, h) => {
    const seen: string[] = [];
    for (const i of ISLES) for (const [k, f0] of i.frames.entries()) {
      if (f0 <= 27 || f0 >= 1729 || HIDDEN[`${i.name} ${f0}`]) continue;
      for (let f = Math.max(27, f0 - FADE); f <= Math.min(1729, f0 + FADE); f += 2) {
        const v = see(i, f, w, h);
        // What is in the picture by less than a fiftieth of itself nobody misses.
        if (v && v.seen > 0.03 && v.inside > 0.02) {
          seen.push(`${i.name} ${k ? "goes" : "comes"} at ${f}`);
          break;
        }
      }
    }
    expect(seen).toEqual([]);
  });

  // An upright phone does not load it (forShape in lib/sect/stage-files.ts); every other window shows it whole, and under the page's header.
  it("shows the first island whole, clear of the header, in every window that loads it", () => {
    expect(PORTRAIT_SHIFT).toBe(PAGE_SHIFT);
    const first = ISLES.find((i) => i.name === "first")!;
    for (const [w, h] of [[1366, 650], [1536, 730], [1600, 900], [1920, 1080], [1024, 768], [820, 900]]) {
      const v = see(first, 27, w, h)!;
      expect(v.inside, `${w} x ${h}`).toBeGreaterThan(0.99);
      // The header and the hint under it end 95 pixels down; the pagoda stands a little higher than the stone.
      if (w > 1100) expect(v.box[2] * h - 0.014 * h, `${w} x ${h}`).toBeGreaterThan(98);
    }
  });

  it("leave the sect's name free in the first picture, on a narrow screen too", () => {
    // Four letters of at most 74 pixels in the middle and the ink round them. A screen of 4 : 3 shows as much from side to side.
    const left = 0.5 - 170 / 1024;
    for (const f of [27, 33, 39, 45]) {
      const v = see(ISLES.find((i) => i.name === "first")!, f)!;
      expect(v.box[1], `right end at ${f}`).toBeLessThan(left - 0.01);
      expect(v.box[2], `top at ${f}`).toBeGreaterThan(0.075);
    }
  });
});
