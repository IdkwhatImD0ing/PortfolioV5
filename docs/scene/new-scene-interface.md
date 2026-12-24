# What the page needs from the 3D scene

Written 2026-12-21 from the code at `f887cb5`. Paths are under `client/src/` unless they say otherwise.
"Page" means everything a visitor reads or presses. "Scene" means whatever draws the mountain.

Line numbers are from that commit. Names used often:

- `page` = `app/sect/experience/sect-experience.tsx`
- `scene` = `app/sect/experience/scene.tsx`
- `store` = `app/sect/experience/store.ts`
- `L/` = `lib/sect/`

## The short version

- The page and the scene already talk through one plain object, `SectStore`, plus eight callbacks. That part is good. Keep it.
- The page also reaches into the old scene's loader (`WorldContext`, `ChunkStreamer`) in about 20 places. That is the part to cut.
- Give the new scene plain numbers only: a finished camera, a frame number, a few flags. It never sees the store, React or three.js types. The contract then fits raw WebGPU, three.js or anything else.
- Nine methods and five events cover the whole UI. They are in "The interface" below. They pass the type checker against today's modules.
- Almost all UI code has no three.js in it already. Only `page`, `scene`, `assets.ts`, `materials.ts`, `prepare.ts` and `streaming.ts` tie them together.
- Four pieces of UI logic sit inside `scene.tsx` and must be moved out so both scenes share one copy: the camera rig, the free look input, hotspot picking and labels, and the rule for when to draw.

## Who owns what

| Thing | Owner |
|---|---|
| Scroll position, jumps, snap, which stop we are at | page (`SectStore`) |
| Camera path, stop framing, free look, field of view | shared pure modules in `L/`, one copy |
| Hotspot ids, labels, what a click opens | content layer (`L/content.ts`) |
| Hotspot and reference boxes | a data file that ships with each scene (`meta.json` shape) |
| Pixels, streaming, uploads, frame rate, render scale | scene |
| Tier choice (Low, Medium, High) and storing it | page |
| Stepping quality down when frames run long | scene. The page only hears about it in the debug line |

## What the page tells the scene

All of these are fields of the store today. The scene polls them.

| Name | Type | Written | Read by the scene | When |
|---|---|---|---|---|
| `targetU` | number, scroll units | page 1054, 1080, 1105, 1404, 1488 to 1497 | scene 258 to 265 | on scroll, key, jump |
| `flight` | `Flight \| null` | page 1056 to 1059, 1081, 1402, 1487 | scene 236 to 256 | start of a jump or snap glide |
| `frameOverride` | film frame or null | page 1048, 1417, 1505 (cleared), `createStore` | scene 268 | `?frame=N` until the visitor scrolls |
| `gatherFrame` | film frame or null | page 1049, 1106, 1114, 1123, 1412 | page 800 (hands it to the streamer) | a far jump is waiting for its place |
| `reducedMotion` | boolean | page 529 | scene 257, 1656, 1676, 2300, 2327 | OS setting, can change live |
| `paused` | boolean | page 1638 | scene 290, 360, 1452, 2302, 2315 | the page view covers the flight: draw nothing |
| `modal` | boolean | page 1625 | scene 2300, 2324 | a reader or the map is up: stop drawing unless woken |
| `veiled` | boolean | page 2156 | `sceneView` (store 223), scene 1013, 1099 | loading screen is up |
| `inked` | boolean | page 2171 to 2183, 2203 to 2207 | scene 1099, 1933, 2051, grass, live light | fast travel's ink covers the view |
| `focused` | hotspot id or null | page 1202, 1935, 1953, 2269 to 2273 | scene 1651, 1679 | list focus, reader highlight, voice agent |
| `selected` | hotspot id or null | page 1188, 1201, 1230, 1726 | scene 1651 | a reader opens or closes |
| `look` (yaw, pitch, press, keys) | `FreeLookState` | page 621, 1840 (portrait turn), scene 290 to 300, 334 to 463 | scene 288 to 305 | drag, arrow keys, Escape, Recentre button |
| `wakeUntil`, `hoverWakeUntil` | ms clock | `wake()`, `wakeHover()` (store 166, 171) | scene 2301, 2302 | the picture is about to change |
| `uncull` | boolean | page 2143 | scene 2527 | old scene only. Drop it |

