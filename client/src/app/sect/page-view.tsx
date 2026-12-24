"use client";

/**
 * The sect as the one-page view only (?view=page, or when the browser asks to save data): every area's
 * content, the voice orb, and a link to the flight. Also where the last flight was cut off (last-try.ts). No three.js and no scene download: when the page
 * view was chosen for the visitor, only the small manifest comes, for the size of what was skipped.
 */
import { useCallback, useEffect, useState } from "react";
import { commandTarget } from "@/lib/sect/content";
import { flightHref, skippedNote, type StartReason } from "@/lib/sect/content-start";
import { askAgain, readTry, tryLine } from "@/lib/sect/last-try";
import { openingMegabytes } from "@/lib/sect/opening";
import { stageMegabytes } from "@/lib/sect/stage-files";
import { resolveAsset } from "@/lib/sect/parse";
import { parseSectParams, sectAssetBase } from "@/lib/sect/runtime";
import { askedScene, STAGE_SET } from "@/lib/sect/scene-choice";
import { ContentFallback, hotspotTarget, type ContentTarget } from "./content";
import { SectVoice, startTalk, useVoiceRouting } from "./experience/voice";

/** What this browser remembers, or null where it may not. */
const shelf = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export default function PageView({ reason }: { reason: StartReason }) {
  const [view, setView] = useState<{ initial: ContentTarget | null; key: number }>(() => {
    const open = new URLSearchParams(window.location.search).get("open");
    return { initial: open ? hotspotTarget(open) : null, key: 0 };
  });

  // The voice agent and the orb's chips move this page, as they move the flight.
  useVoiceRouting((cmd) => {
    const t = commandTarget(cmd);
    if (t) setView((v) => ({ initial: t, key: v.key + 1 }));
  });

  const talk = useCallback(() => {
    startTalk();
  }, []);

  // The size of the flight's first download, from the manifest (phones load the smaller textures).
  const [megabytes, setMegabytes] = useState<number | null>(null);
  useEffect(() => {
    if (reason === "asked" || reason === "cut-off") return;
    const ac = new AbortController();
    const stage = askedScene(window.location.search) === "new";
    const base = sectAssetBase(stage ? STAGE_SET : parseSectParams(window.location.search).set, process.env.NEXT_PUBLIC_SECT_ASSET_BASE);
    const low = window.matchMedia("(pointer: coarse)").matches;
    fetch(resolveAsset(base, stage ? "scene.json" : "manifest.json"), { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((raw: unknown) => setMegabytes(stage ? stageMegabytes(raw, low) : openingMegabytes(raw, low)))
      .catch(() => {});
    return () => ac.abort();
  }, [reason]);
  const why = skippedNote(reason, megabytes);
  const debug = parseSectParams(window.location.search).debug;

  const note = (
    <>
      {why ? `${why} ` : null}
      <a href={flightHref(window.location.search, window.location.hash)} onClick={() => askAgain(shelf(), Date.now())}>
        {reason === "asked" ? "See it as the 3D flight" : reason === "cut-off" ? "Try the flight again" : "Load the 3D flight anyway"}
      </a>
      {/* ?debug=1: how far the last flight came, for a picture of the screen. */}
      {debug && <span className="block pt-2 text-xs opacity-70">{tryLine(readTry(shelf(), Date.now())) || "no flight on this device lately"}</span>}
    </>
  );

  return (
    <>
      <ContentFallback key={view.key} initial={view.initial} onTalk={talk} note={note} />
      <SectVoice />
    </>
  );
}
