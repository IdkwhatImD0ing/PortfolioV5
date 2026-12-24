"use client";

/**
 * The old scene behind the page's props (scene-view.ts): three.js on WebGL 2. The global set (backdrop with
 * a reduced proxy of every area) loads first, then each area's chunk around the camera (streaming.ts);
 * SectCanvas (scene.tsx) draws them. The quality ladder steps down when frames run long
 * (lib/sect/quality.ts) and back up. Everything here loads for the old scene alone.
 */
// First of all: a ?look= (development only) is written into the look tables before any module that
// builds shaders from them loads (look-switch.ts).
import { lookMeta } from "./look-switch";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Object3D } from "three";
import { AREAS } from "@/lib/sect/areas";
import { farFullOn, parseFarParam } from "@/lib/sect/far";
import { AUTO_FRAME_BUDGET_MS, CHOICE_FRAME_BUDGET_MS } from "@/lib/sect/frame-ladder";
import { isLookingBack } from "@/lib/sect/free-look";
import { PREPARE_SLICE } from "@/lib/sect/gpu-queue";
import { LIVE_LOOK } from "@/lib/sect/live";
import { applyLook, lookFogConstants } from "@/lib/sect/look";
import { downloadFraction, type FileProgress } from "@/lib/sect/opening";
import { resolveAsset } from "@/lib/sect/parse";
import { degradeQuality, ladderCeiling, tierChange, tierQuality, upgradeQuality, type Quality } from "@/lib/sect/quality";
import { parseFloorParam } from "@/lib/sect/range-look";
import { parseSectParams, type Tier } from "@/lib/sect/runtime";
import { detailHolds } from "@/lib/sect/settle";
import type { Vec3 } from "@/lib/sect/types";
import {
  chunkFiles,
  createWorldContext,
  detailState,
  disposeSet,
  disposeWorldContext,
  globalFiles,
  loadFlyer,
  loadSet,
  loadSky,
  retuneWorld,
  startDetail,
  type LoadedSet,
  type SectData,
  type WorldContext,
} from "./assets";
import { installAreas, installFog, setForestFloor } from "./materials";
import { disposeObjects } from "./prepare";
import SectCanvas from "./scene";
import type { Probe, SceneHandle, SceneViewProps } from "./scene-view";
import { cameraStill, isMoving, sceneView, type SectStore } from "./store";
import { ChunkStreamer, streamBudget, withoutFill, type StreamBudget } from "./streaming";

/** The opening view waits at most this long for its chunks (the backdrop proxies stand in after). */
const OPENING_TIMEOUT_MS = 25000;

/** What outlives a load of the same page view (SceneViewProps.carry). */
interface Carry {
  /**
   * One strike: the first step down the quality ladder in this page view after the far areas' one
   * (Quality.farFull, which goes first and keeps everything held) ends background filling
   * (streaming.ts STREAM_BUDGETS.everything) for good. A machine short on GPU memory shows it as slow
   * frames, and the ladder's step is the only sign of that the page has. It never comes back (a step
   * up does not undo it), so the stream cannot swing between filling and dropping. Kept for the page
   * view: a world loaded again for another tier starts without filling too, and without far areas
   * in full (tierLook).
   */
  fillStruck: boolean;
}

/** The stream budget for tier `t` on this device, without background filling once it has struck out (Carry). */
function pageBudget(t: Tier, probe: Probe, struck: boolean): StreamBudget {
  const budget = streamBudget(t, probe.coarse);
  return struck ? withoutFill(budget) : budget;
}

/**
 * What the renderer does at tier `t` on this device (the ladder's top for it). High draws the far
 * areas in full (Quality.farFull) where the page holds every area: background filling, unless it
 * has struck out, or ?far= says otherwise (lib/sect/far.ts farFullOn).
 */
function tierLook(t: Tier, probe: Probe, struck: boolean): Quality {
  const holdsAll = farFullOn(pageBudget(t, probe, struck).fillTexBytes > 0, parseFarParam(window.location.search));
  return tierQuality(t, window.devicePixelRatio, { coarse: probe.coarse, appleGpu: probe.appleGpu, holdsAll });
}

