import { describe, expect, it } from "vitest";
import { askAgain, FlightMark, groundTry, mayFly, readTry, TRY_FINE_MS, TRY_FORGET_MS, TRY_KEY, tryLine } from "./last-try";

const shelf = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const T0 = 1_800_000_000_000;

describe("a flight that was cut off", () => {
  it("is known by the mark nobody took back, and a phone then stays on the ground", () => {
    const s = shelf();
    expect(mayFly(readTry(s, T0), true)).toBe(true);
    const m = new FlightMark(s, "new", () => T0);
    m.step("flight, frame 812", 454.4, true);
    // Safari ends the page here and loads it again.
    const t = readTry(s, T0 + 5000);
    expect(t).toMatchObject({ open: true, step: "flight, frame 812", mb: 454 });
    expect(mayFly(t, true)).toBe(false);
    groundTry(s, T0 + 5000);
    // And every visit after that, until the visitor asks or time has passed.
    expect(mayFly(readTry(s, T0 + 60_000), true)).toBe(false);
    expect(readTry(s, T0 + 60_000)).toMatchObject({ open: false, cut: 1, step: "flight, frame 812" });
    expect(readTry(s, T0 + TRY_FORGET_MS + 1)).toBe(null);
  });

  it("a computer gets a second flight: it may only have been switched off", () => {
    const s = shelf();
    new FlightMark(s, "new", () => T0);
    expect(mayFly(readTry(s, T0), false)).toBe(true);
    new FlightMark(s, "new", () => T0 + 1000);
    expect(readTry(s, T0 + 1000)?.cut).toBe(1);
    expect(mayFly(readTry(s, T0 + 2000), false)).toBe(false);
  });

  it("may be tried once more when the visitor asks, and only once", () => {
    const s = shelf();
    new FlightMark(s, "new", () => T0);
    groundTry(s, T0 + 1);
    askAgain(s, T0 + 2);
    expect(mayFly(readTry(s, T0 + 3), true)).toBe(true);
    // The address still says ?view=flight when Safari loads the page again by itself.
    new FlightMark(s, "new", () => T0 + 3);
    expect(mayFly(readTry(s, T0 + 4), true)).toBe(false);
    expect(groundTry(s, T0 + 4)).toMatchObject({ cut: 2, again: false });
  });

  it("is forgiven after a good one", () => {
    const s = shelf();
    let now = T0;
    new FlightMark(s, "new", () => now);
    groundTry(s, now);
    askAgain(s, now);
    const m = new FlightMark(s, "new", () => now);
    m.step("loading", 100);
    for (now += 90_000; now < T0 + 90_000 + TRY_FINE_MS; now += 3000) m.step("flight", 400, true);
    // The minutes of loading do not count, only those in the air.
    expect(readTry(s, now)?.cut).toBe(1);
    for (let i = 0; i < 3; i++, now += 3000) m.step("flight", 400, true);
    expect(readTry(s, now)?.cut).toBe(0);
    m.look(false);
    expect(mayFly(readTry(s, now), true)).toBe(true);
  });
});

describe("a flight the visitor left", () => {
  it("is no fault of the flight, also while the page is in the background", () => {
    const s = shelf();
    const m = new FlightMark(s, "old", () => T0);
    m.look(false);
    expect(mayFly(readTry(s, T0), true)).toBe(true);
    m.look(true);
    expect(mayFly(readTry(s, T0), true)).toBe(false);
  });

  it("nor while the page shows something else, whoever looks", () => {
    const s = shelf();
    const m = new FlightMark(s, "new", () => T0);
    m.show(false);
    m.look(false);
    m.look(true);
    expect(readTry(s, T0)?.open).toBe(false);
    m.show(true);
    expect(readTry(s, T0)?.open).toBe(true);
  });

  it("may be had again by whoever asked for it, however short it was", () => {
    const s = shelf();
    new FlightMark(s, "new", () => T0);
    groundTry(s, T0);
    askAgain(s, T0);
    const m = new FlightMark(s, "new", () => T0);
    m.step("flying at frame 40", 450, true);
    m.look(false);
    expect(mayFly(readTry(s, T0), true)).toBe(true);
    // But when that one is cut off, the page it is.
    new FlightMark(s, "new", () => T0);
    expect(mayFly(readTry(s, T0), true)).toBe(false);
  });

  it("says nothing over the head of a flight in another tab", () => {
    const s = shelf();
    const back = new FlightMark(s, "new", () => T0);
    back.look(false);
    new FlightMark(s, "new", () => T0 + 1).step("flying at frame 90", 450, true);
    back.step("waiting for Enter", 300);
    expect(readTry(s, T0 + 2)).toMatchObject({ open: true, step: "flying at frame 90" });
  });

  it("but one whose graphics went away counts, on a phone", () => {
    const s = shelf();
    const m = new FlightMark(s, "new", () => T0);
    expect(m.phoneFell("graphics lost, frame 300", false)).toBe(false);
    expect(readTry(s, T0)?.cut).toBe(0);
    expect(m.phoneFell("graphics lost, frame 300", true)).toBe(true);
    expect(mayFly(readTry(s, T0), true)).toBe(false);
    // Leaving after that changes nothing, nor does a late note.
    m.look(false);
    m.look(true);
    m.step("flying at frame 301", 9, true);
    expect(readTry(s, T0)).toMatchObject({ cut: 1, open: false, step: "graphics lost, frame 300" });
  });

  it("unless they went while the visitor was elsewhere", () => {
    const s = shelf();
    let now = T0;
    const m = new FlightMark(s, "new", () => now);
    m.look(false);
    expect(m.phoneFell("graphics lost", true)).toBe(false);
    now += 60_000;
    m.look(true);
    now += 1000;
    expect(m.phoneFell("graphics lost", true)).toBe(false);
    now += 10_000;
    expect(m.phoneFell("graphics lost", true)).toBe(true);
  });
});

it("lives without storage, and with rubbish in it", () => {
  const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => {} };
  for (const s of [null, broken]) {
    const m = new FlightMark(s, "new", () => T0);
    m.step("flight", 1, true);
    m.look(false);
    m.look(true);
    expect(mayFly(readTry(s, T0), true)).toBe(true);
    expect(groundTry(s, T0)).toBe(null);
    // Loading again would only go round in circles.
    expect(m.phoneFell("graphics lost", true)).toBe(false);
  }
  const s = shelf();
  for (const junk of ["", "{", "3", "[]", "{\"at\":\"x\"}", `{"at":${T0 + 9e6},"cut":1}`]) {
    s.setItem(TRY_KEY, junk);
    expect(readTry(s, T0)).toBe(null);
  }
});

it("says it in one line", () => {
  const s = shelf();
  new FlightMark(s, "new", () => T0).step("flight, frame 12", 450);
  expect(tryLine(readTry(s, T0))).toBe("last flight: new scene, flight, frame 12, 450 MB on the card, still on, cut off 0 times, 2027-01-15 08:00 UTC");
  expect(tryLine(null)).toBe("");
});
