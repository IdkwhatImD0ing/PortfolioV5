# The gate and bridge up close · 17 December 2026

This review starts at [90463dd](https://github.com/IdkwhatImD0ing/PortfolioV5/commit/90463dd44f8dac25889462391be69fe03014f40f), the Git checkpoint of the [landscape pass](landscape.md). In the comparisons, **Pushed** identifies that checkpoint and **Local** identifies the foreground revision as tested. The [flight](http://127.0.0.1:3194/) and [19 matched comparisons](http://127.0.0.1:3190/close.html) use a production build of the same home page. The [earlier gallery](http://127.0.0.1:3190/#journey) covers the full journey at that checkpoint. The links require the local servers on this machine.

## Looking at the photographs

Three differences stood out at ordinary viewing size. The pines had solid centres and the flowering trees split into regular forks. The gate sat on large flat rock faces. At the bridge a straight grassy edge and round trees gave away the scale of the bank. The reference photographs guide silhouette, surface and growth. Their weather, time of day and camera angles differ from the flight.

| Camera | Photograph | Look for |
| --- | --- | --- |
| [Gate, 62, yaw −35°, pitch −7°](http://127.0.0.1:3190/close.html#pine) | [Huangshan mountain peak pine trees, Peter05031960](https://commons.wikimedia.org/wiki/File:Huangshan_mountain_peak_pine_trees.jpg) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | A gap below the canopy, horizontal leaders, exposed roots and pale stone next to dark fissures. |
| [Opposite bank, 62, yaw +35°, pitch −8°](http://127.0.0.1:3190/close.html#plum) | [Prunus mume, Yoko Nekonomania](https://commons.wikimedia.org/wiki/File:Prunus_mume_ta1.jpg) and [Red plum in Tsuruga, NevinThompson](https://commons.wikimedia.org/wiki/File:Red_plum_tree_in_bloom,_Tsuruga,_March_2014.jpg) · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Blossom clusters follow thin wood. Bare stem remains between clusters. The lowest sweeping pine trunk needs continuous bark even where branches grow out of it. |
| [Cloud Bridge, 144](http://127.0.0.1:3190/close.html#bridge) and [below the pavilion](http://127.0.0.1:3190/close.html#bank) | [Tianzi sandstone pillars, ICOLEF / visualtravelguide.com](https://commons.wikimedia.org/wiki/File:Piliers_de_gr%C3%A8s_des_monts_Tianzi,_Zhangjiajie_\(2026\).jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Beds break in different directions. Trees occupy soil in the setbacks. The cliff descends in successive ledges where the vegetation thins. |

The gallery shows the original photographs unmodified at display size. They are reference material only. The plants and cliffs are drawn by Three.js.

## What changed between captures

- **Silhouette.** The first new rock batch covered the smooth vertical fins but looked like a mosaic of tiles. The second pass bent adjacent fracture paths together, varied the amount of edge wear and let some lips overlap. The largest forms step back under the grass. Small stone fragments break the base of the bank. Each of the two areas adds one indexed mesh using the existing rock material. Tests exercise the full and reduced geometry, rail clearance, attachment and determinism.
- **Stone in light and shade.** Putting separate moss on every surface made the whole wall green. The local response now replaces most of the earlier green wash on the approach. Three world-space projections bring the measured slopes onto a common tangent plane. An oblique second pattern follows wet areas through the joints. Weighting by pixel footprint lets the old distant material take over gradually. The warm faces keep their baked illumination. A four-tap filter on the existing sun depth map cools shadowed patches on the approach. A one-pixel comparison texture is bound during warm-up and when live lighting is unavailable. The first trial used an empty sampler and produced WebGL error 1282 before the live map arrived. The final probes start from fresh pages and check the whole console as well as the final frame.
- **Trees.** The gate pines had opaque forms behind the needle sprays. Removing those forms exposed a kink in the foreground trunk. Following the mesh's cross sections and connecting successive rings around the branch collars fixed it. The bark now has finer grooves and mottled lichen. Four needle patterns use the direction of each spray for light and soften edge-on streaks. The three flowering plums share one draw. Each crooked leader tapers into secondary twigs. Wind bends the ends of the flowering spurs, with their bases fixed to the wood.
- **The weakest angle.** A reviewer shown unlabelled images chose the leftward turn at the bridge. The square edge and olive domes below the pavilion were still obvious. Replacing the instanced trees alone exposed another solid tree directly behind the first one. The final replacement includes 23 paired placements and 16 trees from the joined mesh on the two banks. The geometry checks protect unrelated trees. The pale diagonal cut now has exposed scree on both sides of the boundary between the gate and mirror chunks.
- **Contact.** The new ledge growth is rooted at 46 measured locations. At frame 174 the dark mark on the top step disappeared when grass was disabled and remained when trees were disabled. Projecting the grass roots into the flight camera located the buried patch at about 69.55 m. The placement worker and its fallback now skip the paved part of this bank for tufts, fringe and shrubs.

## Material sources

[Rock Face 04 by Dimitrios Savva](https://polyhaven.com/a/rock_face_04) and [Mossy Rock by Rob Tuytel](https://polyhaven.com/a/mossy_rock) are [CC0 assets from Poly Haven](https://polyhaven.com/license). The first packed texture carries signed horizontal and vertical normal components in red and blue. Green holds centred log reflectance and occlusion. The second reuses green for the same calculation, red for a lichen mask and blue for the measured ambient occlusion. The first map is 1024², the second 768². The downloads total 819,196 bytes before HTTP overhead. Medium and High share the maps. Low uses the underlying vertex colours and keeps both extra samplers out of its shader.

To rebuild, put the original 2K JPEGs for `rock_face_04` and `mossy_rock` in one directory, each with suffixes `_diff_2k.jpg`, `_nor_gl_2k.jpg` and `_ao_2k.jpg`. From `client`, run `node scripts/pack-crags.mjs <directory>` and compare the printed SHA-256 prefixes with `finish-maps.ts`. The code shares texture lifetime with the existing finish scans. The generated geometry is additive and leaves the packed bridge routes, triangle locations used for picking, and scene revision files intact.

## Browser checks

Chrome used the RTX 4070 Laptop through ANGLE D3D11. The [neutral comparison](http://127.0.0.1:3190/close.html#neutral) keeps the lighting and atmospheric depth while disabling decorative particles and the finishing effects. The 19 paired captures use equal camera matrices, drawing buffers, device pixel ratios, tiers and stopped motion time. Four additional stills check automatic and Medium quality. There were no WebGL errors, failed sets, pending live updates or invalid HDR values on those production probes. High and automatic used up to 15 of the available 16 fragment samplers. Medium used up to eight and Low up to five. Low renders directly without an HDR buffer.

The loading posters were regenerated from the flight. The landscape WebP is 78,624 bytes and the portrait WebP is 59,336 bytes. Across the two landscape source sizes, portrait, desktop and emulated phone the largest measured registration shift was 0.314 CSS pixels on the phone. The quality menu switched through Medium, Low and High. The scene resumed at the gate after a simulated WebGL context loss. The tests ran with sound muted before page scripts and external voice and backend traffic blocked.

The production build, lint and TypeScript passed. The full suite passed 2,911 tests in 144 files with five skipped.

## Motion and controls

The [two gate recordings](http://127.0.0.1:3190/close.html#film) follow the production camera spline from frame 27 to 154 and back to 27. The camera was driven by elapsed time, with wind and water advancing in real time. After two rehearsals on each page, Chrome captured 553 graded and 554 neutral compositor frames at 1440 × 810 across the two 16.6 s takes. The 95th percentile and maximum capture gap both rounded to 35 ms on each take. Each video uses the nearest recorded frame at each 30 fps timestamp, with no generated in-between frames. These are capture intervals. The unrecorded scrolling measurements below reflect page performance.

The program count stayed at 150 during the graded take and 143 in the neutral one. In each take the largest adjacent-frame difference was the gate itself moving past the camera about five seconds in. I also compared the outbound and returning pine, plum, cliff and stair crops near 41, 62, 70, 132, 144 and 151. The new trunks and fissures stay attached in both directions. Small differences in camera timing, leaf positions and the phase of the mist remain visible. The crops are under the videos in the gallery.

The [normal interface](http://127.0.0.1:3190/close.html#controls) returned to the gate after a rapid wheel reversal. The map reached the mirror, library and summit. A tap started a pond ripple and the next interaction opened the reader. Drag and keyboard look, portrait touch scrolling, a sideways swipe, reduced motion and both text paths were exercised. All 20 captured interaction states reported zero GL errors and no failed sets. Touch uses emulation on the laptop. No physical handset was timed.

## Reading the timings

These are local production runs using [the flight route](../sect/smooth-flight.md). Each tier gets a fresh Chrome process and then a second page in the same context. Once Enter is enabled, wait 1.5 s, click, rest 12 s, send 80 wheel steps of 380 pixels at 120 ms spacing, rest 10 s, return the same way and rest another 10 s. The benchmark verifies that it reaches both ends. Enter is the time until the button becomes available. The byte counts come from Chrome's network events. Each interval pair gives median and p95 in milliseconds from requestAnimationFrame. The whole trip includes the rests. The outward and return columns isolate active scrolling. The counts of long intervals and the maximum use the whole trip. One cold and one warm pass per choice are samples, subject to cache and scheduling variation.

Chrome 159.0.8154.59 · NVIDIA GeForce RTX 4070 Laptop GPU · ANGLE D3D11 · 1600 × 900 · sound muted · no screen recording.

| Choice | Scene | Enter s | Enter bytes | Trip bytes | Whole ms | Out ms | Return ms | >50 ms | >100 ms | Max ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Auto cold | Pushed | 6.729 | 69,240,172 | 267,532,548 | 6.9 / 7.1 | 6.9 / 7.1 | 7 / 13.7 | 0 | 0 | 41.9 |
| Auto cold | Local | 6.580 | 70,076,138 | 268,368,514 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 2 | 0 | 55.6 |
| Auto warm | Pushed | 4.135 | 59,255,296 | 257,547,672 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 1 | 0 | 62.7 |
| Auto warm | Local | 3.597 | 60,091,262 | 258,383,638 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 1 | 0 | 76.4 |
| High cold | Pushed | 6.797 | 69,240,172 | 267,532,548 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 1 | 0 | 69.4 |
| High cold | Local | 6.843 | 70,076,138 | 269,894,206 | 6.9 / 7.1 | 6.9 / 13.8 | 6.9 / 7.1 | 0 | 0 | 41.7 |
| High warm | Pushed | 4.085 | 59,255,296 | 257,547,672 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 0 | 0 | 34.7 |
| High warm | Local | 4.171 | 60,091,262 | 258,383,638 | 6.9 / 7.1 | 6.9 / 7.1 | 6.9 / 7.1 | 0 | 0 | 34.8 |

The local run initially looked much faster than the earlier measurements in [the landscape review](landscape.md). Repeating the checkpoint immediately after the local runs also produced much shorter intervals. The table uses the repeat. Both servers used the current poster files during this comparison. The original checkpoint images in the gallery were captured before changing the scene. The rerun controls for the changed session, but the reason for the earlier change in timing is unknown.

The two scans and the accompanying code added 835,966 bytes at Enter. The cold High trip also recorded one fewer cache hit and an additional 1,525,692 bytes beyond that difference. The other three pairs differed by the entry delta alone. High's cold outward p95 changed from 7.1 to 13.8 ms. The warm result was 7.1 ms on both builds. Automatic had two long intervals on the cold flight at scroll positions 14,060 and 2,516 and one on the warm flight at 18,240. None repeated at the same position. No run exceeded 100 ms. These are callback intervals on one machine. They do not establish a display refresh rate or guarantee smooth playback on other hardware.

## Remaining signs of a render

The closest flowers and pine sprays still use small cutout triangles. Fine contours can resolve differently at grazing angles. The deep shade beside the bridge pier still reveals a pattern in the grass, and the more distant floating islands retain simplified undersides. Low shows the simplified facets most clearly, particularly on the lit bank beside the gate. The living foliage moves but the sun depth pass uses a single rest pose per set.
