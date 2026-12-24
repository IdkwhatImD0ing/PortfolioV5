"use client";

/**
 * The new scene behind the page's props (scene-view.ts): a canvas for the stage's own WebGPU renderer
 * (src/stage/sect-scene.ts) and the glue around it. One loop owns time: each display frame it steps the
 * flight (flight-rig.ts), works out the view, decides whether to draw (draw-rule.ts) and hands the scene
 * plain numbers. The pointer, the labels and free look are the old scene's too (hotspot-pointer.ts,
 * look-input.ts).
 *
 * React draws only the box. The canvas is made by hand, a fresh one each time: a canvas keeps the device it
 * was first given, so the second mount of development's strict mode, and a scene made again after the
 * card dropped it, both need their own.
 */
import { useEffect, useRef } from "react";
import { damp } from "@/lib/sect/runtime";
import type { Vec3 } from "@/lib/sect/types";
import { createSectScene, type SceneFrame, type SectScene } from "@/stage/sect-scene";
import { createDrawClock, createPace, drawStep, INPUT_EVENTS } from "./draw-rule";
import { cameraPose, publishFlight, stepFlight, type ViewSize } from "./flight-rig";
import { createHotspotPointer } from "./hotspot-pointer";
import { attachLookInput } from "./look-input";
import { glowTarget, type PickScene, type PickView } from "./picking";
import type { SceneHandle, SceneViewProps } from "./scene-view";
import { cameraStill, wake } from "./store";

/** How fast a hotspot's glow comes and goes (lib/sect/runtime.ts damp). */
const GLOW_RATE = 10;
/** How often a waiting jump asks whether its place is here (ms). */
const ASK_MS = 60;
/** A hit this much (m) before a hotspot's own surface hides it. */
const HIDES_M = 0.3;