Passed as React props to `SectCanvas` (scene 139 to 196, used at page 2421 to 2450):

| Name | What it is | New scene |
|---|---|---|
| `quality`, `ceiling`, `adaptive`, `frameBudgetMs` | the old ladder's settings | replaced by `tier`, `picked`, `adaptive` |
| `meta` | `SectMeta`: sun, moon, hotspots, references, areas | keep the shape, own file |
| `moonFromFrame` | the moon answers only from the summit on; a double click opens the voice panel, without dialling | shared picking code uses it |
| `openingReady` | the opening files are on the GPU (page 822) | inside the scene |
| `ctx`, `global`, `chunks`, `streamer`, `flyer*`, `clouds`, `anchors`, `baked` | old drawing data | gone |
| `debug`, `debugEl` | `?debug=1` and its text box | `debug` stays |

## What the scene tells the page

| Name | Type | Written | Read by the page | When |
|---|---|---|---|---|
| `store.u` | scroll units the camera shows | scene 243 to 263 | overlay loop page 1756 to 1809 (panels, title, rail, hash), 1699, 1830 | every drawn frame |
| `store.speed` | units per second | scene 244 to 265 | page 1055, 1079, 1404, 1488 (a new glide carries the speed on) | every drawn frame |
| `store.frame` | film frame | scene 269 | page 810, 2491 (map marker), music.tsx 311 | every drawn frame |
| `flight = null` and `onArrive()` | end of a jump | scene 245, 246 | openers waiting for arrival (page 1279 to 1322) | once per jump |
| `store.hovered` | hotspot id or null | scene 1635 | scene 347 (cursor), 1651 (glow) | hover pick, at most every 50 ms |
| `store.report` | `CanvasReport` | scene 1936, 2053, 2472 to 2479, grass, live | `settleAt` page 2103 to 2130 | every drawn frame |
| `onHover(id, at)` | id and label place in CSS px, or null when behind the camera | scene 1638, 1648 | page 1882 | pick, then every frame while hovered |
| `onSelect(id)` | hotspot id | scene 1564 | page 1920 | click or tap |
| `onLore(hit, how)` | a Jin Yong reference under the pointer | scene 1369, 1569, 1645 | lore-card.tsx 135 | pick or tap |
| `onLookDrag()` | the first real drag | scene 390 | page 1860 (retires the hint) | per drag |
| `onRendered()` | opening view drawn for 3 frames | scene 2689 | page 827 (moves to the Enter screen) | once per load |
| `onContextLost()` | graphics device gone | scene 2805 | page 899 | event |
| `onDegrade`, `onClimb` | old ladder steps | scene 2376, 2400, 2401 | page 868 to 876 | old scene only |

Calls the page makes on the old loader. Each needs an answer from the new scene:

| Old call | Where | What the page really asks |
|---|---|---|
| `streamer.missingAt(frame)` | page 1112, 1149 | Is this place ready? If not, go by ink |
| `streamer.whenReady(id, 12000, wanted)` | page 1120 | Wait up to 12 s for this place |
| `streamer.update(...)` | page 706, 810, 1118, 2201 | Load for where I am and where I am going |
| `streamer.settleAt(frame, around)` | page 2102 | What is still missing there? |
| `streamer.status()` | page 824, 2043 | Did a file fail? Is anything downloading? |
| `setBudget`, `retuneWorld` | page 858, 974, 975 | Change the tier in place |
| `detailState`, `startDetail` | page 683, 770, 2109 | old scene only |
| `ctx.hotspotMap.get(id).label` | page 2384 | Read it from the hotspot data instead |

One trap. `lookedBack` (shows the Recentre button) and `introUp` (hides the place row and hints) are UI state, but they are set inside the streamer's 150 ms timer (page 805, 806). Remove the streamer without moving those two lines and the Recentre button, the phone place row and the look hint break. Move them into the overlay loop at page 1744.

### Read from the DOM or the window, not the store

