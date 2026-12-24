"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { POSTER_SCRIPT, SUMMARY_ID, startView, type NetworkHint, type StartReason } from "@/lib/sect/content-start";
import { groundTry, mayFly, readTry } from "@/lib/sect/last-try";
import { firstScene, newSceneAdapter } from "@/lib/sect/scene-choice";
import { brushFont } from "./brush-font";
import { startScene, type SceneStart } from "./experience/scene-start";
import { LoadingScreen } from "./loading-screen";

function Veil() {
  return <LoadingScreen progress={0} label="Loading the sect" />;
}

/** The flight's veil before its code is here: the graphics picker's and the sound prompt's places are kept. */
function FlightVeil() {
  return <LoadingScreen progress={0} label="Loading the sect" quality="reserve" sound="reserve" poster />;
}

// Three chunks: the page (no renderer in it), and one for each scene (scene-start.ts imports the chosen
// one). None of them loads for the page view.
const importFlight = () => import("./experience/sect-experience");
const SectExperience = dynamic(importFlight, { ssr: false, loading: FlightVeil });
const PageView = dynamic(() => import("./page-view"), { ssr: false, loading: Veil });

type Start = { view: "page"; reason: StartReason } | { view: "flight"; scene: SceneStart };

export function SectClient() {
  // Decided after mount (the server renders the veil either way): ?view=page, or a browser that asks
  // to save data, starts in the page view and never downloads the scene.
  const [start, setStart] = useState<Start | null>(null);
  const begun = useRef(false);
  useEffect(() => {
    // The portfolio as text (summary.tsx) is for crawlers and for no JavaScript. With scripts it is
    // out of sight already; inert also takes it out of the tab order and the accessibility tree.
    document.getElementById(SUMMARY_ID)?.setAttribute("inert", "");
    // Once: in development React runs an effect twice, and the downloads must not start twice.
    if (begun.current) return;
    begun.current = true;
    const nav = navigator as Navigator & { connection?: NetworkHint; gpu?: Parameters<typeof newSceneAdapter>[0] };
    const v = startView(window.location.search, nav.connection);
    if (v.view === "page") {
      setStart(v);
      return;
    }
    // The last flight here was cut off, by a browser short of memory most likely: the same again would end the same way.
    let kept: Storage | null = null;
    try {
      kept = window.localStorage;
    } catch {
      // Not allowed here: then nothing is known of it.
    }
    if (!mayFly(readTry(kept, Date.now()), window.matchMedia("(pointer: coarse)").matches)) {
      groundTry(kept, Date.now());
      setStart({ view: "page", reason: "cut-off" });
      return;
    }
    importFlight().catch(() => {
      // The page's own load of it says so.
    });
    // The new scene needs a card it can use, and that is asked before either scene's code: a visit
    // never downloads both.
    let shelf: Storage | null = null;
    try {
      shelf = window.sessionStorage;
    } catch {
      // Not allowed here: then nothing is remembered.
    }
    if (firstScene(window.location.search, shelf) === "old") setStart({ view: "flight", scene: startScene("old", null) });
    else void newSceneAdapter(nav.gpu).then((a) => setStart({ view: "flight", scene: startScene(a ? "new" : "old", a) }));
  }, []);
  return (
    // The brush font's variable (brush-font.ts) is set here, so every overlay, reader and veil has it.
    <div className={`sect-root ${brushFont.variable}`}>
      {/* Before the first paint: the default start shows the poster still behind the veil at once
          (lib/sect/content-start.ts). Only the server's copy runs; the flight takes over the
          attribute once it is here. */}
      <script dangerouslySetInnerHTML={{ __html: POSTER_SCRIPT }} suppressHydrationWarning />
      {start === null ? <FlightVeil /> : start.view === "page" ? <PageView reason={start.reason} /> : <SectExperience start={start.scene} />}
    </div>
  );
}
