# The forest and the light · 17 December 2026

This is the second review of the flight. The [first review](field-notes.md) documents the architecture, water, scene packs, source credits and the earlier production measurements. In the local comparison gallery, **Original** is the scene before either revision, **Previous** is the end of that first review, and **New** is this pass.

## What to look for

| View | Photograph | What changed in the scene |
| --- | --- | --- |
| The two pines above the stairs at 27 | [Huangshan, Peter05031960](https://commons.wikimedia.org/wiki/File:Huangshan_mountain_peak_pine_trees.jpg) | The upper shoots have a fine, light-catching edge. Gaps let the sky show through between clusters. The flowering trees have separate sprays. |
| Cloud Bridge at 144, then turn right 85° and down 7° | [Zhangjiajie at dawn, Dcpeets](https://commons.wikimedia.org/wiki/File:Zhangjiajie_at_dawn_1.jpg) | Only patches of stone face the sun. The lee of the next peak stays cool, with mist crossing the gaps. Nearby pines lean over the edge. |
| Behind the pagoda at 772 | [Cloud sea above Huangshan, JesseW900](https://commons.wikimedia.org/wiki/File:Sea_of_clouds_viewed_from_the_top_of_Huangshan.jpg) | The darker shoulder overlaps two paler ranges. The nearer sill breaks apart into trees and patches of exposed stone. The small shrine stays in view above the left cliff. |
| The reverse view at 1647, right 154° and down 12° | [Tianzi pillars, ICOLEF / visualtravelguide.com](https://commons.wikimedia.org/wiki/File:Piliers_de_gr%C3%A8s_des_monts_Tianzi,_Zhangjiajie_(2026).jpg) | Follow the setbacks of the individual stone beds and the groves growing from their lips. The daylight photograph is a reference for rock structure and plant scale only. |

The pine study is [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), the other three are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The gallery presents the source images at display size. None is pasted into the rendered scene. See the [first review](field-notes.md) for the photos of architecture and material scans.

## Decisions made in the browser

**The horizon.** A repeated pointed profile was visible even with materials off. The new three ranges use displaced cross sections, saddles and branching gullies. Only the crest gets two additional intermediate samples per span. A 16-bit indexed buffer has 55,296 vertices and 86,016 triangles. It adds about 1.9 MiB of vertex and index storage to the old mesh. The rock and tree cover use the existing packed ground field, filtered according to their projected size. An early version repeated its weathering in rows. Reading adjacent depth slices of the field broke up the rows.

**Nearer stone.** Coordinates are measured from connected pieces of the shipped meshes. Outcrops share instanced geometry, with additional geometry for tapered hanging rock. A first attempt at the small islands exposed flat undersides. A second test at the pond showed a squared-off rock poking out over the valley. The long attached fins now turn back into the supporting mass, while hanging rocks narrow towards staggered tips. The library's east face has a height limit where it crosses the sightline to the temple. The shader separates broad bedding, damp runnels and tilted planes of the existing CC0 rock scan. Gradients from the unwarped face filter the fine chips. The coarser tier omits those reads.

**Light.** The low sun's direction comes from the scene export. The existing shaft map now includes instanced spires. Depth differences along the sun ray separate distant blockers from surface contact. A nine-sample footprint softens that estimate. Filtering it in the air pass reuses the depth-aware blur and keeps an extra full-resolution target out of the frame. The close-up lighting still comes from the bake and live maps. This is an approximation to long-range shade. It cannot distinguish every emissive surface or reconstruct the full indirect light transport. The weather field changes density along each view ray and modulates the arriving light. The sky uses higher, stretched strands above the lower clouds. The world-space sky projection is still a limited approximation at steep angles.

The split between integrated air and background radiance draws on [Hillaire's real-time atmosphere model](https://onlinelibrary.wiley.com/doi/10.1111/cgf.14050) and [Wronski's work on volumetric fog](https://www.advances.realtimerendering.com/s2014/wronski/bwronski_volumetric_fog_siggraph2014.pdf). The engine retains the existing ray march and analytic height haze. The new world-space field, geometry and shader code were written for this scene.

**Trees.** The study of [SpeedTree rendering in GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering) helped separate the light coming through a leaf from the shadow inside a crown. The near pines use tapering wood and wind-driven needle fans. Eighteen former sprite records at the library, bridge and summit are retired only when their replacements are installed. The other replacements use existing branch positions in the streamed batches. Tree preparation yields during streaming. Individual leaf and needle maps are generated locally and mip-filtered.

A fresh reviewer saw five unlabelled stills. The weakest was the sideways bridge view. The reviewer identified an apparently solid carpet of rounded trees, umbrella-shaped silhouettes on the right and a pipe-like trunk on the gate approach. The earlier pass had already replaced the large swirling leaf pattern, but the shape still gave the trees away. The next pass changed the outline itself.

Each close broadleaf crown now has four overlapping masses with eight smaller sprays. At grazing angles they fade according to projected area. This fixed bright spikes on the left of the bridge view. The detailed broadleaf crown costs 96 triangles, the other detailed crowns 80 and distant ones 32. Switching depends on the closest point of the batch and has different thresholds in each direction to avoid switching back and forth during a reversal.

In the second review the forest and bent pines read better. The reviewer could still see flat-topped shrubs on the right and an empty slope right beside the steps. I added uneven leaders among those shrubs. A measured cross section of the stair bank carries roots, fractured slate and low shoots in the same two batches as the pine. The irregular bark wraps the measured trunk through the bend. When rebuilding the area in Blender, recheck the hard-coded contact positions in `pine-boughs.ts` and the ground heights in `stair-bank.ts`. The sprite replacement checks vertex positions and topology in each tier before removing anything.

## Validation

The latest local site is [the normal homepage](http://127.0.0.1:3193/). The [comparison gallery](http://127.0.0.1:3190/#mountains) includes the intermediate tree study, three photographic comparisons, the original and previous versions of all thirteen views, and fixed-exposure bounce controls. The review files and clips are local to the ignored `.playwright-mcp` directory.

- The final isolated production build, client lint and TypeScript passed. Vitest passed 2,888 tests in 141 files, with five skipped. This used four workers and a 20-second timeout per test. No running dev server shared the build folder.
- The full 13-view High production sweep used the same camera matrices, motion time zero and 1600 × 900 buffers as the two earlier builds. I repeated 27, 93, 144, 217 and the right turn after the last local change to the gate geometry. No failed chunks, pending light handovers, GL errors, shader warnings, negative colour samples, NaNs or infinities were reported. The probe found no alpha values outside its ±0.001 tolerance for the unit interval. Before the last fix a few edge samples reached 1.00293. The trunk shader now bounds its interpolated width ratio on partially covered pixels. The contact and shaft upsampling loops specify level zero explicitly on their single-level textures, removing a Windows driver warning about undefined derivatives.
- Automatic selected High on this machine. The highest fragment sampler counts were 15 on High and Automatic, eight on Medium and five on Low, with 16 available. The Low path has no HDR post target. The tier sample covered Auto at 93 and 217, Medium at 144 and 772 and Low at 27, 144, 1380 and 1647. The first two Low views were captured again with the revised stair bank.
- The interface run on the preceding landscape build used the same controls. It covered map jumps, wheel reversal, drag, arrow keys, a pond click and double click, toggling all three tiers, adaptive steps, WebGL loss and recovery, portrait touch, reduced motion and both versions of the text page. Emulated portrait used 412 × 860 CSS pixels with a 618 × 1290 buffer. All tests set the music preference to muted before page scripts, muted the browser and blocked remote and backend requests. A physical phone, audible music and production voice service were not tested.
- The two new loading posters were built from the live production start with the existing poster script. Desktop and phone registrations measured 0.027 and 0.305 CSS pixel respectively. The landscape WebP is 1640 × 972 at 79,500 bytes. The portrait WebP is 884 × 1100 at 59,034 bytes.

To compare the most demanding side view, use a fresh directory and the local Chrome probe from `client`. To inspect the moonlit valley, change the frame to 1647, yaw to −154 and pitch to −12.

```powershell
$env:PLAYWRIGHT_CORE = (Resolve-Path ../.playwright-mcp/node_modules/playwright-core).Path
node scripts/render-probe.mjs --base http://127.0.0.1:3193 --channel chrome --tier high --clean --still --settle --frames 144 --yaw -85 --pitch -7 --label grove --out ../.playwright-mcp/grove
```

## Production timing

The [visitor route](../sect/smooth-flight.md) ran on Windows in headless Chrome 159.0.8154.59 on the RTX 4070 Laptop GPU using WebGL 2 through ANGLE D3D11. The viewport and drawing buffer were both 1600 × 900 at DPR 1. Each tier started a new process, then opened a new tab in the same context. Automatic chose High. The runs used the normal Enter button and wheel input. Remote services and audio were blocked. Screen recording was off.

Enter is in seconds. Transfer counts use the encoded byte totals reported by Chrome. Columns with two times show median and 95th percentile callback intervals in milliseconds. The combined interval includes two ten-second rests, when callbacks can continue even if the scene skips drawing. The wheel columns show the moving sections separately. Each condition ran once. Browser callbacks can differ from the frames presented by the GPU.

| Choice | Scene | Enter | Enter bytes | Total bytes | Combined | >50 ms | >100 ms | Worst | Out | Back |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Auto cold | Previous | 12.052 | 69,223,795 | 269,041,863 | 8.7 / 19.3 | 9 | 1 | 102.9 | 16.4 / 25.6 | 16.1 / 24.3 |
| Auto cold | New | 12.096 | 69,241,048 | 274,848,102 | 7 / 20.8 | 9 | 0 | 76.4 | 13.9 / 27.9 | 13.9 / 20.9 |
| Auto warm | Previous | 7.199 | 59,238,919 | 257,531,295 | 8.8 / 18.2 | 5 | 0 | 74.4 | 16.2 / 25 | 16.1 / 24.7 |
| Auto warm | New | 7.604 | 59,256,172 | 259,074,240 | 7 / 20.8 | 4 | 0 | 69.6 | 13.9 / 21 | 13.9 / 20.9 |
| High cold | Previous | 12.326 | 69,223,795 | 269,041,863 | 8.3 / 20.8 | 11 | 2 | 182.8 | 16.5 / 26.3 | 13.9 / 20.9 |
| High cold | New | 13.132 | 69,241,048 | 269,059,116 | 7 / 20.9 | 10 | 0 | 76.3 | 13.9 / 27.8 | 13.9 / 20.9 |
| High warm | Previous | 8.090 | 59,238,919 | 257,531,295 | 8.6 / 18.4 | 7 | 0 | 91.4 | 16.3 / 25.4 | 16.2 / 23.5 |
| High warm | New | 8.219 | 59,256,172 | 257,548,548 | 7 / 20.8 | 3 | 0 | 83.3 | 13.9 / 20.9 | 13.9 / 20.9 |

Relative to the previous build the first visible load increased by 17,253 transferred bytes in all four samples. The full High flights differed by that same amount. Automatic transferred another 5.79 MB cold and 1.53 MB warm beyond that difference. The number of cache hits also varied across the runs. The additional geometry is constructed locally. There is no new landscape texture download. These measurements do not identify a single cause of the variation in total transfer.

The longest callbacks still clustered on the initial climb and at the summit. Both cold runs had an interval above 50 ms at scroll positions 1,520 and 4,560. At the bottom of the page Auto had five and High had four. Neither return had an interval over 50 ms. A preceding trial of the mountain changes recorded a cold High maximum of 118.1 ms and a warm maximum of 91.5 ms. The final four runs had no intervals over 100 ms. Warm active scrolling improved at the 95th percentile. Cold outward p95 rose by 2.3 ms on Auto and 1.5 ms on High. High also took 0.806 s longer to reach Enter on a cold start. These are real costs in this sample. They leave room for visible hitches, particularly on the first trip.

## Limits of the comparison

A natural silhouette in the stills is only one test. Even the new trees use small fixed planes for individual needle sprays. A few tips show their shape against the moon. The closest rocks in the sideways view still have planar edges, and the lowest shrubs can look clipped. The glowing moon and suspended islands remain deliberately fictional. The photographed forest has more variation in species, branch density, rock colour and local shadow than the scene.

## Motion review

The [gate, pond and waterfall movies](http://127.0.0.1:3190/#film) are real-time Chrome compositor frames. The 1440 × 810 camera follows the existing spline under a time-based frame override. The two gate clips use the same 16.6-second approach and return from 27 to 154. The clean one keeps the lighting and atmosphere with a neutral display treatment. Wind and water advance on the page clock, so their phases vary between takes. Each output frame at 30 fps uses the nearest captured timestamp. A gap holds a frame without interpolation. The pond detail is a crop from the 217 recording.

| Initial take | Captured frames | p95 capture gap | Largest gap |
| --- | ---: | ---: | ---: |
| Gate, finished | 513 | 42 ms | 97 ms |
| Gate, neutral | 537 | 35 ms | 49 ms |
| Pond, 9.9 s | 291 | 49 ms | 76 ms |
| Waterfall, 1332–1389 over 10.9 s | 345 | 42 ms | 55 ms |

The moving paths had one rehearsal each. On the finished pass the program count jumped from 135 to 146 near frame 52. The longest capture gap ended 2.60 seconds into the recording, about 150 ms later. That is a timing correlation. A browser recording alone cannot separate driver work from capture overhead.

For each take I looked at the adjacent images across the longest gap, the largest change in average brightness and the largest average absolute change, measured at 128 × 72 in greyscale. The largest whole-image brightness step was 3.52 levels out of 255, as the waterfall camera moved past the rock. The largest changes on the gate route were under the eaves. I saw no full-frame flash or sudden change of exposure. In the fixed pond view, a petal reaches the surface near four seconds. Its disturbance travels through the left edge of the ring. Small ripples are easiest to see in the matching crop. These checks cannot exclude local shimmer.

The local browser test decoded all 73 still image elements and all five video elements. It opened all 32 image comparisons, checked synchronized gate playback and tested the comparison controls at 390 CSS pixels wide.

### Second gate take

I repeated the finished gate route with two 14.8-second rehearsals on a fresh page before recording. The program count stayed at 146 for the whole take. The recording contained 535 samples over the same 16.6 seconds. Its 95th-percentile capture gap fell to 35 ms and the maximum to 49 ms. The largest whole-frame brightness change in this repeat was 3.78 levels, again under the gate. The gallery uses this smoother take for synchronized playback. The [first take](http://127.0.0.1:3190/gate-pass-one.mp4) remains available. The extra rehearsal is specific to this diagnostic recording. A visitor still encounters the original streaming and warm-up schedule measured above.