/** The page's questions, answered from the streamer and the canvas's report on its last frame. */
function sceneHandle(ctx: WorldContext, streamer: ChunkStreamer, store: SectStore, setTier: SceneHandle["setTier"]): SceneHandle {
  return {
    has: (frame) => streamer.missingAt(frame).length === 0,
    aim: (frame) => void streamer.update(store.frame, frame, false),
    async whenReady(frame, ms, wanted) {
      await Promise.all(streamer.missingAt(frame).map((id) => streamer.whenReady(id, ms, wanted)));
    },
    settle(frame, opening) {
      const place = streamer.settleAt(frame, opening ? Infinity : undefined);
      const r = store.report;
      const busy: string[] = [];
      if (r.grass) busy.push("grass");
      if (r.reflection) busy.push("reflection");
      if (r.focus) busy.push("focus");
      // The detail texture: the ink waits until it has faded in, the loading screen not for its fade.
      const detail = detailState(ctx);
      if (detailHolds(detail, opening)) busy.push("detail");
      // The loading screen's wait also waits for the GPU's queue and links to empty.
      if (opening && r.gpu) busy.push("gpu");
      // What is still downloading: the loading screen's wait lets go of it (SETTLE_GATE
      // arrivingMs); fast travel's waits for it (SETTLE).
      const arriving = [...place.arriving];
      if (detail === "arriving") arriving.push("detail");
      if (r.liveArriving) arriving.push("live");
      return {
        frames: r.frames,
        chunks: place.chunks,
        leaving: place.leaving.length,
        busy,
        gpu: `${r.geometries}:${r.textures}:${r.programs}`,
        // Live light coming in at the place holds the ink a little past settled (live.tsx).
        late: r.live ? ["live"] : [],
        lateMs: LIVE_LOOK.handover.inkWaitMs,
        arriving,
      };
    },
    // One frame with nothing culled puts every mesh around the place on the GPU (scene.tsx
    // UncullOnce). Its uploads start the still count again.
    warm() {
      store.uncull = true;
    },
    loading: () => streamer.status().loading.length > 0,
    setTier,
  };
}