export default function NewScene(props: SceneViewProps) {
  const { store, data, debug, debugEl } = props;
  if (data.kind !== "new") throw new Error("the new scene was given the old scene's files");
  const { files, meta } = data;
  const box = useRef<HTMLDivElement>(null);
  /** The page's side as of its last render: the loop outlives renders. */
  const live = useRef(props);
  live.current = props;

  useEffect(() => {
    const host = box.current!;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", width: "100%", height: "100%", display: "block" });
    host.append(canvas);

    const stop = new AbortController();
    let scene: SectScene | null = null;
    /** The tier the scene is being made for, or drawn at. */
    let tier = live.current.tier;
    let rendered = false;
    const size: ViewSize = { width: Math.max(1, host.clientWidth), height: Math.max(1, host.clientHeight) };
    const view: PickView = { pose: cameraPose(store, size), size };
    files.arrived("code");

    const fail = (e: unknown) => {
      if (!stop.signal.aborted) live.current.onFailed(e);
    };
    createSectScene(canvas, {
      files,
      meta,
      tier,
      picked: live.current.picked,
      adaptive: live.current.adaptive,
      frame: store.frame,
      debug,
      signal: stop.signal,
      on: {
        firstPicture() {
          rendered = true;
          live.current.onRendered();
        },
        wake: (ms) => wake(store, ms),
        failed: fail,
        lost: () => live.current.onContextLost(),
      },
    }).then((s) => {
      // Gone while it was being made.
      if (stop.signal.aborted) return s.dispose();
      scene = s;
      // A tier picked meanwhile.
      if (live.current.tier !== tier) s.setTier((tier = live.current.tier), live.current.picked);
      measure();
    }, fail);

    // --- what the page may ask --------------------------------------------------------------------
    const handle: SceneHandle = {
      has: (frame) => scene?.has(frame) ?? false,
      // The scene loads for the flight's end by itself (SceneFrame.toFrame).
      aim: () => {},
      whenReady: (frame, ms, wanted) =>
        new Promise((resolve) => {
          const until = performance.now() + ms;
          const ask = () => {
            if (stop.signal.aborted || handle.has(frame) || performance.now() >= until || !wanted()) resolve();
            else setTimeout(ask, ASK_MS);
          };
          ask();
        }),
      settle: (frame, opening) => scene?.settle(frame, opening) ?? { frames: 0, chunks: [], leaving: 0, busy: ["scene"], gpu: "", late: [], lateMs: 0, arriving: [] },
      loading: () => scene?.loading() ?? true,
      cardMB: () => scene?.cardMB() ?? 0,
      setTier(t, picked) {
        // Without a scene yet, the one being made takes it (above), unless its files are another tier's.
        if (scene ? !scene.setTier(t, picked) : files.small !== null && files.small !== (t === "low")) return false;
        tier = t;
        return true;
      },
    };
    live.current.onScene(handle);

    // --- the pointer ------------------------------------------------------------------------------
    // The box takes the input, not the canvas: on a portrait screen the canvas is taller than the view.
    const boxes = new Map(meta.hotspots.map((h) => [h.id, h]));
    /** The last ray's answer: what is hidden is asked of the same ray right after what it hit. */
    let asked: { key: string; hit: ReturnType<SectScene["raycast"]> } = { key: "", hit: null };
    const first = (o: Vec3, d: Vec3) => {
      const key = `${o.join()}|${d.join()}`;
      if (asked.key !== key) asked = { key, hit: scene?.raycast(o, d) ?? null };
      return asked.hit;
    };
    const solids: PickScene = {
      hotspot(o, d) {
        const hit = first(o, d);
        if (!hit?.id) return null;
        return { id: hit.id, distance: hit.distance, point: [o[0] + d[0] * hit.distance, o[1] + d[1] * hit.distance, o[2] + d[2] * hit.distance] };
      },
      hidden: (o, d, distance) => (first(o, d)?.distance ?? Infinity) < distance - HIDES_M,
      boxes: () => boxes.values(),
    };
    const pointer = createHotspotPointer({
      el: host,
      store,
      lore: meta.lore ?? [],
      scene: () => solids,
      view: () => view,
      box: (id) => boxes.get(id),
      moon: () => scene?.moon(store.frame, view.pose.p) ?? null,
      moonFromFrame: () => live.current.moonFromFrame,
      tap: (id, at) => scene?.tap(id, at) ?? false,
      stir: (origin, dir, hard) => scene?.stir(origin, dir, hard),
      poke: (origin, dir) => scene?.poke(origin, dir),
      offers: (origin, dir) => scene?.offers(origin, dir) ?? null,
      onHover: (id, at) => live.current.onHover(id, at),
      onSelect: (id) => live.current.onSelect(id),
      onLore: (hit, how) => live.current.onLore(hit, how),
    });
    const detachLook = attachLookInput(host, store, () => view.pose.fovY, () => live.current.onLookDrag());

    // --- size -------------------------------------------------------------------------------------
    const measure = () => {
      size.width = Math.max(1, host.clientWidth);
      size.height = Math.max(1, host.clientHeight);
      scene?.resize(size.width, size.height, window.devicePixelRatio || 1);
      wake(store, 300);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    // The window on another screen, or the page zoomed: matches only this ratio, so it speaks once, then again
    // for the next.
    let ratio: MediaQueryList | null = null;
    const watchRatio = () => {
      ratio?.removeEventListener("change", watchRatio);
      ratio = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      ratio.addEventListener("change", watchRatio);
      measure();
    };
    watchRatio();

    // --- the loop ---------------------------------------------------------------------------------
    const clock = createDrawClock(store, performance.now());
    const pace = createPace();
    const onInput = () => {
      clock.lastInput = performance.now();
    };
    for (const e of INPUT_EVENTS) window.addEventListener(e, onInput, { passive: true, capture: true });
    const glow = new Map<string, number>();
    const stats = { fps: 0, frames: 0, since: performance.now(), draws: 0 };
    let raf = 0;
    let last = performance.now();
    let drawnAt = last;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
      last = now;
      if (store.paused) return;
      const step = drawStep(clock, store, now, { maxFps: pace(now, scene?.cardMs() ?? 0), veiled: !rendered, easy: scene?.easy() });
      if (step) {
        // The flight only moves in frames that are drawn, as its ease expects the time since the last one.
        const since = Math.min((now - drawnAt) / 1000, 0.1);
        drawnAt = now;
        stepFlight(store, since, performance.now());
        publishFlight(store);
        view.pose = cameraPose(store, size);
        view.size = size;
        pointer.frame(now / 1000);
        for (const id of boxes.keys()) {
          const target = glowTarget(store, id, now / 1000);
          const was = glow.get(id) ?? 0;
          if (target === 0 && was === 0) continue;
          const to = damp(was, target, GLOW_RATE, since);
          if (to === 0) glow.delete(id);
          else glow.set(id, to);
        }
        stats.frames++;
        stats.draws++;
      }
      if (!scene) return;
      const { pose } = view;
      const f: SceneFrame = {
        dt,
        frame: store.frame,
        toFrame: store.gatherFrame ?? store.flight?.toFrame ?? null,
        p: pose.p,
        q: pose.q,
        fovY: pose.fovY,
        shiftY: pose.shiftY,
        moving: !cameraStill(store),
        covered: store.veiled ? "veil" : store.inked ? "ink" : null,
        still: store.reducedMotion,
        glow,
      };
      scene.frame(f, step !== null);
      if (debug && now - stats.since >= 500) {
        stats.fps = (stats.frames * 1000) / (now - stats.since);
        stats.frames = 0;
        stats.since = now;
        readout();
      }
    };
    raf = requestAnimationFrame(loop);

    // --- ?debug=1 ---------------------------------------------------------------------------------
    const info = () => {
      const d = scene?.debug();
      return {
        ...d,
        calls: d?.calls ?? 0,
        triangles: d?.triangles ?? 0,
        frame: store.frame,
        stream: { resident: (d?.resident ?? []).map((id) => ({ id, ready: true, drawn: true })), loading: d?.loading ?? [], filling: [], failed: d?.failed ?? [] },
      };
    };
    const readout = () => {
      const d = scene?.debug();
      if (!debugEl.current || !d) return;
      debugEl.current.textContent = [
        `fps        ${stats.fps.toFixed(1)}`,
        `gpu        ${d.gpuMs.toFixed(2)} ms`,
        `triangles  ${d.triangles.toLocaleString("en-US")} in ${d.calls} runs`,
        `packs      ${[...d.resident.map((id) => `${id}*`), ...d.loading.map((id) => `${id}...`), ...d.failed.map((id) => `${id}!`)].join(" ")}`,
        `frame      ${store.frame.toFixed(2)}`,
        `scroll u   ${store.u.toFixed(1)} / ${store.map.totalUnits}`,
        `size       ${d.width} x ${d.height} · ${d.tier} · x${d.scale}`,
        `solids     ${d.collision}`,
      ].join("\n");
    };
    const w = window as unknown as { __sect?: unknown };
    const hook = { store, info, files, stats, scene: () => scene, view, pick: first };
    if (debug) w.__sect = hook;

    return () => {
      stop.abort();
      cancelAnimationFrame(raf);
      for (const e of INPUT_EVENTS) window.removeEventListener(e, onInput, { capture: true });
      observer.disconnect();
      ratio?.removeEventListener("change", watchRatio);
      detachLook();
      pointer.dispose();
      live.current.onScene(null);
      scene?.dispose();
      scene = null;
      canvas.remove();
      if (w.__sect === hook) delete w.__sect;
    };
  }, [store, files, meta, debug, debugEl]);

  // The box's own cursor: free look (a hotspot or a drag sets the inner one's).
  return (
    <div className="absolute inset-0 cursor-grab overflow-hidden">
      <div ref={box} className="absolute inset-0" />
    </div>
  );
}
