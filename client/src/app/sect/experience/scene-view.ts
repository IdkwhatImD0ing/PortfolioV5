/**
 * What the page and a scene say to each other. The page mounts one component, the old scene's
 * (old-scene.tsx) or the new one's (new-scene.tsx), hands it the store (store.ts) and these props, and
 * asks it a few questions through SceneHandle. The page has no three.js and no WebGPU: this file and
 * scene-start.ts are all it knows of either scene.
 */
import type { ComponentType, RefObject } from "react";
import type { LoreHit } from "@/lib/sect/lore";
import type { SceneSettle } from "@/lib/sect/settle";
import type { Tier } from "@/lib/sect/runtime";
import type { StageFiles } from "@/lib/sect/stage-files";
import type { CameraData, CloudPuff, FlyerPath, SectManifest, SectMeta } from "@/lib/sect/types";
import type { SectStore } from "./store";

/** What the page found out about this machine before it chose a tier. */
export interface Probe {
  /** This machine can draw the chosen scene at all. */
  ok: boolean;
  /** The probe's pick (the picker's "Recommended"). */
  tier: Tier;
  /** A touch screen (phones, tablets). */
  coarse: boolean;
  /** Safari's "Apple GPU" (lib/sect/runtime.ts isAppleGpu): the old scene's Medium starts sharper there. */
  appleGpu?: boolean;
}

/** The small files that come first. The page reads the camera and the meta; the rest is the scene's own. */
interface SceneFilesBase {
  /** Folder of the scene's files. */
  base: string;
  camera: CameraData;
  meta: SectMeta;
}
export interface OldSceneData extends SceneFilesBase {
  kind: "old";
  manifest: SectManifest;
  flyerPath: FlyerPath | null;
  clouds: CloudPuff[];
}
export interface NewSceneData extends SceneFilesBase {
  kind: "new";
  /** The downloads for the first picture, already under way. */
  files: StageFiles;
}
export type SceneData = OldSceneData | NewSceneData;

/** What the page asks of the scene. */
export interface SceneHandle {
  /** Everything the view at this film frame needs is on the GPU (or has been given up on). */
  has(frame: number): boolean;
  /** A jump is about to land at this film frame: load for it first. */
  aim(frame: number): void;
  /** Resolves once has(frame), after `ms`, or once `wanted` says no. Never rejects. */
  whenReady(frame: number, ms: number, wanted: () => boolean): Promise<void>;
  /** What is still missing there. `opening`: every part the first view draws, not only the place and its neighbours. */
  settle(frame: number, opening: boolean): SceneSettle;
  /** All of it has arrived: draw once with nothing left out, so a look round afterwards uploads nothing. */
  warm?(): void;
  /** Something is downloading. */
  loading(): boolean;
  /** MB on the graphics card, where the scene counts them. */
  cardMB?(): number;
  /** False: this tier needs a new scene (the page takes this one down and makes another). */
  setTier(tier: Tier, picked: boolean): boolean;
}

export interface SceneViewProps {
  store: SectStore;
  data: SceneData;
  probe: Probe;
  tier: Tier;
  /** The visitor picked the tier: keep its look when frames run long. */
  picked: boolean;
  /** False for ?tier= and ?frame= captures: never change quality by itself. */
  adaptive: boolean;
  /** The visitor is in (past "Enter"): files the first picture did not need may come now. */
  entered: boolean;
  /** The moon starts a call from this film frame on (the summit), or never. */
  moonFromFrame: number | null;
  debug: boolean;
  /** ?debug=1: the readout's box. */
  debugEl: RefObject<HTMLDivElement | null>;
  /** Survives a new load of the same page view: what a scene wants to remember between two. */
  carry: { current: unknown };
  /** The scene can be asked things from now on; null once it has gone. */
  onScene(scene: SceneHandle | null): void;
  /** Share of everything the first picture needs, 0 to 1, by bytes. 1: all here, now being built. */
  onProgress(done: number): void;
  /** The opening view has been drawn. */
  onRendered(): void;
  /** The hotspot under the pointer and where its label goes (CSS px), or null for the place when it is behind the camera. */
  onHover(id: string | null, at: readonly [number, number] | null): void;
  onSelect(id: string): void;
  /**
   * The Jin Yong reference under the pointer (meta.json "lore", lib/sect/lore.ts), or null, after
   * every pick ("hover") and on a tap of a touch screen ("tap"). Never a click target: a hotspot
   * always wins the pointer, and a reference whose `host` is the hovered hotspot only lends that
   * hotspot's label its name.
   */
  onLore(hit: LoreHit | null, how: "hover" | "tap"): void;
  /** A drag on the view has just started turning it (free look). */
  onLookDrag(): void;
  /** The scene cannot go on (its files or its set-up failed). */
  onFailed(error: unknown): void;
  /** The graphics device went away. */
  onContextLost(): void;
}

export interface SceneModule {
  default: ComponentType<SceneViewProps>;
}