| Name | Written | Read |
|---|---|---|
| `body[data-sect-ready]` | page 1024 | capture and probe scripts, scene 1312 |
| `body[data-sect-modal]` | page 1628 | `sect.css`, `content.css` |
| `body[data-sect-travel]` | ink-travel.tsx 258 | `sect.css` |
| `html[data-sect-poster]` | server script (`L/content-start.ts` 75), page 779 | loading-screen.tsx 283 |
| `button[data-sect-enter]` | loading-screen.tsx | music.tsx 238, `flight-probe.mjs`, `flight-measure.mjs` |
| `.sect-map, .sect-travel, #sect-quality, .sc-scrim, .sc-page` | the overlays | scene 420: is something else using the keys? |
| canvas `touch-action: pan-y pinch-zoom`, `cursor: grab` | scene 341, 2797 | needed so a vertical swipe still scrolls |

### Data the UI reads

| Field | Used for |
|---|---|
| `camera.holds`, `frames`, `startFrame`, `frameEnd`, `refAspect` | scroll map, rail, panel sides, map marker and route, music, poster check |
| `meta.areas` (`anchor`, `frameStart`, `frameEnd`) | map seals, panel sides, music spans, moon rule |
| `meta.hotspots` (`id`, `label`, `center`, `size`) | labels, place list, map dots, picking |
| `meta.lore` | reference cards, screen reader list |
| `meta.moon` | picking the moon |

`camera.json` is 172 KB (52 KB gzipped). The four `meta` fields above are 20 KB (5 KB gzipped). The rest of `meta.json` and all of `clouds.json` is for drawing.

## The interface

Suggested home: the first block beside the new renderer, the second beside `store.ts`. This text was type-checked against the repo, together with a stand-in scene and a test that feeds `SettleWatch` from it.

```ts
// ---- what a renderer implements. Types from lib/sect only, no three.js, no React ----

/** Everything the scene is told for one display frame. Plain values: a scene never sees the store. */
export interface SceneFrame {
  /** Seconds since the last call, at most 0.1. */
  dt: number;
  /** The film frame the flight is on (27 to 1729). The day, streaming and detail go by this. */
  frame: number;
  /** Where a jump, a glide or a waiting far jump will land, or null. Load this first. */
  toFrame: number | null;
  /** The finished camera: path, stop framing, free look and field of view are already in it. */
  p: Vec3;
  q: Quat;
  fovY: number;
  /** Portrait screens: the picture sits this share of its height higher (0 or 0.2). */
  shiftY: number;
  /** The camera or the view is moving: keep every upload and build small. */
  moving: boolean;
  /** Nobody can see the canvas. Long work is free, and nothing should fade or grow in. */
  covered: "veil" | "ink" | null;
  /** Reduced motion: water, wind and cloth rest. */
  still: boolean;
  /** Gold glow by hotspot id, 0 to 1. An id that is not here has none. */
  glow: ReadonlyMap<string, number>;
}

export interface SceneHit {
  /** Metres along the ray to the first solid thing. */
  distance: number;
  /** The hotspot that thing belongs to, or null for plain scenery. */
  id: string | null;
}

/** What is still missing at a place. The page adds the clock and the view (lib/sect/settle.ts). */
export type SceneSettle = Pick<SettleSnapshot, "frames" | "chunks" | "leaving" | "busy" | "gpu" | "late" | "arriving">;

export interface SectScene {
  /** CSS pixels and the screen's pixel ratio. The scene picks its own render scale under that. */
  resize(width: number, height: number, screenDpr: number): void;
  /** Every display frame while the scene is not paused. `draw` false: stream and upload only. */
  frame(f: SceneFrame, draw: boolean): void;
  /** First solid hit of a world ray, now, on the CPU. Null: sky. */
  raycast(origin: Vec3, dir: Vec3): SceneHit | null;
  /** A click landed on a hotspot. True: the scene used it (a ripple), so the reader waits. */
  tap(id: string, point: Vec3): boolean;
  /** Everything the view at this film frame needs is on the GPU. */
  has(frame: number): boolean;
  /** `opening`: every part the first view draws, not only the place and its neighbours. */
  settle(frame: number, opening: boolean): SceneSettle;
  /** False: this tier needs a new scene (the page disposes this one and makes another). */
  setTier(tier: Tier, picked: boolean): boolean;
  /** For window.__sect and the ?debug=1 readout. */
  debug(): Record<string, unknown>;
  /** Stops downloads and frees the GPU. Never reports `lost` after this. */
  dispose(): void;
}

export interface SceneEvents {
  /** Share of everything needed for the first picture, 0 to 1, by bytes. */
  progress(done: number): void;
  /** The opening view has been drawn (three frames). */
  firstPicture(): void;
  /** The picture is about to change by itself: draw at full rate for this long. */
  wake(ms: number): void;
  failed(error: unknown): void;
  /** The graphics device went away. */
  lost(): void;
}

export interface SceneOptions {
  /** Folder of this scene's own files. */
  base: string;
  camera: CameraData;
  meta: SectMeta;
  tier: Tier;
  /** The visitor picked the tier: keep its look when frames run long. */
  picked: boolean;
  /** False for ?tier= and ?frame= captures: never change quality by itself. */
  adaptive: boolean;
  /** The film frame the page opens on. */
  frame: number;
  debug: boolean;
  signal: AbortSignal;
  on: SceneEvents;
}

export type CreateScene = (canvas: HTMLCanvasElement, opts: SceneOptions) => Promise<SectScene>;
```

