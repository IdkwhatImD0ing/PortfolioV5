import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDragging, takeClick } from "@/lib/sect/free-look";
import { parseCameraData } from "@/lib/sect/parse";
import { buildScrollMap, frameToU } from "@/lib/sect/scroll-map";
import { attachLookInput } from "./look-input";
import { fakeBrowser, FakeElement, type FakeBrowser } from "./pointer.fixture";
import { createStore, type SectStore } from "./store";

const camera = parseCameraData(JSON.parse(readFileSync(path.resolve(__dirname, "../../../../public/sect/full/camera.json"), "utf8")));
const map = buildScrollMap(camera.startFrame, camera.frameEnd, camera.holds);

describe("attachLookInput", () => {
  let b: FakeBrowser;
  let el: FakeElement;
  let store: SectStore;
  let detach: () => void;
  const onDrag = vi.fn();
  const mouse = (x: number, y: number, more: object = {}) => ({ pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y, ...more });
  beforeEach(() => {
    b = fakeBrowser();
    el = new FakeElement();
    onDrag.mockClear();
    store = createStore(map, camera, frameToU(map, 93), null, false);
    detach = attachLookInput(el as unknown as HTMLElement, store, () => 35, onDrag);
  });
  afterEach(() => {
    detach();
    b.restore();
  });

  it("leaves vertical swipes to the page, and gives the element back as it was", () => {
    expect(el.style.touchAction).toBe("pan-y pinch-zoom");
    detach();
    expect(el.style.touchAction).toBeUndefined();
    el.send("pointerdown", mouse(100, 100));
    expect(store.look.press).toBeNull();
  });

  it("a press that hardly moves stays a click", () => {
    el.send("pointerdown", mouse(100, 100));
    el.send("pointermove", mouse(102, 101));
    el.send("pointerup", mouse(102, 101));
    expect(store.look.yaw).toBe(0);
    expect(onDrag).not.toHaveBeenCalled();
    expect(takeClick(store.look)).toBe(false);
  });

  it("a drag turns the view, holds the pointer, stops text selection and swallows its click", () => {
    el.send("pointerdown", mouse(100, 100));
    el.send("pointermove", mouse(160, 100));
    expect(onDrag).toHaveBeenCalledTimes(1);
    expect(el.captured).toBe(1);
    expect(el.style.cursor).toBe("grabbing");
    expect(document.body.style.userSelect).toBe("none");
    el.send("pointermove", mouse(260, 100));
    expect(store.look.yaw).toBeGreaterThan(0.03);
    el.send("pointerup", mouse(260, 100));
    expect(isDragging(store.look)).toBe(false);
    expect(document.body.style.userSelect).toBe("auto");
    expect(takeClick(store.look)).toBe(true);
    expect(onDrag).toHaveBeenCalledTimes(1);
  });

  it("lets go when the button came up where nobody heard it, or the window lost the focus", () => {
    el.send("pointerdown", mouse(100, 100));
    el.send("pointermove", mouse(160, 100));
    el.send("pointermove", mouse(200, 100, { buttons: 0 }));
    expect(store.look.press).toBeNull();
    el.send("pointerdown", mouse(100, 100));
    el.send("pointermove", mouse(160, 100));
    b.win.send("blur");
    expect(store.look.press).toBeNull();
    expect(document.body.style.userSelect).toBe("auto");
  });

  it("ends with the capture, but not when the canvas inside only hands the finger over", () => {
    const finger = (x: number) => ({ pointerId: 7, pointerType: "touch", clientX: x, clientY: 100 });
    el.send("pointerdown", finger(100));
    el.send("pointermove", finger(160));
    el.send("lostpointercapture", { ...finger(160), target: new FakeElement() });
    expect(isDragging(store.look)).toBe(true);
    el.send("lostpointercapture", finger(160));
    expect(store.look.press).toBeNull();
  });

  it("turns with the arrow keys while held, unless something open has the keys", () => {
    const e = b.win.send("keydown", { key: "ArrowLeft" });
    expect(e.defaultPrevented).toBe(true);
    expect(store.look.keys.left).toBe(true);
    b.win.send("keyup", { key: "ArrowLeft" });
    expect(store.look.keys.left).toBe(false);
    b.open.value = true;
    b.win.send("keydown", { key: "ArrowLeft" });
    expect(store.look.keys.left).toBe(false);
    b.open.value = false;
    store.paused = true;
    b.win.send("keydown", { key: "ArrowRight" });
    expect(store.look.keys.right).toBe(false);
  });

  it("Escape swings a turned view back, once whatever is open has closed", () => {
    store.look.yaw = 1;
    b.open.value = true;
    b.win.send("keydown", { key: "Escape" });
    expect(store.look.recenter).toBeNull();
    b.open.value = false;
    b.win.send("keydown", { key: "Escape" });
    expect(store.look.recenter).not.toBeNull();
  });
});
