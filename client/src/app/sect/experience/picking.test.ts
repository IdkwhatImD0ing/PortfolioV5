import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectPoint } from "@/lib/sect/coords";
import { parseCameraData, parseMeta } from "@/lib/sect/parse";
import { rayBox } from "@/lib/sect/pick";
import { buildScrollMap, frameToU } from "@/lib/sect/scroll-map";
import type { Vec3 } from "@/lib/sect/types";
import { cameraPose, stepFlight } from "./flight-rig";
import { glowTarget, labelAnchor, MOON_HOTSPOT, pickHotspot, pickLore, pointerRay, type PickScene, type PickView } from "./picking";
import { createStore } from "./store";

const file = (f: string) => JSON.parse(readFileSync(path.resolve(__dirname, "../../../../public/sect/full", f), "utf8"));
const camera = parseCameraData(file("camera.json"));
const meta = parseMeta(file("meta.json"));
const map = buildScrollMap(camera.startFrame, camera.frameEnd, camera.holds);
const size = { width: 1600, height: 900 };
const box = (id: string) => meta.hotspots.find((h) => h.id === id)!;

function viewAt(frame: number, s = size): PickView {
  const store = createStore(map, camera, frameToU(map, frame), null, false);
  stepFlight(store, 1 / 60, 0);
  return { pose: cameraPose(store, s), size: s };
}
const ndcOf = (v: PickView, x: Vec3) => projectPoint(v.pose.p, v.pose.q, v.pose.fovY, v.size.width / v.size.height, x, v.pose.shiftY).ndc;

/** A scene of boxes: the given hotspots, and walls nothing can be picked through. */
function boxes(ids: string[], walls: { center: Vec3; size: Vec3 }[] = []): PickScene {
  const list = ids.map(box);
  return {
    boxes: () => list,
    hidden: (o, d, far) => walls.some((w) => (rayBox(o, d, w.center, w.size) ?? Infinity) < far),
    hotspot(o, d) {
      let best = null as ReturnType<PickScene["hotspot"]>;
      for (const h of list) {
        const t = rayBox(o, d, h.center, h.size);
        if (t !== null && t > 0 && (!best || t < best.distance)) best = { id: h.id, distance: t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
      }
      return best;
    },
  };
}

describe("pickHotspot", () => {
  it("finds what is under the pointer, on a portrait screen too", () => {
    for (const s of [size, { width: 390, height: 844 }]) {
      const v = viewAt(217, s);
      const hit = pickHotspot(boxes(["mirror", "mirror-censer"]), v, ndcOf(v, box("mirror").center), null);
      expect(hit?.id).toMatch(/^mirror/);
    }
    const v = viewAt(93);
    expect(pickHotspot(boxes(["gate"]), v, [-0.98, 0.98], null)).toBeNull();
  });

  it("does not pick through scenery", () => {
    const v = viewAt(93);
    const at = ndcOf(v, box("gate").center);
    const wall = { center: [0, 50, 40] as Vec3, size: [60, 60, 1] as Vec3 };
    expect(pickHotspot(boxes(["gate"]), v, at, null)?.id).toBe("gate");
    expect(pickHotspot(boxes(["gate"], [wall]), v, at, null)).toBeNull();
  });

  it("picks a small far item from close by, unless something hides it", () => {
    const project = meta.hotspots.find((h) => h.id.startsWith("project:"))!;
    const hold = camera.holds.find((h) => h.id === "forge")!;
    const v = viewAt(hold.frame);
    const at = ndcOf(v, project.center);
    const beside: [number, number] = [at[0] + (20 * 2) / size.width, at[1]];
    const empty: PickScene = { ...boxes([]), boxes: () => [project] };
    const hit = pickHotspot(empty, v, beside, null);
    expect(hit?.id).toBe(project.id);
    expect(hit?.point).toEqual(project.center);
    expect(pickHotspot(empty, v, [at[0] + (40 * 2) / size.width, at[1]], null)).toBeNull();
    expect(pickHotspot({ ...empty, hidden: () => true }, v, beside, null)).toBeNull();
    // A landmark is never picked from beside it.
    expect(pickHotspot({ ...empty, boxes: () => [box("mirror")] }, v, beside, null)).toBeNull();
  });

  it("gives the moon only when it may be clicked, behind everything else", () => {
    const v = viewAt(27);
    const at = ndcOf(v, meta.moon!.position);
    expect(pickHotspot(boxes([]), v, at, null)).toBeNull();
    expect(pickHotspot(boxes([]), v, at, meta.moon)).toMatchObject({ id: MOON_HOTSPOT, distance: Infinity });
    expect(pickHotspot(boxes([]), v, [-0.9, -0.9], meta.moon)).toBeNull();
  });
});

describe("pickLore", () => {
  it("names the blade a hotspot holds, and a carving of its own only when nothing hides it", () => {
    const v = viewAt(93);
    const blade = meta.lore!.find((b) => b.id === "heaven-sword")!;
    const at = ndcOf(v, blade.center);
    const hot = pickHotspot(boxes(["gate-swords"]), v, at, null);
    expect(pickLore(boxes(["gate-swords"]), v, at, meta.lore!, hot)).toEqual({ id: "heaven-sword", host: "gate-swords" });
    const m = viewAt(217);
    const cliff = meta.lore!.find((b) => b.id === "cliff-of-reflection")!;
    const there = ndcOf(m, cliff.center);
    expect(pickLore(boxes([]), m, there, meta.lore!, null)).toEqual({ id: "cliff-of-reflection", host: null });
    expect(pickLore({ ...boxes([]), hidden: () => true }, m, there, meta.lore!, null)).toBeNull();
  });
});

describe("labelAnchor", () => {
  it("sits over the blade that was hit, not between the pair", () => {
    const v = viewAt(93);
    const pair = box("gate-swords");
    const left = labelAnchor(v, [-16, 47, 25], pair)!;
    const right = labelAnchor(v, [16, 47, 25], pair)!;
    expect(left[0]).toBeLessThan(size.width / 2 - 200);
    expect(right[0]).toBeGreaterThan(size.width / 2 + 200);
    expect(left[1]).toBeGreaterThanOrEqual(40);
  });

  it("is hidden while the object is behind the camera", () => {
    const v = viewAt(217);
    expect(labelAnchor(v, box("gate").center, box("gate"))).toBeNull();
  });
});

describe("the ray and the glow", () => {
  it("goes through the middle of the picture along the view", () => {
    const v = viewAt(144);
    const { origin, dir } = pointerRay(v, [0, 0]);
    expect(origin).toEqual(v.pose.p);
    expect(Math.hypot(...dir)).toBeCloseTo(1, 12);
  });

  it("pulses under the pointer, weakly on the pond, steadily with reduced motion", () => {
    const s = { hovered: null as string | null, focused: null as string | null, selected: null as string | null, reducedMotion: false };
    expect(glowTarget(s, "gate", 1)).toBe(0);
    s.hovered = "gate";
    for (let t = 0; t < 4; t += 0.1) {
      expect(glowTarget(s, "gate", t)).toBeGreaterThanOrEqual(0.5);
      expect(glowTarget(s, "gate", t)).toBeLessThanOrEqual(1);
    }
    s.hovered = "mirror-pond";
    expect(glowTarget(s, "mirror-pond", 1)).toBeLessThan(0.04);
    s.focused = "mirror-pond";
    expect(glowTarget(s, "mirror-pond", 1)).toBeGreaterThan(0.4);
    s.reducedMotion = true;
    expect(glowTarget(s, "mirror-pond", 1)).toBe(glowTarget(s, "mirror-pond", 2));
  });
});