```tsx
// ---- what the page mounts. The old scene and the new one each have one ----

export interface SceneViewProps extends Omit<SceneOptions, "signal" | "on" | "frame"> {
  store: SectStore;
  /** The moon answers from this frame on, or never. */
  moonFromFrame: number | null;
  onScene(scene: Pick<SectScene, "has" | "settle" | "setTier"> | null): void;
  onProgress(done: number): void;
  onRendered(): void;
  onHover(id: string | null, at: readonly [number, number] | null): void;
  onSelect(id: string): void;
  onLore(hit: LoreHit | null, how: "hover" | "tap"): void;
  onLookDrag(): void;
  onFailed(error: unknown): void;
  onContextLost(): void;
}

export interface SceneModule {
  default: ComponentType<SceneViewProps>;
}
```

### Why it is shaped this way

- **Two layers.** The old scene is a React tree. The new one should not be. A small component is the only shape both can have. The new component is a canvas plus the shared glue. It turns the store into `SceneFrame` values.
- **The page owns the camera.** Both scenes must show the same view at the same scroll position, and labels, picking and the map use the same maths. The scene only receives the result.
- **One clock.** The new component runs one `requestAnimationFrame` loop: step the flight, work out the camera, decide whether to draw, call `frame()`. The scene has no loop of its own.
- **No `project()` method.** `projectPoint` in `L/coords.ts` already does it with plain numbers. It lacks the portrait shift, so add that once.
- **One ray method does all picking.** Hotspots, blocked references, small far items and the moon can all be worked out from "first solid hit". The scene ships a small collision mesh for it.
- **The ray answers at once.** A GPU read-back comes a few frames late. The click must open the reader, or start the call, in the same event.
- **`settle()` returns what `SettleWatch` already eats.** That keeps `L/settle.ts` and its tests. A scene with no chunks returns one entry with `done` from 0 to 1.
- **No method for "go to a stop".** The page moves the store. The scene sees `toFrame`. For a far jump the page sets `gatherFrame` and polls `has()`.
- **No method for the ladder.** The page only knows Low, Medium and High.

### Behaviour the scene must keep

- Under the map: no drawing, unless `wakeUntil` says so (scene 2324). Beside a reader it goes on (`reading`, since 2026-12-23), except on a phone once the ink has closed over the picture. Streaming goes on, which is why `frame()` has a `draw` flag.
- Idle drawing: 30 fps, 20 fps after 20 s with no input, 2 fps with reduced motion, 10 fps behind the loading screen (scene 2095 to 2099, 2327).
- A flight ends with `onArrive` called after the frame, not inside it (scene 246).
- With reduced motion the camera steps to the nearest stop. No easing.
- The first picture must come within 25 s or the page goes on without it (page 314). For the new scene, call `failed` instead. The error screen offers Reload and Read as page.
- On a lost device the page shows the error, waits 1.5 s, then makes a new scene at the same place. At most twice a visit (page 1005 to 1013). Use a fresh canvas each time.
- Opening the page view during loading must stop the downloads (page 986). Unmounting aborts `signal`.

### If three.js 0.188 is used

I read these in the 0.188 source. They were not run.

- Set `renderer.frameAutoUpdate = false` and call `renderer.updateFrame(dt)` yourself (`Renderer.js` 308, 2500). Then one loop owns time, and `dt = 0` freezes the built-in clock.
- Replacing `renderer.onDeviceLost` also drops the line that marks the device as lost (`Renderer.js` 1709). Call the original as well.
- A device destroyed by `dispose()` does not report as lost (`WebGPUBackend.js` 264). `dispose()` is async.

