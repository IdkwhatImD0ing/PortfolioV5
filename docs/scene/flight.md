# The mountain flight

17 December 2026 · Sun Moon Divine Sect

Start in the shadow of the Mountain Gate at 117. Move back to 93 and follow the bright line down one red shaft. At 144, turn towards the uprights under the bridge. Follow a bronze vessel at the Forge for one revolution. On the way down from the waterfall, pause over the koi and look back towards the two patches of foam.

The changes run on the home page. The original camera still passes through eleven stops from morning to night. The browser uses one WebGL renderer. The existing inscription, portfolio content, target IDs, route, quality picker and motion controls remain in place.

## Local review

The evidence folder in this checkout is `.playwright-mcp/lumen/`. All local paths below start there. Open `index.html` directly or run `node review-server.mjs` there and open [the local gallery](http://127.0.0.1:3232/). The separate [interactive production build](http://127.0.0.1:3235/) uses the regular entrance screen. These addresses listen on loopback. The gallery, movies, intermediate bakes, tests and reference photos are outside the site bundle.

- **Flight** compares the starting production build with this one. The slider reveals the earlier view on the left. Open an image at its native resolution with **Open file**. The eight photo studies below the filmstrip put real locations next to the two renders.
- **Bounce**, **Lacquer** and **Parallax** isolate one term at a time in a running browser. Their difference images use absolute changes in display RGB amplified four or six times. The ordinary flight keeps the regular grade.
- **Films** uses the browser compositor's recorded frames. The silent videos show travel and returns through the gate and over water, plus a complete turn of the forge mobile. Camera playback and video encoding have their own cadence. Cold and warm performance measurements use separate visits with wheel input and the UI visible.

[Timber, gate and moon](hall-flight.md) · [Bridge construction and landscape](bridge-flight.md) · [Water, shore and cascade](water-flight.md) · [Photographs, studies and credits](flight-references.md)

## What lights the gate

I used the comparison method from [OpenAI's Afterlight breakdown](https://developers.openai.com/blog/building-afterlight-with-astra#global-illumination). The monastery has a moving camera and a changing sun. The fixed solution belongs to the gate in early morning. Its contribution fades with the gate's live lighting session.

**Colour transfer.** `gate-transport.mjs` extracts triangles, UVs and reflectance from the shipped scene and adds the rebuilt lamp bays and column skins. The CPU solve in Blender 5.0.1 Cycles allowed four diffuse bounces. It produced separate incident sky, lantern, indirect and direct passes. A 4096 × 3072 chart and a 2304 × 1536 post chart used 1,152 samples per texel. The 64 × 32 × 6 lattice uses six directional weights and 1,024 samples. Its probes let the fitted members sample illumination in space. A first small bake had the wrong sky orientation and buried probes. Both were corrected before the long run.

The fixed receivers substitute the new ambient and indirect terms inside the painted gate mask. Sun visibility and the second light still use the live shadow maps there. The new post skins have their own direct bake. The former terrace fill is suppressed on the new receivers. Stone carries colour up into the beam shadows, and the warm return near the painted shaft is strongest on the sheltered parts of the pale footing. The solver has an approximate pigment for the post. It predates some final plinth and roof fittings, which use local occlusion and the light field. This is a local approximation of the morning, with no dynamic rebake at night.

**Lantern position.** In the site's Y-up coordinates the centre is at z = 12.79008 m and the old light in `bake_craft.py` is at z = 12.04 m. From the centre the old opaque shade blocked all 4,096 test directions per lamp. At the old position it blocked 739 directions on the inner pair and 543 on the outer pair. Moving the original point to the centre would have sealed it in. I kept the offset in that legacy bake. It is consistent with a workaround, although I cannot establish the author's intent. The new solve uses the actual shade centre, caps, ribs and the same silk transmission function as the visible mesh. See `lamp.json` and `bake-d/full.log`.

**Reflections.** Six 96-sided column skins replace the flat facets. The eye at each of four heights per shaft records HDR radiance and distance in six directions with the shaft itself hidden. The 24 views use the actual scene at frame 93. Offline filtering integrates 320 GGX samples at each of three roughness levels. The shader interpolates along the post, uses distance to correct nearby geometry and broadens the reflection where lacquer is worn. This local field cannot reproduce every moving object or reveal hidden surfaces. The water keeps its mirrored camera.

| Browser map | Size in bytes | SHA-256 prefix |
| --- | ---: | --- |
| `gate-transport.webp` | 469,150 | `0058c87584e2` |
| `gate-posts.webp` | 105,942 | `ef796a41a4e7` |
| `gate-radiance.webp` | 240,084 | `66911f5488c0` |

**Isolating the effect.** The historical `?bounce=0` suppresses the earlier terrace fill. Use `?gateBounce=0` to remove only the new indirect term. `?gateLight=0` returns to the old gate lighting. `?gatePosts=0`, `?gateReflection=0` and `?gateParallax=0` isolate the column rebuild, local reflections and depth correction. These are inspection switches.

The six pairs in `illumination/stone/capture.json` were recorded at zero motion with `proof=clean`. The gate exposure multiplier was 2.29739671. Camera, grade, exposure, both light colours, motion time and triangle count match within each pair. At 93 and 117 respectively, 7.66% and 19.25% of pixels changed by more than five display levels in at least one channel. The untuned downward view at 121 reached 24.98%. At 132 just six pixels out of 1,440,000 exceeded that threshold. On the return leg the fractions were 19.25% at 117 and 8.25% at 93. `illumination/glint/capture.json` contains nine additional poses with three reflection states and the normal grade.

The local reflections changed more than five levels in 8.19% of the image at 117, with 8.15% on the way back. The distance correction has a narrower effect. It crossed that threshold in 0.106% of the frame at 117 and 0.405% when looking left at 121, reaching a peak of 44 levels in that angled view. See `illumination/measurements.json`. These figures measure the footprint of the change in the finished image, including postprocessing. They cannot establish physical accuracy.

## The rest of the flight

- **Cloud Bridge.** Stone cap, bedding, courses and timber brackets carry each span into the cliff. Drainage follows the fitted supports. The last free-look check at 150 and yaw −85° exposed a broad, smooth stripe on a tall peak. A second angle at 138 showed another below the orchard. One more batch of 8,808 triangles has split beds and 30 measured planting sites across those faces. Its visibility bake used 1,692,272 structural triangles. Compare `sky/finalish`, `sky/cleft` and `sky/garden`.
- **Air.** On High, the valley through the middle flight has a 192 × 96 × 320 density field generated from 956 of the Blender mist volumes. It stores extinction, directional transmission including the mountain shadow, vertical access to the sky, and a distance bound for skipping empty space. A periodic 64³ detail volume moves with the wind. The shader stops at scene depth. Two moments of the scattering distance help resolve branches and chains at the edges of the half-resolution pass. Cloud shadow and shafts use coverage from the pass. The compressed data is 1,292,033 bytes. `?banks=0` gives the earlier path. The small birds in this stretch have articulated wings and separate flight feathers.
- **Water.** A bounded surface simulation interrupts the wake at the piers and shore. A wave modifies both transmission and reflection. Stone footings, roots and a damp margin meet the lawn. Smaller reflected views serve the Library and Cave Abode. The two streams fall 47.085 m. The left stream breaks at a spur before it meets the plunge pool. The distant waterfall, second foam patch and grove appear while the local scene loads. See the [water study](water-flight.md) for the lower tiers, timings and the simplified reflected cliff.
- **Artifact Forge.** The cauldron and other metalwork use relief, wear and local reflection samples. A bounded fire volume and sparks originate at the mouth. Eleven rebuilt objects share 116,559 triangles in eleven mobile draws. The workshop surrounds fourteen fitted kilns. The projected discs on Low remain available through `?forgeShadow=disc`. Other comparisons include `?relics=0`, `?plume=0`, `?kilns=0` and `?cauldron=0`.
- **Arena to Formation.** The sword, banner weave, courtyard stone, jade job tablets and scroll fitting have distinct responses to light. Probe groups sample their own surroundings. The distant sword keeps its guard, grip and incision while loading. The Library has seven levels of brackets, deep window openings and scroll cases. A bluestone floor, limestone edges and pines complete the ring at the Formation. The old black outcrops visible from above received additional weathered caps. Inspection switches include `?silk=0`, `?jian=0`, `?duel=0`, `?jade=0`, `?registry=0`, `?slip=0` and `?scree=0`.
- **Summit.** Pools of warm light follow nineteen actual rail lamps. The steps between them stay cool and dark. The last court has a metal-bound jade arch, a painted pavilion, glazed ridges and reflected terrace light. Visitors can still turn around, select the cranes and inspect the original tablet.

## Moving shadows and light changes

A small independent depth pass follows the eleven Forge objects. The two directional maps store blocker height and filtered depth. The shadow softens with receiver distance. The static scene does not need a new pair of maps each frame. At 73 positions, a comparison of 1,458 sampled triangle centres on one vessel against both projected maps placed at least 99.38% within one texel on both axes. A separate 62.7-second capture recorded a 6.2995-radian turn. The static map count stayed at two. The caster counter advanced from 621 to 4,999 over 4,379 samples. See `anvil/trial6`, `motion/circuit/movie.json` and `motion/circuit/follow.png`. An isolated production study measured 0.104 ms median and 0.458 ms p95 for the caster on the laptop GPU. These times exclude the rest of the frame.

The forward and reverse crossings in `motion/threshold` freeze incidental motion and use the neutral grade. `motion/under` repeats them in normal motion. The gate starts to fade around 175 on the way out, and the terrace gives way around 156 on return. The mirrored pond becomes visible near 152. Live lighting can finish warming later than the geometric crossing. The baked scene fills the interval and the live term fades in. Regression tests cover a reversal during fade, gate chart seams, caster movement, pause and disposal. The exact trial timings are preserved in each `threshold.json`.

## Final review and corrections

I compared unlabeled, full-size A/B renders against photographs through several rounds. One reviewer chose the new scene in 18 of the last 19 pairs. That is a qualitative check by a single reviewer. The exception was useful. At 1332 a fresh debug jump skipped the entrance hold and captured the Abode during upload. The red inscription, rails and balcony were incomplete. I kept that failed take in `finish` and changed `render-probe.mjs --settle` to wait through foreground streaming and GPU preparation. Seven controls were repeated in `rest` on the starting build. A proper entrance and a direct camera jump take different loading paths.

The exposed spike was real even with the full cliff loaded. Its outer edge stood 24 m above the previous row. I brought the split vertices down to the next course and left the lower shelf intact after a larger cut opened a slit on the approach. Compare `rimfinal.png` at 1332 with `rimhold.png` at 1355. The pale polygon behind it was the ridge intersecting the cloud sea. The lower rock now projects into the same moving cloud field as the open valley, with matching colour, light and time at their boundary.

Two further checks changed the build.

- The lawn sat 40 cm below the marble at the Jade Slip and Formation. Tall grass could still reach through. After projecting the root positions onto the paving I removed the ones under the exported terrace, circle and stone approaches, leaving the higher beds intact. See `removals.png`. At the Library the two distant 386 m waterfalls now split into strands, and the ten steam puffs over the crater thin and spread. See `winter.png`.
- At 93 the HDR buffer contained two negative red values at (936, 887) and (655, 886). Each pixel covered the cross-cut and ring engraving as well as the inner contact shadow. Applying contact to the light left by the cuts keeps the overlap positive. The repeated buffer read and a regression test cover this case.

The new opening stills use the same camera at 27. A single overscan spans the desktop crops. The phone still uses the portrait shift on Low with touch emulation. The landscape and portrait files cost 78,980 and 59,940 bytes. Estimated global registration errors against the regular views were 0.011, 0.010 and 0.014 CSS pixels at desktop, wide and tall sizes and 0.325 at phone size. See `poster/alignment.json`. The view changes subtly at entry with animated foliage and image compression.

## Comparing the captures

- **Flight** has 19 comparisons on High, covering the eleven stops and intermediate views. All use a 1600 × 900 canvas, forced stillness and the ordinary grade. `compare.cjs` checks pose, quality, motion, live exposure and the recorded grade values. An early Boolean that detects the post shader missed its prefixed uniform name. The comparison ignores just that detector, retaining all numeric values. Clock and asset residency can differ between live takes. See `pairs.json` for calls, triangles and sampler counts.
- **Free look** has 15 comparisons including the two bridge turns, the underside of the gate, foliage on an untuned crag, the pool and the Formation perimeter. `control3`, `details`, `corners-old` and `corners` retain the camera matrices and lighting data. The side study predates the smaller cut on the distant Abode lip.
- **Films** starts with a 45.73-second cut of four recordings at their original speed. `motion/flight/shots.json` gives the frame ranges. The four complete takes last 26.8, 18.7, 17.5 and 62.7 seconds. The pond take includes an actual tap, recorded in the water uniform and followed by evolving wave textures. The waterfall take keeps the full Abode resident on both legs. Two further 13.5-second takes follow frames 78 → 144 → 78, first with both new light terms disabled and then with them enabled. Their incidental motion is fixed. Use the individual still studies for exact pixel differences. The films document working stages, including the Abode before the final skyline correction.
- **Live controls** were checked separately with the interface on. `checks/finish` and the repeat on the final build in `checks/summit` record wheel reversal, map travel, reader opening and closing, dragging, keyboard, a pond tap and selection, project navigation through a mock voice event, all three manual tiers, automatic quality steps, restoration, touch scroll and look, reduced motion and the text page with and without JavaScript. All 21 states in the repeat had zero WebGL errors and no failed areas. `ui.jpg` compares five views with the previously saved interface. The phone is emulated. Real voice calls, live music, non-Chromium browsers and physical phones were outside this validation.

The local viewer passed a drag, keyboard navigation, all 58 comparisons, decoding of all 24 study images and seeking and playback in all seven movies. `web-laptop.jpg` and `web-phone.jpg` show the two layouts. `local-check.mjs` verified the size of all 218 files and byte-range requests for each film. `final-proof.jpg` puts the gate, pond and waterfall side by side, with the start of the night on the left and the latest build on the right.

The gallery is local. To restart its viewer after closing this session, use `node review-server.mjs` from the evidence folder. For the built homepage use `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3235` inside `prod-summit`. That snapshot links to this checkout’s public assets and installed modules. Keep both directories in place.

## Verification and reproduction

The final production snapshot is `prod-summit` (Next 15.2.8, build `JX3ydWQ-J6CZRFqd6TB3J`). It built all nine pages and reports 145 kB initial JS for the home page. The 3D content loads separately. All 173 test files passed with 3,078 tests passing and five skipped. ESLint and TypeScript with `--noEmit` passed. The final probe read the main HDR target at all 19 comparison poses plus 1355. No negative, infinite or NaN samples were found. None of the 20 frames reported a WebGL error or failed area. The Forge reached the full budget of 16 fragment samplers. Inspect `summit/summit.json`, `summit-test.log`, `summit-lint.log`, `summit-types.log` and `prod-summit/build.log`.

The light solve ran on eight CPU threads, including during a gap in the interactive session from 16:07:50 to 18:14:20 UTC. The four passes took 16,643 seconds in total. Automatic approval review blocked the proposed transfer of the private scene packet to Vast.ai before a machine was rented. Spending was $0. A separate blocked Google Fonts retry was replaced by an offline build with the same cached font files. No site assets were sent to a render farm. No commit, push or deployment was made.

To repeat the main lighting work from the checkout root, use Node with native TypeScript stripping and Float16Array, the installed client dependencies and Blender 5.0.1. Point `PLAYWRIGHT_CORE` at the installed Playwright Core package and use a running local production build. The example writes the new outputs under a separate study folder.

```powershell
$study = ".playwright-mcp/gate-new"
$env:PLAYWRIGHT_CORE = (Resolve-Path ".playwright-mcp/node_modules/playwright-core").Path
node client/scripts/gate-transport.mjs $study
blender -b -t 8 -noaudio --factory-startup --python-exit-code 1 --python blender/xianxia-sect/sect/bake_gate_transport.py -- --directory $study --width 4096 --posts-width 2304 --samples 1152 --probe-samples 1024 --passes indirect,sky,silk,direct
node client/scripts/pack-gate-light.mjs "$study/out-4096" 2048 "$study/gate-transport.webp"
node client/scripts/pack-gate-posts.mjs "$study/out-4096" 192 "$study/gate-posts.webp"
node client/scripts/capture-gate.mjs "$study/probes" 3235 192
node client/scripts/filter-gate.mjs "$study/probes" 224 320 "$study/gate-radiance.webp"
node client/scripts/cloud-banks.mjs "$study/cloud-banks.bin.gz"
node client/scripts/opening-stills.mjs "$study/poster" 3235
node client/scripts/render-probe.mjs --base http://127.0.0.1:3235 --channel chrome --angle d3d11 --tier high --frames 93,117,132,144,158,174,217,352,516,619,772,974,1103,1208,1332,1380,1647 --out "$study/review" --label check --clean --still --settle
```

The capture script measures the maps served by the running site. To include a different bake in the probes, put those two reviewed illumination maps in `client/public/sect/fx/` first, retaining the originals. A fresh solve on the current geometry will include changes that came after the start of the long bake. Repeating the check with `--extra "proof=clean"` gives the neutral grade. The UI and timings require a separate visit to the normal page.

## Cost in the browser

The isolated GPU timer on frame 117 put the lacquer draw at 0.0635 ms median and 0.0748 ms p95 without local reflections, rising to 0.0799 and 0.0891 ms with them. The run collected 153 and 156 samples respectively with no disjoint queries. This measures that draw alone (`illumination/cost-final/timing.json`). The reflections add no runtime cube renders. Newly added public files total 6,498,731 bytes. The light maps and denser meshes also cost memory and processing time once decoded.

An intermediate build froze for around three seconds at the summit. A trace found a burst of about 893 ms in the main thread's preparation work. It did not account for the entire gap. Visible shader preparation now proceeds in groups of five materials. Immutable worker-decoded textures release their CPU image after upload. An injected first-request failure on seven maps recovered on the second request for all seven (`illumination/recovered/recovery.json`).

The production flights used Chrome 159.0.8154.59 on Windows, ANGLE D3D11 and the local RTX 4070 Laptop GPU at 1600 × 900, scale 1. Each tier began in a fresh browser profile. The warm visit opened a second tab in the same context after closing the first. The UI remained visible with music muted and external services blocked. The test waits for Enter to become usable, clicks, then starts wheel input 12 seconds later. It sends 80 wheel steps of 380 pixels at roughly 120 ms intervals each way and pauses 10 seconds at either end. Each run must reach the bottom and return to the top. Frame times are browser animation-frame intervals. First-visit times and transferred bytes come from loopback and do not predict an internet download.

Paired figures are outbound / return while scrolling. The all-frame counts and worst interval include both pauses. Volumes are decimal MB from Chrome’s encoded data counts. **Start** is the inherited build. **Summit** is the final build. The other two series below show how much the same procedure varied over the session.

| Build | Tier | Visit | Enter s | MB ready | MB total | Median ms | p95 ms | >50 moving | >50 all | >100 all | Worst ms |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| start | auto | cold | 6.756 | 70.08 | 268.37 | 6.9 / 6.9 | 7.2 / 7.1 | 2 / 0 | 2 | 0 | 83.4 |
| start | auto | warm | 4.308 | 60.09 | 258.38 | 7 / 7 | 13.9 / 13.9 | 1 / 8 | 9 | 0 | 90.2 |
| start | high | cold | 8.718 | 70.08 | 268.37 | 13.8 / 7 | 20.9 / 14 | 5 / 2 | 8 | 1 | 146 |
| start | high | warm | 6.752 | 60.09 | 258.38 | 7 / 7 | 14 / 14 | 5 / 3 | 8 | 0 | 62.5 |
| summit | auto | cold | 13.367 | 76.43 | 293.04 | 13.8 / 13.9 | 27.7 / 20.9 | 6 / 3 | 10 | 1 | 104.2 |
| summit | auto | warm | 8.509 | 66.45 | 265.46 | 13.8 / 13.9 | 20.9 / 20.9 | 3 / 0 | 3 | 0 | 69.4 |
| summit | high | cold | 13.365 | 76.43 | 293.04 | 13.8 / 13.9 | 20.9 / 20.9 | 5 / 2 | 7 | 0 | 76.4 |
| summit | high | warm | 9.041 | 66.45 | 267.82 | 13.9 / 13.9 | 20.9 / 20.9 | 3 / 2 | 5 | 0 | 97.2 |

<details>
<summary>Repeat of the original and the earlier integration build</summary>

**Control** repeats the original with the development server stopped. **Finish** is the first integrated build with the new shader preparation, before the final posters, inlay, ridge, waterfall and planting corrections. The data is in `aaa-{build}-{tier}-{visit}.json` in the evidence folder. See `perf.mjs` for the input and collection method.

| Build | Tier | Visit | Enter s | MB ready | MB total | Median ms | p95 ms | >50 moving | >50 all | >100 all | Worst ms |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| control | auto | cold | 14.846 | 70.01 | 286.40 | 13.9 / 13.9 | 27.9 / 21.1 | 5 / 2 | 35 | 7 | 270.8 |
| control | auto | warm | 10.533 | 60.09 | 259.91 | 13.8 / 13.8 | 27.8 / 20.9 | 5 / 0 | 5 | 0 | 71 |
| control | high | cold | 10.663 | 70.08 | 269.89 | 13.8 / 13.8 | 21 / 26.7 | 1 / 2 | 3 | 0 | 97.3 |
| control | high | warm | 6.256 | 60.09 | 258.38 | 13.8 / 13.8 | 21 / 20.8 | 1 / 0 | 1 | 0 | 60.9 |
| finish | auto | cold | 8.700 | 76.43 | 275.45 | 7 / 7 | 13.9 / 13.9 | 0 / 0 | 0 | 0 | 41.8 |
| finish | auto | warm | 7.729 | 66.44 | 266.99 | 13.9 / 13.8 | 21.1 / 20.9 | 4 / 0 | 4 | 0 | 69.5 |
| finish | high | cold | 8.983 | 76.43 | 275.45 | 7 / 7 | 13.9 / 20.8 | 1 / 0 | 1 | 0 | 55.6 |
| finish | high | warm | 7.672 | 66.44 | 265.46 | 13.8 / 13.9 | 21.1 / 20.9 | 2 / 0 | 2 | 0 | 90.4 |

</details>

The final median moving intervals stayed under the 16.7 ms budget for 60 fps. The p95 values exceeded it in both directions. The 104 ms outlier on Auto occurred early in the ascent at scroll position 3,420. High had no interval over 100 ms in either visit. These are four visits on one machine. The slower start, approximately 6.35 MB additional transfer before entry, and high geometry load are real costs. Both final cold visits transferred 293.04 MB over the full return trip, 24.67 MB more than the first baseline. The warm Auto gap was 7.08 MB.

I repeated cold Auto with a log of every completed local response. Entry took 13.425 s. The second run reproduced both byte counts exactly. Of 76.43 MB at entry, 55.57 MB came from geometry packs, including the Forge and Arena ahead of the camera. The complete trip had 334 responses across 265 paths. Chrome fetched 42 textures from `/sect/full/live/` twice. The second copies of these albedo, normal and ambient maps accounted for 59.10 MB. The repeated transfers alone cannot explain the difference between versions because the first baseline also streams those maps. The first baseline recorded 46 cache hits and this run recorded 24. See `requests-summit-detail.json` and `node byte-report.cjs`.

The best next performance experiment is to vary the number of areas prepared before entry while checking fast travel. For the return trip I would measure a bounded cache of compressed texture bytes independently of the lifetime of the decoded GPU textures. Both changes need new cold and warm runs and a memory check on a phone.

## What still gives it away

A fresh reviewer preferred the revised versions in all four retested pairs at 772, 1103, 1208 and 1332. The gate, bridge, forge and water hold up best at close range. The gold trim still wears too evenly, and a few tall supports look thin where they meet the deck. Turning away from the main route reveals repeated clusters in the distant trees and sharp angles on the bird’s perch. The waterfall divides and hits the pool in two places, but its brighter stream still falls very straight into a small pool. The scene remains a stylised fantasy landscape. Fast skips across several stops can reveal the simpler models used during loading and cause noticeable pauses.
