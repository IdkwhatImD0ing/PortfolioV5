import { describe, expect, it } from "vitest";
import { neededAt, showsFrom, STOPS } from "./layout";
import { FAR, groundOf, kindOf, nextGround, nextPack, patience } from "./order";

const pack = (id: string, range: [number, number] = [showsFrom(id), 65535]) => ({ id, range, first: neededAt(id) });
const EARLY = [pack("rock-first", [0, 104]), pack("rock-later", [104, 65535]), pack("gate-paifang"), pack("bridge-arches"), pack("terrace-mirror"), pack("terrace-site"), pack("rock-range"), pack("rock-range-back")];
const LATER = STOPS.flatMap((s) => [pack(`rock-${s.id}`), pack(`${s.id}-site`), pack(`light-${s.id}`), pack(`plants-${s.id}`)]);
const ALL = [...LATER].reverse().concat(EARLY);
/** The order the packs are asked for by somebody who stays at one frame. */
function order(frame: number, moving: boolean, n: number, all = ALL) {
  let waiting = all;
  const out: string[] = [];
  while (out.length < n) {
    const next = nextPack(waiting, frame, moving)!;
    out.push(next.pack.id);
    waiting = waiting.filter((p) => p !== next.pack);
  }
  return out;
}

describe("groundOf", () => {
  it("needs a place's rock wherever it needs the place", () => {
    for (const s of STOPS)
      for (const id of [`${s.id}-site`, `light-${s.id}`, `plants-${s.id}`]) {
        const [rock, own] = [neededAt(`rock-${s.id}`), neededAt(id)];
        expect(own[0], id).toBeGreaterThanOrEqual(rock[0]);
        expect(own[1], id).toBeLessThanOrEqual(rock[1]);
        expect(own[0] <= s.hold && s.hold <= own[1], id).toBe(true);
      }
  });

  it("names the rock a pack stands on", () => {
    expect(groundOf("arena-sword")).toBe("rock-arena");
    expect(groundOf("plants-arena")).toBe("rock-arena");
    expect(groundOf("light-arena")).toBe("rock-arena");
    expect(groundOf("terrace-mirror")).toBe("rock-later");
    expect(groundOf("rock-arena")).toBeNull();
    expect(groundOf("water")).toBeNull();
  });
});

describe("nextPack", () => {
  it("finishes the place the visitor rests at, from the ground up", () => {
    for (const s of STOPS) expect(order(s.hold, false, 4), s.id).toEqual([`rock-${s.id}`, `${s.id}-site`, `light-${s.id}`, `plants-${s.id}`]);
  });

  it("brings the rock of the next place before a passing place's houses, and those before its green", () => {
    const list = order(400, true, 12);
    expect(list.slice(0, 2)).toEqual(["rock-forge", "rock-arena"]);
    expect(list.indexOf("forge-site")).toBeGreaterThan(1);
    expect(list.indexOf("plants-forge")).toBeGreaterThan(list.indexOf("forge-site"));
  });

  it("brings what a stop is there for before its other houses", () => {
    const arena = [pack("arena-banners"), pack("arena-ground"), pack("arena-sword")];
    for (const moving of [true, false]) expect(order(516, moving, 1, arena)).toEqual(["arena-sword"]);
  });

  it("never asks for a thing while its rock still waits", () => {
    for (const moving of [true, false])
      for (let f = 27; f < 1730; f += 13) {
        const list = order(f, moving, ALL.length);
        for (const id of list) {
          const ground = groundOf(id);
          if (ground) expect(list.indexOf(ground), `${id} at ${f}`).toBeLessThan(list.indexOf(id));
        }
      }
  });

  it("brings the woods after their hills, and what clings to all rock after all of it", () => {
    const all = [pack("plants-cling"), pack("plants-green"), pack("rock-green"), ...ALL];
    for (const moving of [true, false])
      for (const f of [180, 440, 772, 1208, 1700]) {
        const list = order(f, moving, all.length, all);
        expect(list.indexOf("rock-green")).toBeLessThan(list.indexOf("plants-green"));
        for (const id of list) if (kindOf(id) === "ground") expect(list.indexOf(id), `${id} at ${f}`).toBeLessThan(list.indexOf("plants-cling"));
      }
  });

  it("asks for the terrace's rock on the way out of the gate, not for the bridge over nothing", () => {
    expect(order(45, true, 1, ALL.filter((p) => !/first|gate/.test(p.id)))).toEqual(["rock-later"]);
  });

  it("leaves what the flight has passed for good to the end", () => {
    expect(patience(EARLY[0], 500, false)).toBeGreaterThan(FAR);
    expect(order(500, false, 20)).not.toContain("rock-first");
  });
});

describe("nextGround", () => {
  it("is the rock around the corner and nothing else", () => {
    const waiting = ALL.filter((p) => p.id !== "rock-first");
    expect(nextGround(waiting, 27)?.id).toBe("rock-later");
    expect(nextGround(waiting.filter((p) => p.id !== "rock-later"), 27)).toBeNull();
    expect(kindOf(nextGround(waiting, 1200)!.id)).toBe("ground");
  });
});