## Debug hooks

Scripts use `window.__sect` (scene 2600). Keep these so old and new runs can be compared:

- `store` with `frameOverride`, `look`, `wakeUntil`, `reducedMotion`, `frame`, `report.live`
- `info()` with `calls`, `triangles`, `frame` and `stream` (`resident`, `loading`, `filling`, `failed`)
- `music`, which music.tsx adds by itself (line 341)
- `body[data-sect-ready]`

`render-probe.mjs`, `capture-gate.mjs`, `capture-scene.mjs` and `opening-stills.mjs` also use `gl`, `scene`, `camera` and WebGL calls. They cannot run on a WebGPU scene. The new scene needs its own probe. `flight-probe.mjs` only presses Enter and scrolls, so it works on both. `flight-measure.mjs` mentions a `data-sect-frame` attribute for `--until`. Nothing in the page writes it yet. The shared flight step is the place to do it.

## Which code can be shared

### Pure modules, usable by both scenes unchanged

I checked imports by script: none of these reaches three.js.

- **Where we are:** `scroll-map`, `snap`, `takeover`, `nav`, `camera-path`, `framing`, `free-look`, `coords`, `travel`, `agent-travel`
- **What is there:** `areas`, `content`, `content-copy`, `content-inventory`, `explore`, `artifacts`, `lore`, `pick`, `map`, `links`, `history`, `summary`
- **Loading:** `opening`, `content-start`, `settle`, `parse`, `types`
- **UI bits:** `look-hint`, `talisman`, `persona`, `brush`, `logo`, everything for music, lyrics, volume and YouTube
- `app/sect/experience/store.ts`

Two of them pull old drawing code along:

- `L/runtime.ts` line 7 imports `L/live.ts` (1,694 lines) for one small table. `runtime` is in the loading screen, so old light code is part of the very first script. Split `runtime.ts`: URL options, tier names, storage, device probe and `damp` in one file, the old quality ladder in another.
- `L/settle.ts` imports `L/chunks.ts` for `destinationChunks`. Only the old streamer uses that function. Move it out.

`L/journey.ts` holds the time of day at each stop, but it is tied to the old look tables. Copy the idea, not the file.

### Move out of `scene.tsx`, then share

| Piece | Lines | New shape |
|---|---|---|
| Camera rig | 229 to 322 | `stepFlight(store, dt, now)` and `cameraPose(store, camera, size)`, pure, returning position, turn, field of view and shift |
| Free look input | 334 to 465 | a hook on a canvas element. It uses three.js only to read the field of view |
| Picking and labels | 1448 to 1541, 1594 to 1660 | pure function on `raycast`, the boxes and the pose. Glow amounts too, with the weaker glow on the pond |
| When to draw | 2288 to 2333 | pure rule: full rate, capped, idle at N fps, or not at all |

These four carry a lot of tuned feel. Move them with tests first, and let the old scene call them too.

### React components that stay as they are

`overlay.tsx`, `map-view.tsx`, `map-emblems.tsx`, `ink-travel.tsx`, `lore-card.tsx`, `voice.tsx`, `music.tsx`, `music-engine.ts`, `karaoke-lyrics.tsx`, `sound-toggle.tsx`, `loading-screen.tsx` (one change for the poster), `quality-picker.tsx`, `ornaments.tsx`, `page-view.tsx` (one change for the size note), `summary.tsx`, and all of `content/`.

### Tied to the old renderer

| Where | What ties it |
|---|---|
| page 55, 121 to 137, 141, 162, 163, 166 | imports `look-switch`, `assets`, `materials`, `prepare`, `scene`, `streaming`. This alone puts three.js in the page's chunk |
| page 64, 66, 69, 70, 76 | `far`, `gpu-queue`, `live`, `look`, `range-look`: pure, but old drawing |
| page 214 to 259 | the device probe opens a WebGL 2 context |
| page 374 to 424, 843 to 892 | the old quality ladder |
| page 600 to 824 | the load effect, the stream timer, `openingReady` |
| page 966 to 981 | tier change through `retuneWorld` and `setBudget` |
| page 2077 to 2151 | `settleAt` reads the streamer and `CanvasReport` |

