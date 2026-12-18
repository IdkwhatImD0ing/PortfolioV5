# Water along the flight

This note covers the Still Pond at the Heart-Mirror, the Library’s Lotus Pond and the waterfall and koi pool at Cave Abode. The work uses the existing camera path, baked scene and reader IDs. All new surfaces are generated locally, or cut from the original geometry. The reference photographs stayed outside the site.

## What to look for

At 217, watch the real reflection of the bronze ring through the wind ripples. A blossom falls into it. A tap on open water starts its own disturbance, and the four piers under the zigzag walk interrupt the waves. Look down and right near 804 for pink lotus buds, boughs reflected into the water and pale stones under the near edge. Approaching 1190, the spring is running before the full cliff loads. At 1352, follow the bright thread to the left. It strikes a spur, parts from the main curtain and lands in a second patch of white water. At 1380 the three exported koi are visible through the pool.

For the physical references I used [the Master of the Nets Garden in Suzhou](https://commons.wikimedia.org/wiki/File:苏州网师园彩霞池_2026-05-22.jpg) for the interrupted curb, [a classical garden pond](https://commons.wikimedia.org/wiki/File:Suzhou-classical-garden-pond-1.jpg) for the relationship of stone, reflected sky and planting, and the [main drop](https://commons.wikimedia.org/wiki/File:Multnomah_Falls_plunging_from_a_basalt_cliff_under_cloudy_sky.jpg) and [lower cascade](https://commons.wikimedia.org/wiki/File:Multnomah_Falls_lower_cascade_with_mossy_basalt_cliff.jpg) at Multnomah Falls for the damp rock, divided jet and mist. The rendering references included [Sierra Water](https://patch.gg/rehan/sierra-water), [Evan Wallace’s water simulation](https://github.com/evanw/webgl-water) and [the Afterlight engineering account](https://developers.openai.com/blog/building-afterlight-with-astra).

## Still Pond

The shoreline follows a 64-sample survey in `client/src/lib/sect/still-pond.ts`. The surface, the earthen slope and the wave solver use that edge. `pond-stones.ts`, `pond-lotus.ts` and `pond-walk.ts` describe rocks, floating leaves, the island and the clipped octagonal piers. The same pier dimensions govern the mesh and its submerged boundary. The measured edges agree within 1 mm in the ray tests.

The High and Mid tiers use `pond-wave.ts`. A damped nine-point stencil advances at 28 Hz on a 288 × 256 field, at eight cells per metre. Neighbor weights reflect waves at solid boundaries. The two time levels, water depth and distance from a solid surface share one RGBA8 texture, 288 KiB per upload. Screen frames interpolate the two heights. The CPU stops stepping after 10 quiet seconds and clears stale energy on a long seek. The initial basin construction runs in slices. A Node benchmark during development measured about 0.39 ms per active step, separate from GPU rendering.

The main planar image uses a mirrored camera clipped one centimetre above the surface. Only the water’s visible rectangle and its ripple margin are shaded. High uses 0.8 times the drawing resolution per axis, Mid uses 0.5. The cubemap in the bronze ring has its own schedule. Low uses analytic sky, wind and travelling disturbances. Reduced motion freezes the clock and clears old impact timestamps.

One click on water could previously hit the bottom of the basin while the picking accelerator was still starting. The dispatch path now tests that specific surface at click time. The hover path retains its lower cost. In the interaction probe an early click moved from the basin at 68.60 m to the surface at 69.82 m.

## The two smaller pools

The Library and Abode use a single High-tier reflection target, with a maximum size of 640 × 360 and half-float color. It draws a clipped viewport. A direct seek can temporarily keep both areas marked as drawn, so the pass resolves the active shore by the camera’s position. The two shores are 562 m apart along the z axis, well outside each other’s 161 m capture range. The previous uniforms are cleared on handoff and eviction. The pass skips repeats of a frozen pose. At rest Lotus updates at most 24 times per second. A change to the camera matrix refreshes immediately. Lower tiers retain the moving surface, sky and bed without this capture.

- The Library reflects its actual branches, blossoms, pads, bank and stones. A 192 × 192 one-channel field holds soft contact shadows. The two original lawns and the sloping bank use the same world-space soil response at the join. Individual lotus petals have a folded shoulder, darker inner face and light transmitted through the pink rim. The original reader and picks remain in place.
- At the Abode, 280 surface triangles were separated from the original atlas mesh. The fish and the transmissive film use the same disturbed normal field. The reflection draws the actual animated sheets, deflected water and detached strands over a 576-triangle representation of the bank, undercroft and wet wall. This keeps the architectural silhouette and the warm lamps.

### Measured reflection trade-off

The paired local High-tier capture used 131 GPU samples per variant without a disjoint. These are timings of the isolated koi reflection pass. They exclude the main view, post-processing and scene preparation.

| Study | Reflected triangles | GPU median | GPU p95 | CPU median / p95 |
| --- | ---: | ---: | ---: | ---: |
| Full local geometry | 174,291 | 0.075 ms | 0.094 ms | 0.4 / 0.5 ms |
| Sparse backdrop with live water | 20,024 | 0.014 ms | 0.017 ms | 0.2 / 0.3 ms |

At 1420 the mean absolute difference inside the 367 × 150 pixel pool crop was 0.97 of 255, with p95 of 3. Comparing two shots with the pass disabled gave 0.73 and 2. The later crest refinement added 320 reflected feeder triangles. The timings above belong to the earlier matched study. See `bench7/profile.json`, `bench8/profile.json` and `profile-diff.cjs` in the local evidence folder.

## The waterfall

The pool level is 249.82 m and the crest is 296.905 m. The shared release clock in `client/src/lib/sect/cascade.ts` follows a 47.085 m fall under gravity and quadratic drag. The pressure pulse travels from the feeder through the three layers, the detached spray and the two impact lobes. The streams spread, strike the left ledge 25.28 m below the sill, shed a slower fan and open a shadowed gap after the strike. Successive foam samples follow outward velocity in the plunge pool. The two phases crossfade through the reset of the texture coordinates.

The new cliff is fitted to the original inscription, portal, spring and balcony. Two projected cliff profiles, 64 pairs of floats or 512 bytes, shade the moving water from opposite directions. The measured profile test projects the actual triangle edges on High. Low uses the same light profile. Both tiers have moving dark streaks on wet rock, specular reflections and foliage rooted in the ledges. The current upper and side ledges use 52,106 triangles on High and 23,954 on Low. The stripped orchard geometry removed 285,358 old triangles before expansion. Its replacement trees and beds measured 82,391 on High and 45,343 on Low in the orchard study.

The fixed-camera sections of `fall6` and `fall11` show the effect of the denser side jets and shadow profiles. In the first 2.3 seconds, a 100 × 765 pixel strip following the drop contained 1.2% near-white samples before and 0.3% after, using 247 of 255 as the cutoff. Average temporal variation per pixel stayed nearly level at 28.1 versus 27.8 gray values. The measurement script is `chute.cjs`, and each folder includes the mean image, temporal deviation and height-by-time plots in `plume.png`.

The distant Abode adds two batches to the existing stand-in. Sparse strips feed the same waterfall material, motion and light as the resident cliff. The grove and projecting sill are grouped in one opaque draw. The two batches together add 8,012 triangles on High and 4,388 on Low. A secondary strip leaves the same projecting spur along the mean trajectory of the nearby jet. Both streams end below the pool even at Low detail. The lawn’s contact shadows and adjacent tree cards are adjusted in the original backdrop materials. The new batches switch with the existing proxy list. The generated geometry and colors approximate the resident set, so detail and lighting still change at handoff. The old shell remains available if an unfamiliar pack lacks the measured meshes.

## Controls and checks

Serve the local client and select `/?debug=1&ui=0&frame=217&tier=high` for a clean fixed camera. Use `tier=low` to inspect the fallback. Remove `ui=0` for keyboard and reader checks. In a debug build, `window.__sectReflect.reflections.enabled` exposes `pond`, `mirror` and `pools`. Toggle each independently, then move the view to wake the renderer. `pools` controls the shared Lotus and Koi imagery. `window.__sectReflect.gpu()` reports available spans with `mode` set to `passes` on browsers supporting disjoint timer queries. The individual names are `pond`, `mirror`, `lotus` and `koi`. The separate `valley=0` query option shows the earlier distant tree handoff at the Abode and summit.

The browser checks used local URLs, muted audio before scripts, blocked network and API requests and one active Chrome capture at a time. High and Low probes exercised taps, repeated impulses, opening and closing readers, keyboard navigation, reduced motion and reversing the flight. The Library reader now returns focus to the correct Education entry after a pond selection and subsequent visits to two school cards. Geometry checks cast 43,344 vertical rays per Library tier, with no uncovered points, water intrusions or obstruction above the walk. The largest active sampler count in the Library High study was 15 of 16.

The arrival probes in `shore1/take.json` and `shore2/take.json` tested the two directions of travel between 804 and 1380. With both areas still drawn after the seek, the second probe switched `pools` off and back on for each camera. The active water’s reflection weight changed from 1 to 0 and back to 1. The other surface held at zero with no texture bound.

The final focused run passed all 276 tests in 24 files. The scoped TypeScript and ESLint checks also passed. Run the tests from `client/` with the project’s installed test runner.

```powershell
node node_modules/vitest/vitest.mjs run src/app/sect/experience/reflect/ src/app/sect/experience/materials.test.ts src/app/sect/experience/grass-jobs.test.ts src/lib/sect/grass.test.ts src/lib/sect/pond-wave.test.ts src/lib/sect/pour.test.ts src/lib/sect/water.test.ts src/lib/sect/waterfall.test.ts --maxWorkers=1
```

## Local evidence

Paths below are relative to `.playwright-mcp/lumen/hydrology/`. They are ignored local artifacts. The first seven earlier captures came from the frozen production baseline. The final two compare a development snapshot before the distant spring, grove and new portal against the updated stand-in. Each pair of High stills uses 1600 × 900 with the camera matrix, look, exposure, grade and motion time held fixed. Other parts of the scene evolved during these studies.

| View | Earlier | Updated |
| --- | --- | --- |
| Still Pond | `baseline/00-f217.png` | `walk1/06-f217.png` |
| West path | `baseline/02-f231.png` | `walk1/05-f231.png` |
| Lotus Pond | `baselineExtra/00-f804_17_-47.png` | `shore2/04-f804_17_-47.png` |
| Lotus bank | `baselineExtra/03-f812_15_-58.png` | `shore1/01-f812_15_-58.png` |
| Abode approach | `fall0/02-f1352.png` | `shore2/03-f1352.png` |
| Plunge pool | `fall0/00-f1380.png` | `shore2/02-f1380.png` |
| Summit stair | `baselineExtra/06-f1570_-38_-28.png` | `up25/02-f1570_-38_-28.png` |
| Spring at a distance | `../joinery/moon6/00-f1190.png` | `shore3/00-f1190.png` |
| Distant grove | `../joinery/moon6/01-f1255.png` | `shore3/01-f1255.png` |

Run `node pairs3.cjs shore3` in the local evidence folder to compare the capture metadata. `pairs3.json` records the differences in camera, dimensions, motion, look, exposure and grade along with the WebGL error codes.

The development movies are real compositor captures. `v9b/motion.mp4` shows the pond and click, `lotus2/motion.mp4` looks down into the Library garden, `fall11/motion.mp4` approaches and leaves the cascade and `up23/motion.mp4` follows the upper forest handoff. They predate the final soil, crest and architectural refinements. The interaction logs are `controls08/events.json`, `controls09b/events.json`, `act14/events.json`, `lotus3a/events.json` and `lotus3L/events.json`.
