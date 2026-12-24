import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseCameraData, parseMeta } from "@/lib/sect/parse";
import { buildScrollMap, frameToU } from "@/lib/sect/scroll-map";
import { cameraPose, stepFlight } from "./flight-rig";
import { createHotspotPointer, type HotspotPointer } from "./hotspot-pointer";
import { MOON_HOTSPOT, type PickHit, type PickView } from "./picking";
import { fakeBrowser, FakeElement, type FakeBrowser } from "./pointer.fixture";
import { createStore, type SectStore } from "./store";

const file = (f: string) => JSON.parse(readFileSync(path.resolve(__dirname, "../../../../public/sect/full", f), "utf8"));
const camera = parseCameraData(file("camera.json"));
const meta = parseMeta(file("meta.json"));
const map = buildScrollMap(camera.startFrame, camera.frameEnd, camera.holds);

describe("createHotspotPointer", () => {
  let b: FakeBrowser;
  let el: FakeElement;
  let store: SectStore;
  let view: PickView;
  let p: HotspotPointer;
  /** What the ray meets. */
  let under: PickHit | null;
  let moonFrom: number | null;
  const on = { hover: vi.fn(), select: vi.fn(), lore: vi.fn(), tap: vi.fn(() => false), hotspot: vi.fn() };
  const mouse = (x = 800, y = 450, more: object = {}) => ({ pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, detail: 1, ...more });

  beforeEach(() => {
    b = fakeBrowser();
    vi.stubGlobal("requestAnimationFrame", (fn: () => void) => (fn(), 1));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    for (const f of Object.values(on)) f.mockClear();
    on.tap.mockImplementation(() => false);
    el = new FakeElement();
    store = createStore(map, camera, frameToU(map, 93), null, false);
    stepFlight(store, 1 / 60, 0);
    view = { pose: cameraPose(store, { width: 1600, height: 900 }), size: { width: 1600, height: 900 } };
    under = { id: "gate", distance: 48, point: [0, 50, 15] };
    moonFrom = null;
    p = createHotspotPointer({
      el: el as unknown as HTMLElement,
      store,
      lore: meta.lore!,
      moon: () => meta.moon,
      scene: () => ({ boxes: () => [], hidden: () => false, hotspot: (...a) => (on.hotspot(...a), under) }),
      view: () => view,
      box: (id) => meta.hotspots.find((h) => h.id === id),
      moonFromFrame: () => moonFrom,
      tap: on.tap,
      onHover: on.hover,
      onSelect: on.select,
      onLore: on.lore,
    });
  });
  afterEach(() => {
    p.dispose();
    vi.unstubAllGlobals();
    b.restore();
  });

  it("hovers: the id, a label place, the cursor, at most one pick every 50 ms", () => {
    p.frame(1);
    expect(on.hover).not.toHaveBeenCalled();
    el.send("pointermove", mouse());
    p.frame(1.1);
    expect(store.hovered).toBe("gate");
    expect(el.style.cursor).toBe("pointer");
    expect(on.hover).toHaveBeenLastCalledWith("gate", [expect.any(Number), expect.any(Number)]);
    expect(on.hotspot).toHaveBeenCalledTimes(1);
    for (let t = 1.11; t < 1.15; t += 0.01) {
      el.send("pointermove", mouse());
      p.frame(t);
    }
    expect(on.hotspot).toHaveBeenCalledTimes(1);
    p.frame(1.16);
    expect(on.hotspot).toHaveBeenCalledTimes(2);
  });

  it("lets go when the pointer leaves, and shows nothing while a drag turns the view", () => {
    el.send("pointermove", mouse());
    p.frame(1);
    el.send("pointerleave");
    p.frame(1.1);
    expect(store.hovered).toBeNull();
    expect(on.hover).toHaveBeenLastCalledWith(null, null);
    el.send("pointermove", mouse());
    store.look.press = { id: 1, touch: false, x0: 0, y0: 0, x: 60, y: 0, dragging: true };
    p.frame(1.2);
    expect(store.hovered).toBeNull();
  });

  it("a click opens in the same event; the click that ends a drag does not", () => {
    el.send("click", mouse());
    expect(on.select).toHaveBeenCalledWith("gate");
    on.select.mockClear();
    store.look.swallowClick = true;
    el.send("click", mouse());
    expect(on.select).not.toHaveBeenCalled();
  });

  it("the pond ripples on the first tap and opens on the second in place, at once with reduced motion", () => {
    under = { id: "mirror-pond", distance: 60, point: [-96, 69.6, -181] };
    on.tap.mockImplementation(() => true);
    el.send("click", mouse(800, 450, { timeStamp: 1000 }));
    expect(on.tap).toHaveBeenCalledWith("mirror-pond", [-96, 69.6, -181]);
    expect(on.select).not.toHaveBeenCalled();
    el.send("click", mouse(806, 452, { timeStamp: 1400 }));
    expect(on.select).toHaveBeenCalledWith("mirror-pond");
    on.select.mockClear();
    // Too late, or somewhere else: another ripple.
    el.send("click", mouse(800, 450, { timeStamp: 5000 }));
    el.send("click", mouse(800, 450, { timeStamp: 6000 }));
    el.send("click", mouse(900, 450, { timeStamp: 6100 }));
    expect(on.select).not.toHaveBeenCalled();
    store.reducedMotion = true;
    el.send("click", mouse(300, 450, { timeStamp: 9000 }));
    expect(on.select).toHaveBeenCalledTimes(1);
  });

  it("offers what open sky would do to a mouse, never to a finger or while a drag turns the view", () => {
    p.dispose();
    const offers = vi.fn(() => "offer:LANTERN");
    p = createHotspotPointer({
      el: el as unknown as HTMLElement, store, lore: [], moon: () => null, view: () => view, box: () => undefined, moonFromFrame: () => null,
      scene: () => ({ boxes: () => [], hidden: () => false, hotspot: () => under }), tap: on.tap, onHover: on.hover, onSelect: on.select, offers,
    });
    under = null;
    el.send("pointermove", mouse(700, 300));
    p.frame(1);
    expect(on.hover).toHaveBeenLastCalledWith("offer:LANTERN", [700, 278]);
    expect(store.hovered).toBeNull();
    el.send("pointermove", mouse(700, 300, { pointerType: "touch" }));
    p.frame(1.1);
    expect(on.hover).toHaveBeenLastCalledWith(null, null);
    el.send("pointermove", mouse(700, 300));
    store.look.press = { id: 1, touch: false, x0: 0, y0: 0, x: 60, y: 0, dragging: true };
    p.frame(1.2);
    expect(on.hover).toHaveBeenLastCalledWith(null, null);
  });

  it("the moon answers only from its frame on", () => {
    under = null;
    const to = meta.moon!.position.map((v, k) => v - view.pose.p[k]);
    const l = Math.hypot(...to);
    // Looks straight at the moon.
    const yaw = Math.atan2(-to[0] / l, -to[2] / l);
    const pitch = Math.asin(to[1] / l);
    const [sy, cy, sp, cp] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2)];
    view = { ...view, pose: { ...view.pose, q: [cy * sp, sy * cp, -sy * sp, cy * cp] } };
    el.send("click", mouse());
    moonFrom = 1500;
    el.send("click", mouse());
    expect(on.select).not.toHaveBeenCalled();
    store.frame = 1600;
    el.send("click", mouse());
    expect(on.select).toHaveBeenCalledWith(MOON_HOTSPOT);
  });

  it("the moon takes one tap or two slow ones as the sky does, and only a double tap opens", () => {
    p.dispose();
    const poke = vi.fn();
    under = { id: MOON_HOTSPOT, distance: Infinity, point: [0, 900, -2000] };
    for (const pointerType of ["mouse", "touch"]) {
      p = createHotspotPointer({
        el: el as unknown as HTMLElement, store, lore: [], moon: () => null, view: () => view, box: () => undefined, moonFromFrame: () => null,
        scene: () => ({ boxes: () => [], hidden: () => false, hotspot: () => under }), tap: on.tap, onHover: on.hover, onSelect: on.select, poke,
      });
      el.send("click", mouse(800, 450, { timeStamp: 1000, pointerType }));
      el.send("click", mouse(800, 450, { timeStamp: 3000, pointerType }));
      expect(poke).toHaveBeenCalledTimes(2);
      expect(on.select).not.toHaveBeenCalled();
      // The moon is not one of the scene's things: what answers is the sky behind it.
      expect(on.tap).not.toHaveBeenCalled();
      el.send("click", mouse(801, 451, { timeStamp: 3200, pointerType, detail: 2 }));
      expect(on.select).toHaveBeenCalledWith(MOON_HOTSPOT);
      p.dispose();
      poke.mockClear();
      on.select.mockClear();
    }
  });

  it("a finger's tap names a reference; a mouse hovers it and a hotspot lends it its label", () => {
    const blade = meta.lore!.find((x) => x.id === "heaven-sword")!;
    // The hotspot that holds the blade, hit on the blade's front.
    under = { id: "gate-swords", distance: 38, point: [-16, 47.8, 25.2] };
    const to = blade.center.map((v, k) => v - view.pose.p[k]);
    const yaw = Math.atan2(-to[0], -to[2]);
    view = { ...view, pose: { ...view.pose, q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] } };
    el.send("pointermove", mouse());
    p.frame(1);
    expect(on.lore).toHaveBeenLastCalledWith({ id: "heaven-sword", host: "gate-swords", at: [800, 450] }, "hover");
    // Nothing there: a tap hides the card, a mouse click says nothing.
    under = null;
    view = { ...view, pose: { ...view.pose, q: [0, 1, 0, 0] } };
    on.lore.mockClear();
    el.send("click", mouse());
    expect(on.lore).not.toHaveBeenCalled();
    el.send("pointerdown", { pointerId: 2, pointerType: "touch", clientX: 800, clientY: 450 });
    el.send("click", mouse());
    expect(on.lore).toHaveBeenLastCalledWith(null, "tap");
  });
});