Moving those blocks into an `old-scene.tsx` that has `SceneViewProps` leaves `page` with no three.js. That is the seam.

## Where the switch must branch

Never load both. The choice must be made once, before any scene code or file is asked for.

1. **The choice.** A small pure function: `?scene=new` or `?scene=old`, else a default constant. If "new" is chosen, also ask for a WebGPU adapter. No adapter means the old scene. That question is async, so ask it in `sect-client.tsx` before either import.
2. **`sect-client.tsx` 20 and 41.** Two literal `import()` calls, one per scene, so the build makes two chunks. `page` itself becomes a third chunk with no renderer. Start the chosen import and the first downloads here, at the same time, not after `page` has run.
3. **page 2420.** Mount the chosen component.
4. **page 347 and 607.** The data folder. Put new assets under `public/sect/<name>/`. `next.config.ts` then caches `?v=` files for a year with no change. Both scenes can read the same `camera.json`.
5. **page 214 and 426.** The probe and the "no WebGL" page view. The new scene needs its own probe.
6. **The poster.** Three places use the same two pictures: the server script (`L/content-start.ts` 75), `<Poster>` (loading-screen.tsx 287, 289) and `POSTER` (`L/opening.ts` 28). The veil fades from the still to the live picture, so a new scene with old stills would flash. Let the script set the attribute's value to the scene's name, and show the matching pair with CSS. Capture new stills last.
7. **`page-view.tsx` 38 to 42.** The "about N MB" note reads the old manifest.
8. **`FLIGHT_OPTIONS` (`L/content-start.ts` 28).** Add `scene`, so `?scene=new` is not sent to the page view on a data-saving browser.
9. **Sound, map, voice, readers.** No branch.

three.js versions: the old scene uses `three` 0.186.1, and `postprocessing` 6.39.5 only allows three below 0.187. Raising `three` in place breaks that range. If the new scene uses three 0.188, install it under a second name. If it uses raw WebGPU, there is nothing to do.

`@react-three/drei` is in `package.json`, but no file in `src` imports it.

## The loading bar

Today:

| Step | Bar | Code |
|---|---|---|
| The flight's code is downloading | 0% | sect-client.tsx 15 |
| Code is here, JSON is loading | 2% | page 432 |
| Files | 5% to 94%, by bytes | page 654 to 704, `downloadFraction` |
| Files in, building | 96%, "Compiling shaders" | page 685, 689 |
| First picture | 98% | page 829 |
| First stop settled, at most 6 s | 100%, Enter turns gold | page 2166 to 2185 |

The bar never goes back (page 689). It only counts the backdrop and the opening areas.

What it leaves out, measured on the build in `.next` and the run in `client/out/baseline/today-1.json`:

- The flight's code is 12 files, 4.54 MB, about 1.74 MB gzipped. The page shell before it is about 158 KB gzipped. The bar sits at 0% for all of it.
- By the time Enter worked, 44.6 MB had come down in 8.2 s. The manifest figure behind the bar is about 23 MB. Half the bytes were invisible to it.

For the new scene:

- List every file the first picture needs in the new manifest, with exact sizes, and count all of them. `downloadFraction` can stay.
- `import()` gives no byte progress. Put the code's size in the list as one item and mark it done when the import resolves.
- Start files and code together. The file list and the fetching need no renderer, so keep them in their own small module.
- Report one number from 0 to 1. The page maps it and keeps the highest.
- Files that come after Enter must not start before it, or they take the line. Today the streamer holds them with `fillOpen` (page 809). In the new contract `covered === "veil"` says the same.

## First stretch: what can be clicked and read

World space: metres, Y up. Pixels are for a 1600 by 900 window at the stop, computed with the real camera modules.

| | Film frame | Camera position | Vertical field of view |
|---|---|---|---|
| Start | 27 | 2.61, 18.10, 176.83 | 35.1 |
| Gate | 93 | 0.04, 49.81, 59.77 | 35.1 |
| Cloud Bridge (no stop here) | about 125 to 175 | 144: -9.72, 62.63, -13.19 | 35.1 |
| Mirror | 217 | -71.14, 89.25, -127.76 | 35.1 |