export default function OldScene(props: SceneViewProps) {
  const { store, data: given, probe, tier, picked, adaptive, entered, moonFromFrame, debug, debugEl, onHover, onSelect, onLore, onLookDrag, onContextLost } = props;
  if (given.kind !== "old") throw new Error("the old scene was given the new scene's files");
  const params = useMemo(() => parseSectParams(window.location.search), []);
  /** The files, with the web look's colours in the meta (lib/sect/look.ts; a ?look= also sets the sun's, the moon's and the vignette). */
  const data = useMemo<SectData>(() => ({ ...given, meta: lookMeta(applyLook(given.meta)) }), [given]);
  /** The page's side as of the last render, for the load and the ladder (which outlive a render). */
  const live = useRef(props);
  live.current = props;
  const carry = props.carry as { current: Carry | undefined };
  carry.current ??= { fillStruck: false };
  const struck = carry.current;

  const [ctx, setCtx] = useState<WorldContext | null>(null);
  const [globalSet, setGlobalSet] = useState<LoadedSet | null>(null);
  const [streamer, setStreamer] = useState<ChunkStreamer | null>(null);
  /** Resident chunks in flight order (a new array whenever the streamer changes anything). */
  const [chunks, setChunks] = useState<LoadedSet[]>([]);
  const [flyer, setFlyer] = useState<{ object: Object3D; lit: number } | null>(null);
  const [openingIds, setOpeningIds] = useState<string[] | null>(null);
  const [openingTimedOut, setOpeningTimedOut] = useState(false);
  const [rendered, setRendered] = useState(false);

  /**
   * The tier the renderer's settings are for. A live change moves it (desktop Medium and High share the
   * textures and the pipeline); any other needs a new scene.
   */
  const shownTier = useRef(tier);
  const [quality, setQuality] = useState<Quality>(() => tierLook(tier, probe, struck.fillStruck));
  /** The shown tier's own quality: the ladder steps down from it. */
  const [tierCeiling, setTierCeiling] = useState<Quality>(quality);
  /** Times a ladder step turned live light off since the tier's ceiling was set (ladderCeiling). */
  const [liveOffs, setLiveOffs] = useState(0);
  /**
   * Where the ladder climbs back to, in onClimb and the scene's climb maths: the tier's own quality,
   * without live light once the ladder has turned it off LIVE_LIGHT_TRIES times.
   */
  const ceiling = useMemo(() => ladderCeiling(tierCeiling, liveOffs), [tierCeiling, liveOffs]);
  /** The quality the ladder steps from: the one shown, or a step taken that React has not rendered yet. */
  const ladderNow = useRef(quality);
  ladderNow.current = quality;
  /** The world being built or shown (set as soon as it exists, before React has it). */
  const world = useRef<{ ctx: WorldContext; streamer: ChunkStreamer } | null>(null);

  /**
   * The renderer at tier `t`'s own settings (the ladder starts over from there, live light's tries too);
   * far areas in full only while filling has not struck out. False: the texture set or the pipeline
   * differs, which needs a new world.
   */
  const setTier = useCallback(
    (t: Tier): boolean => {
      const change = tierChange(shownTier.current, t, window.devicePixelRatio, probe.coarse);
      if (change === "restart") return false;
      shownTier.current = t;
      const q = tierLook(t, probe, struck.fillStruck);
      ladderNow.current = q;
      setQuality(q);
      setTierCeiling(q);
      setLiveOffs(0);
      const w = world.current;
      if (change === "live" && w) {
        retuneWorld(w.ctx, t);
        w.streamer.setBudget(pageBudget(t, probe, struck.fillStruck));
      }
      return true;
    },
    [probe, struck],
  );

  // The global set and the chunks the opening view needs, together, with the sky beside them; the
  // detail texture once the opening files are in. The cleanup cancels the downloads and frees the world.
  useEffect(() => {
    const ac = new AbortController();
    let made: { ctx: WorldContext; streamer: ChunkStreamer; global: LoadedSet | null; flyer: Object3D | null } | null = null;
    (async () => {
      try {
        installFog(lookFogConstants(data.meta));
        // The stops' footprints, which the range look leaves alone (lib/sect/range-look.ts).
        installAreas(data.meta.areas);
        setForestFloor(parseFloorParam(window.location.search));
        // The sky downloads beside the scene files rather than before them: it is small, and in long
        // before the first set is prepared (which reads it).
        const skyLoad = loadSky(data.meta.sky.texture ? resolveAsset(data.base, data.meta.sky.texture) : null);
        const t = shownTier.current;
        const q = tierQuality(t, window.devicePixelRatio, { coarse: probe.coarse });
        const c = createWorldContext(data, null, {
          shadows: q.post && q.msaa > 0,
          alphaToCoverage: q.post ? q.msaa > 0 : true,
          lowTextures: q.lowTextures,
          tier: t,
          deferDetail: true,
        });
        // A set's preparation takes bigger slices of the main thread while nothing of the scene shows.
        c.sliceMs = () => PREPARE_SLICE[sceneView(store)];
        // Phones and tablets keep only the area they are in (the backdrop's proxies stand in for the rest).
        const st: ChunkStreamer = new ChunkStreamer(
          c,
          () => {
            if (!ac.signal.aborted) setChunks(st.list());
          },
          pageBudget(t, probe, struck.fillStruck),
        );
        made = { ctx: c, streamer: st, global: null, flyer: null };
        world.current = { ctx: c, streamer: st };
        live.current.onScene(sceneHandle(c, st, store, setTier));
        const opening = st.needAt(store.frame);
        const gFiles = globalFiles(data.manifest, c.lowTextures);
        // Progress by bytes over the opening files, the manifest's figures standing in for sizes not
        // known yet (lib/sect/opening.ts downloadFraction). 1 only once every opening file has all its
        // bytes (decoding, uploading and compiling follow): the line is free then, and the detail
        // texture starts downloading.
        const files = new Map<string, FileProgress>();
        const group = (list: readonly string[], bytes: number) => ({
          files: list.map((x) => {
            const f: FileProgress = { loaded: 0, total: 0, done: false };
            files.set(resolveAsset(data.base, x), f);
            return f;
          }),
          bytes,
        });
        const groups = [
          group(gFiles, 0),
          ...opening.map((id) => {
            const ch = data.manifest.chunks.find((x) => x.id === id);
            return ch ? group(chunkFiles(ch, c.lowTextures), c.lowTextures ? (ch.bytesLow ?? ch.bytes) : ch.bytes) : group([], 0);
          }),
        ];
        let filesIn = false;
        const report = () => {
          if (ac.signal.aborted) return;
          const all = [...files.values()].every((f) => f.done || (f.total > 0 && f.loaded >= f.total));
          if (all && !filesIn) {
            filesIn = true;
            startDetail(c);
          }
          live.current.onProgress(all ? 1 : Math.min(downloadFraction(groups), 0.999));
        };
        const io = {
          onBytes: (url: string) => (loaded: number, total: number) => {
            const f = files.get(url);
            if (!f) return;
            f.loaded = loaded;
            if (total > 0) f.total = total;
            report();
          },
          onFileDone: (url: string) => {
            const f = files.get(url);
            if (f) f.done = true;
            report();
          },
        };
        // The opening files start downloading now, before the sky is in and React has the world.
        st.update(store.frame, store.frame, false, io);
        const sets = Promise.all([
          loadSet(c, "global", null, gFiles, { signal: ac.signal, ...io }),
          params.flyer ? loadFlyer(c, ac.signal) : Promise.resolve(null),
        ]);
        // Awaited below, after the sky: a failure meanwhile is not an unhandled rejection.
        sets.catch(() => {});
        const sky = await skyLoad;
        if (ac.signal.aborted) sky?.dispose();
        ac.signal.throwIfAborted();
        c.sky = sky;
        setCtx(c);
        setStreamer(st);
        setOpeningIds(opening);
        const [g, fl] = await sets;
        if (ac.signal.aborted) {
          // Cancelled just after they arrived: nothing else will free them.
          disposeSet(c, g);
          if (fl) disposeObjects([fl.object], new Set([c.waterfallMaterial]));
        }
        ac.signal.throwIfAborted();
        made.global = g;
        made.flyer = fl?.object ?? null;
        st.setGlobalTris(g.tris);
        setGlobalSet(g);
        setFlyer(fl);
      } catch (e) {
        if (!ac.signal.aborted) live.current.onFailed(e);
      }
    })();
    return () => {
      ac.abort();
      if (!made) return;
      // Free the GPU memory when the scene goes away.
      if (world.current?.ctx === made.ctx) world.current = null;
      live.current.onScene(null);
      made.streamer.dispose();
      if (made.global) disposeSet(made.ctx, made.global);
      if (made.flyer) disposeObjects([made.flyer], new Set([made.ctx.waterfallMaterial]));
      disposeWorldContext(made.ctx);
      // The streamer's callbacks close over this scope, and an old React closure can keep the
      // streamer a while after a reload: it must not keep the old world's sets with it.
      made = null;
    };
  }, [data, store, probe, params, struck, setTier]);

  // The opening view waits for its chunks, but not forever.
  useEffect(() => {
    if (!ctx || rendered) return;
    const t = window.setTimeout(() => setOpeningTimedOut(true), OPENING_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [ctx, rendered]);

  // The detail texture waits for the opening files; an opening that went on without one of them
  // (the timeout) starts it now.
  useEffect(() => {
    if (rendered && ctx) startDetail(ctx);
  }, [rendered, ctx]);

  // Stream chunks around the camera. Nothing loads or drops while the page view covers the flight.
  useEffect(() => {
    if (!streamer) return;
    // Looking back at rest: once the view has come to rest turned round, the area behind may load
    // (desktops: the phone budget has no look-back slot). It stays until the camera moves on, so
    // turning to and fro at a stop does not load and drop it again and again.
    let lookingBack = false;
    const tick = () => {
      if (store.paused) return;
      // Until the opening view is up, plan as a stop at the shown frame: only the area it lands in
      // loads (the next area would share its bandwidth and delay the first picture). Waiting for Enter,
      // the scene is up and still: the next areas stream in as at any stop. A far jump that is
      // gathering wins over a flight still under way (End pressed during a J flight).
      const target = store.gatherFrame ?? (store.flight ? store.flight.toFrame : rendered ? null : store.frame);
      if (!rendered || isMoving(store) || target !== null) lookingBack = false;
      else if (isLookingBack(store.look) && cameraStill(store)) lookingBack = true;
      // Background loads (a strong desktop's budget) only once the visitor is in: the loading
      // screen's wait for the first stop never shares the line with them.
      streamer.fillOpen = entered;
      streamer.update(store.frame, target, rendered && !isMoving(store), undefined, lookingBack);
    };
    tick();
    const id = window.setInterval(tick, 150);
    return () => clearInterval(id);
  }, [streamer, store, rendered, entered]);

  // Dropped chunks leave the scene in the commit that follows; free them after it.
  useEffect(() => {
    streamer?.flushDisposals();
  }, [streamer, chunks]);

  const openingReady =
    openingTimedOut ||
    (openingIds !== null && streamer !== null && openingIds.every((id) => streamer.isReady(id) || streamer.status().failed.includes(id)));
  const onRendered = useCallback(() => {
    setRendered(true);
    live.current.onRendered();
  }, []);

  // The quality ladder (scene.tsx Driver). For a tier the visitor picked it is a safety net only:
  // under 25 fps (not 50) and only the resolution steps down, so High still looks like High (and
  // they can pick a lower tier themselves). Either way it climbs back once frames have room again.
  // ?tier= keeps it off.
  // A step is worked out from ladderNow here, not inside a state updater: React runs updaters twice
  // in development, and the live light count would go up twice for one step.
  // `down`: a step down. The far areas' step (Quality.farFull, the first) only puts them back to
  // their stand-ins: every area stays held. The first other step down ends background filling
  // (Carry.fillStruck): the live stream drops at its next update what its window does not hold, which
  // gives that memory back. So on a slow machine: stand-ins first, then the strike as before.
  const stepLadder = useCallback(
    (next: Quality | null, down = false) => {
      if (next) {
        const farStep = ladderNow.current.farFull === true && next.farFull !== true;
        if (down && !farStep && !struck.fillStruck) {
          struck.fillStruck = true;
          world.current?.streamer.setBudget(pageBudget(shownTier.current, probe, true));
        }
        if (ladderNow.current.liveLight && !next.liveLight) setLiveOffs((n) => n + 1);
        ladderNow.current = next;
        setQuality(next);
      }
      return ladderNow.current;
    },
    [probe, struck],
  );
  const onDegrade = useCallback(
    (cadenceMs: number | null) => {
      stepLadder(degradeQuality(ladderNow.current, window.devicePixelRatio, { keepLook: live.current.picked, cadenceMs }), true);
    },
    [stepLadder],
  );
  const onClimb = useCallback(() => {
    stepLadder(upgradeQuality(ladderNow.current, ceiling, window.devicePixelRatio));
  }, [stepLadder, ceiling]);
  // Development or ?debug=1: window.__sectLadder steps the ladder by hand with the same calls (down
  // as for a tier the page picked, up toward the same ceiling), to check a step in a browser.
  useEffect(() => {
    if (!debug && process.env.NODE_ENV === "production") return;
    const hook = {
      quality: () => ladderNow.current,
      ceiling: () => ceiling,
      down: () => stepLadder(degradeQuality(ladderNow.current, window.devicePixelRatio, { keepLook: false, cadenceMs: null }), true),
      up: () => stepLadder(upgradeQuality(ladderNow.current, ceiling, window.devicePixelRatio)),
    };
    const w = window as unknown as { __sectLadder?: typeof hook };
    w.__sectLadder = hook;
    return () => {
      if (w.__sectLadder === hook) delete w.__sectLadder;
    };
  }, [debug, ceiling, stepLadder]);

  const anchors = useMemo<Vec3[]>(() => {
    const out: Vec3[] = [];
    for (const a of AREAS) {
      const p = data.meta.areas.find((x) => x.id === a.id)?.anchor ?? data.meta.hotspots.find((x) => x.id === a.id)?.center;
      if (p) out.push(p);
    }
    return out;
  }, [data]);

  if (!ctx) return null;
  return (
    <SectCanvas
      store={store}
      meta={data.meta}
      ctx={ctx}
      global={globalSet}
      chunks={chunks}
      streamer={streamer}
      flyer={flyer?.object ?? null}
      flyerLit={(flyer?.lit ?? 0) > 0}
      flyerPath={data.flyerPath}
      clouds={data.clouds}
      anchors={anchors}
      moonFromFrame={moonFromFrame}
      quality={quality}
      ceiling={ceiling}
      adaptive={adaptive}
      frameBudgetMs={picked ? CHOICE_FRAME_BUDGET_MS : AUTO_FRAME_BUDGET_MS}
      baked={data.manifest.baked}
      debug={debug}
      debugEl={debugEl}
      openingReady={openingReady}
      onHover={onHover}
      onSelect={onSelect}
      onLore={onLore}
      onLookDrag={onLookDrag}
      onRendered={onRendered}
      onDegrade={onDegrade}
      onClimb={onClimb}
      onContextLost={onContextLost}
    />
  );
}
