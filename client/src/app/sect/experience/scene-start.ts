/**
 * Starts the chosen scene: its code and its first files at the same time, from the page's very first
 * script (../sect-client.tsx). Two literal imports, so each scene is a chunk of its own and a visit
 * downloads one of them. No renderer in here.
 */
import { fetchUrl, parseCameraData, parseClouds, parseFlyerPath, parseManifest, parseMeta, resolveAsset } from "@/lib/sect/parse";
import { FlightMark } from "@/lib/sect/last-try";
import { fetchJson } from "@/lib/sect/retry";
import { parseSectParams, readTierChoice, resolveTier, sectAssetBase } from "@/lib/sect/runtime";
import { onlyLow, STAGE_SET, stageTier, type AdapterLike, type SceneKind } from "@/lib/sect/scene-choice";
import { forShape, indexFor, StageFiles } from "@/lib/sect/stage-files";
import type { SceneIndex } from "@/stage/scene/types";
import type { NewSceneData, OldSceneData, Probe, SceneData, SceneModule } from "./scene-view";

export interface SceneStart {
  kind: SceneKind;
  /** Tells the next visit how this flight went (lib/sect/last-try.ts). */
  mark: FlightMark;
  /** What the WebGPU adapter said about the machine; null: the page asks WebGL (the old scene). */
  probe: Probe | null;
  /** The scene's component. After a failed download the next call tries again. */
  view(): Promise<SceneModule>;
  /** The scene's data files. The first call takes the downloads that began with the page; later ones start over. */
  files(signal: AbortSignal): Promise<SceneData>;
}

async function oldFiles(base: string, wantFlyer: boolean, signal: AbortSignal): Promise<OldSceneData> {
  const manifest = parseManifest(await fetchJson(resolveAsset(base, "manifest.json"), signal));
  // A file with a fingerprint in the manifest is fetched under a URL that changes with its bytes.
  const file = (name: string) => fetchJson(fetchUrl(base, name, manifest.rev), signal, manifest.rev?.[name] !== undefined);
  const [camera, meta, flyer, clouds] = await Promise.all([
    file(manifest.camera),
    file(manifest.meta),
    wantFlyer && manifest.flyer && manifest.flyerPath ? file(manifest.flyerPath).catch(() => null) : Promise.resolve(null),
    // Clouds are decoration: a missing or broken file leaves the sky clear rather than failing.
    manifest.clouds ? file(manifest.clouds).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    kind: "old",
    base,
    manifest,
    camera: parseCameraData(camera),
    meta: parseMeta(meta),
    flyerPath: flyer ? parseFlyerPath(flyer) : null,
    clouds: clouds ? parseClouds(clouds) : [],
  };
}

/** `atTop`: the address leads to the start of the flight, so its files can start before the page has worked out where it opens. */
async function newFiles(base: string, atTop: boolean, low: boolean, signal: AbortSignal): Promise<NewSceneData> {
  const file = (name: string) => fetchJson(resolveAsset(base, name), signal);
  const [index, cameraRaw, metaRaw] = await Promise.all([file("scene.json"), file("camera.json"), file("meta.json")]);
  const camera = parseCameraData(cameraRaw);
  const { collision } = metaRaw as { collision?: { file: string; bytes: number; rev?: string } };
  const pick = indexFor(forShape(index as SceneIndex, window.innerWidth, window.innerHeight), low);
  const files = new StageFiles(base, pick.index, collision ?? null, signal, pick.small);
  if (atTop) files.open(camera.startFrame);
  return { kind: "new", base, camera, meta: parseMeta(metaRaw), files };
}

export function startScene(kind: SceneKind, adapter: AdapterLike | null): SceneStart {
  const { search, hash } = window.location;
  const params = parseSectParams(search);
  const base = sectAssetBase(kind === "new" ? STAGE_SET : params.set, process.env.NEXT_PUBLIC_SECT_ASSET_BASE);
  const atTop = params.frame === null && params.open === null && hash.length < 2;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const probe: Probe | null =
    kind === "new"
      ? { ok: true, coarse, tier: stageTier(adapter ?? {}, { coarsePointer: coarse, deviceMemory: nav.deviceMemory, hardwareConcurrency: nav.hardwareConcurrency }) }
      : null;
  /** The tier the page will draw at, worked out as the page does: it decides which textures and packs come. */
  const low = () => {
    // A card with little room takes the light files at any tier; the scene then draws Low (stage/sect-scene.ts).
    if (onlyLow(adapter)) return true;
    let stored = null;
    try {
      stored = readTierChoice(window.localStorage);
    } catch {
      // No storage: the probe's tier, as for the page.
    }
    return probe !== null && resolveTier({ recommended: probe.tier, stored, forced: params.tier }).tier === "low";
  };
  const load = (signal: AbortSignal): Promise<SceneData> => (kind === "new" ? newFiles(base, atTop, low(), signal) : oldFiles(base, params.flyer, signal));
  const importView = (): Promise<SceneModule> => (kind === "new" ? import("./new-scene") : import("./old-scene"));

  let kept: Storage | null = null;
  try {
    kept = window.localStorage;
  } catch {
    // Not allowed here: then the next visit knows nothing.
  }
  // Before the first download: the browser may end the page at any point from here on.
  const mark = new FlightMark(kept, kind);
  // From the first moment: a visitor who leaves while the page's code is still coming has seen no crash.
  const look = () => mark.look(!document.hidden);
  look();
  document.addEventListener("visibilitychange", look);
  window.addEventListener("pageshow", look);
  window.addEventListener("pagehide", () => mark.look(false));

  let view: Promise<SceneModule> | null = importView();
  view.catch(() => {});
  const earlyStop = new AbortController();
  let early: Promise<SceneData> | null = load(earlyStop.signal);
  early.catch(() => {});

  return {
    kind,
    mark,
    probe,
    view() {
      const now = (view ??= importView());
      now.catch(() => {
        if (view === now) view = null;
      });
      return now;
    },
    files(signal) {
      if (!early) return load(signal);
      const first = early;
      early = null;
      if (signal.aborted) earlyStop.abort(signal.reason);
      else signal.addEventListener("abort", () => earlyStop.abort(signal.reason), { once: true });
      return first;
    },
  };
}