The gate panel is on the left, the mirror panel on the right. On portrait screens the gate view tilts 7 degrees up and the mirror view turns 6 degrees left once the camera rests (`L/opening.ts` 197).

### Hotspots

| Id | Centre | Size | At its stop | Opens |
|---|---|---|---|---|
| `gate` | 0, 52.59, 12.0 | 35.1 x 25.8 x 6.7 | 48 m away, fills the frame | Welcome reader |
| `gate-lions` | 0, 42.26, 29.99 | 23.0 x 4.6 x 2.6 (both lions, one box) | 31 m, along the bottom edge | "Guardian Lions": question chips |
| `gate-swords` | 0, 47.8, 22.0 | 38.4 x 15.6 x 6.4 (both blades, one box) | 38 m, both sides | "Sword Monoliths": talk button and suggestions |
| `mirror` | -101.19, 77.4, -208.53 | 8.8 x 12.2 x 5.4 | 87 m, 173 x 214 px | About reader |
| `mirror-pond` | -96.15, 69.59, -181.14 | 45.7 x 2.0 x 42.7 | 62 m, 1444 x 539 px | About card 1. The first tap makes a ripple, the second opens |
| `mirror-censer` | -100.6, 73.51, -204.48 | 1.4 x 4.0 x 1.4 | 84 m, 33 x 72 px | About card 2 |
| `mirror-blossom` | -89.98, 74.59, -221.04 | 20.9 x 9.5 x 20.8 | 96 m, 374 x 196 px | About card 3 |
| `mirror-pavilion` | -102.55, 74.4, -180.0 | 15.2 x 8.9 x 14.6 | 63 m, 502 x 306 px | About card 4 |

- The Cloud Bridge has no hotspot, no reference and no panel.
- Boxes alone are not enough. The gate's box covers its own open bays, and the pond's box covers the pavilion. Picking needs real shapes.
- Two boxes hold two objects each. The label sits over the one under the pointer, using the hit point (scene 1594).
- The moon is in view from the start (644 px wide at frame 27) but must not be clickable before the summit.
- If the new layout moves an object, its box must move in the new scene's data file. The panel side can flip too: `panelSide` (`L/nav.ts` 116) reads the area anchor.

### Jin Yong references (hover cards, never clicked)

| Id | Centre | Size | Held by |
|---|---|---|---|
| `heaven-sword` | -16, 47.8, 22 | 6.4 x 15.6 x 6.4 | `gate-swords` |
| `dragon-saber` | 16, 47.8, 22 | 6.4 x 15.6 x 6.4 | `gate-swords` |
| `sun-moon` | -4.66, 57.52, 12.28 and 4.66, 57.52, 12.25 | 2.0 x 2.0 x 0.2 each | `gate` |
| `sun-moon` (roof finial) | 0, 64.07, 12 | 2.2 x 2.8 x 0.9 | `gate` |
| `jade-flute` | -102.57, 71.31, -180.68 | 1.8 x 0.6 x 0.4 | `mirror-pavilion` |
| `cliff-of-reflection` | -135.22, 86.45, -399.55 | 14.5 x 25.7 x 10.6 | nothing, so it gets its own card |

### Props with readable text

| Text | Where | Letter height | On screen |
|---|---|---|---|
| 日月神教, left to right | gate plaque, centre 0, 57.52, 12.59, board about 6.6 x 2.0 m, leaning 8 degrees toward the path | about 1 m | about 30 px at the gate stop. Must be readable |
| 倚天 | front of the left plinth, about -15.55, 41.38, 24.12, turned 12 degrees inward | 0.81 m | 21 px at frame 78, 33 px at the stop, but its middle is only about 30 px above the bottom edge |
| 屠龍 | front of the right plinth, about 15.55, 41.38, 24.12, turned 12 degrees inward | 0.81 m | same |
| 倚天不出 / 誰與爭鋒 | inner and outer sides of the left plinth | 0.2 m | 8 px at best. Not readable from the stop |
| 武林至尊 寶刀屠龍 / 號令天下 莫敢不從 | inner and outer sides of the right plinth, two columns, right to left | 0.2 m | same |
| 心镜台 | pond pavilion, under the front eave, about -101.1, 74.3, -177.2, board 2.2 x 0.85 m | about 0.45 m | about 11 px at the mirror stop. Hard to read today |
| 思過崖, top to bottom | carved in the far cliff at the `cliff-of-reflection` box | 4.5 to 5 m | about 25 px at the mirror stop. In view from frame 27 on |

- Signs, not words: the sun and moon emblem on the finial, the two medallions and every banner; the trigram ring on the plaza floor at 0, 40, 23 (radius 5 m); the trigram ring round the Heart-Mirror.
- The foot gate at the head of the bridge stair (0, 40, -38.5) and the rest pavilion (about -41, 56, -81) carry no text.
- Plinth, pavilion and cliff positions come from the Blender build scripts. The pavilion centre they give matches `meta.json` to the centimetre.
- 心镜台 uses simplified characters and the others traditional ones. That is how it is today, and in the UI too.

## Tests

### Keep: they guard the UI

I ran these 54 files on 2026-12-21: 1,230 passed, 5 skipped.

- `L/`: agent-travel, agent-wording, artifacts, brush, camera-path, content, content-inventory, content-start, coords, explore, framing, free-look, history, links, logo, look-hint, lore, lyrics, map, misc, music, music-api, music-cache, nav, opening, parse, persona, pick, player, runtime, scroll-map, settle, snap, song-notes, summary, takeover, talisman, travel, volume, volume-reveal, youtube (41 of 83 files)
- `app/sect/`: content-completeness, video-watch, quality-picker, route, summary
- `app/sect/experience/`: store, overlay, map-view, lore-card, sound-toggle, karaoke-lyrics, music-engine
- `lib/voice-bus.test.ts`

Some of those need an edit during the split:

| Test | Why |
|---|---|
| `settle.test.ts`, last block (371 on) | reads the text of `sect-experience.tsx` and `live.tsx`. Breaks when `settleAt` moves |
| `settle.test.ts`, `destinationChunks` | goes with the old streamer |
| `agent-travel.test.ts`, last block (46 on) | reads the text of `routeVoice` in `sect-experience.tsx`. Fine if that stays put |
| `runtime.test.ts` and `misc.test.ts`, ladder blocks | live light, crown shells, far areas: old features |
| overlay, map-view, framing, opening, snap, map, lore, parse, coords | read JSON from `public/sect/full/`, and some from `proto/`. Move `camera.json` and the UI part of `meta.json` before deleting that folder |

### Delete with the old scene

- The other 42 files in `L/`: background-work, card-shading, cascade, chunks, clouds, craft-assets, day-look, detail, far, fetch-gate, flames, formation, fx, gate-court, glsl, gpu-queue, grass, grass-edge, heart-mirror, idle, journey, life, live, look, look-gpu, looks, lux, manifest-rev, nan-guards, night-bake, night-light, pond-wave, post, pour, program-key, range-look, steam, veg, veg-canopy, vertex-colors, water, waterfall.
- The other 114 files under `app/sect/experience/`, including all of `post/` and `reflect/`.

Two ideas in there are worth new tests: every file in a manifest has a fingerprint that matches its bytes (`manifest-rev`), and the time of day at each stop (`journey`).

### Missing today

Nothing tests the camera rig, the pointer rules or the when-to-draw rule, because they live inside `scene.tsx`. Write those tests while moving them. Good first checks: the pose at frames 27, 93, 144 and 217 against the table above, a tap that is not a drag, and no drawing under a reader.

## Suggested order

1. Split `runtime.ts` and `settle.ts`. No visible change.
2. Move the four shared pieces out of `scene.tsx`, with tests. The old scene calls them.
3. Move the old loader out of `page` into `old-scene.tsx`. `page` then has no three.js. Check that by listing the chunk's imports.
4. Add the switch with a stand-in scene (a clear colour) and run the whole UI on it: scroll, map, voice, readers, Back button, reduced motion, tier change, lost device.
5. Put the new renderer behind it.

Step 4 proves the contract before the new picture exists.

## Not checked

- I did not open a browser. Everything about behaviour comes from reading the code.
- Moving the old scene behind `SceneViewProps` is a design. I did not build it.
- How long `requestAdapter()` takes at start is unknown. Measure it, because it now sits before the first import.
- Whether a CPU ray on a small collision mesh stays cheap enough at one pick every 50 ms on a phone.
- iPhone and Android behaviour of the pointer code on a WebGPU canvas.
