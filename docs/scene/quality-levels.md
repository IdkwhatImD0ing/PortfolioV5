# Quality levels of the new flight

What High, Medium and Low draw, what they cost, and what is guessed. Measured on 22 December 2026 with all 64 packs in
place and no baked light yet; the last changes of that day (`new-renderer-log.md`) cost no hold more than 0.2 ms. The numbers for the renderer are in `client/src/stage/quality.ts`, the screen sizes in
`client/src/stage/sect-scene.ts` (`TIER_LOOKS`), and who gets which level in `client/src/lib/sect/scene-choice.ts`.

## What each level draws

| | High | Medium | Low |
|---|---|---|---|
| For | graphics cards | chips built into laptops, small machines | phones, tablets, cards with little room |
| Most pixels of the canvas | 5.2 million | 3.7 million | 1.6 million |
| Drawn at (a side), then built up over time | 100% | 75% | 67% |
| Textures | 2K | 2K | stone and wood 512, relief 256; leaves 1K, relief 512 |
| Geometry files | all detail | all detail | light copies (below) |
| Detail may be off by, pixels | 1 | 1.5 | 4 (letters 1.2, leaves 1.5, cast figures 2.4) |
| Sun shadow maps | 4 of 2048 | 4 of 1536 | 4 of 1024 |
| How often each is drawn, in frames | 1, 1, 1, 1 | 1, 1, 2, 2 | 2, 2, 4, 4 |
| Things too small to draw, pixels | 1.2 | 1.6 | 6 |
| Samples for soft shadows, mirrors, corners | full | full | about half |
| Petals, birds, lanterns | all | 60% | 35% |

The light, the sky, the materials and the silhouettes are the same on all three. A slow device then gets a smaller
drawing size step by step (down to 60% a side) from the scene itself.

## Card time

Mean of the frames in which nobody else used the card, in milliseconds, RTX 5090. The view is 2560 x 1440, so High draws
2560 x 1440, Medium 1920 x 1080 and Low 1130 x 636. A dash: the card was never quiet in that run.

| Frame | High | Medium | Low |
|---|---|---|---|
| 45 stair | 2.66 | - | 0.73 |
| 93 gate | 3.0 * | - | 0.91 |
| 200 mirror | 2.66 | 1.6 * | 0.88 |
| 352 forge | 3.7 * | 2.2 * | 0.98 |
| 516 arena | 2.83 | 1.9 * | 0.80 |
| 619 mission | 3.49 | 2.21 | 1.11 |
| 772 library | 3.50 | 1.94 | 0.88 |
| 974 steles | 3.0 * | 1.97 | 0.96 |
| 1091 jade slip | 2.5 * | 1.61 | 0.77 |
| 1208 formation | 3.9 * | 2.15 | 0.92 |
| 1380 abode | 3.5 * | 2.18 | 0.94 |
| 1639 summit | 1.53 | 1.07 | 0.54 * |

\* one quiet reading or the fastest fifth of a noisy run, so a little less sure.

Medium takes about 60% of High's time, as wanted. **Low misses its aim of 0.6 ms**: it takes 0.5 to 1.1. Where it goes at
the forge: shadows 0.24, choosing what to draw 0.19, air 0.17, surfaces 0.12, light 0.09, fire and smoke 0.07, the rest 0.1.
Nearly half of it does not depend on the number of pixels, so drawing smaller helps less than one thinks.

Shadows are the largest part on every level. They used to be drawn with the detail the eye would need, not the detail the
shadow map can hold; now a map's own pixel decides. Before that, at 772 on High, the culling list for one map ran over
(167,000 runs for 131,000 places) and some shadows were lost without a word. The list holds 262,000 now.

## Memory on the card

Counted from every buffer and texture the renderer makes (`gpu/memory.ts`), in MB, all packs loaded, 2560 x 1440 view.

| | High | Medium | Low |
|---|---|---|---|
| Textures of surfaces | 458 | 458 | 28 |
| Geometry | 250 | 250 | 201 |
| List of visible triangles | 96 | 96 | 34 |
| Shadow maps | 67 | 38 | 17 |
| Pictures the size of the screen | 291 | 204 | 79 |
| Sky, cloud, mist, probes and the rest | 162 | 98 | 99 |
| **Together** | **1,324** | **1,144** | **458** |

High stays under its 1.5 GB. At the largest canvas (5.2 million pixels) the screen pictures grow by about 120 MB, to 1.45 GB,
so there is little room left. The cheapest next cut is the list of visible triangles: 96 MB hold 24 million corners, and the
fullest view seen needs 6.4 of the 12 million in its half.

**Low misses its aim of 350 MB** by about 100. Its column was counted again on 23 December with the baked light in it, as a phone
sees it (393 x 852 at 3); the day before, without that light, it was 435, and with it 544. `phone-memory.md` has what was cut. What would close the gap: letting go of packs far behind (the buffers only
grow today, so it needs a list of free places), or vertices of 16 bytes in place of 24.

## The light copies for Low

`node scripts/stage/low-packs.mjs` writes `low/<pack>.spk` and names them in `scene.json`. The flight's path is fixed, so the
script knows how near every thing ever comes. It leaves out levels of detail that Low never picks from there and thins the
finest one that is left. 101 MB become 74 MB, and the vertices shrink from 183 to 130 MB. (First 66 and 119 MB, but then
coarse floors lost up to 59% of their area and fell apart into shingles. Now a level that loses area is thrown out, except of
plants.) Rock may be 18 pixels off, the floating islands 1.5: against the sky every facet shows.

That last number matters: they have to fit into one buffer of 128 MB (134 million bytes), all that WebGPU promises. So the
script runs **after** the light bake and after `build-scene.mjs`, each time the packs change. Without it the page falls back
to the full packs, and a phone that keeps to the promise cannot start the scene.

## Devices with the least WebGPU promises

Everything above the defaults that the renderer asks for:

| Asked for | Default | Needed by | On Low |
|---|---|---|---|
| One buffer binding over 134 million bytes | 134 | vertices, 183 | fits, 130, with little to spare |
| 10 storage buffers a shader | 8 | the light bake only | never more than 8 |
| BC textures | none | High and Medium | ASTC where there is no BC; with neither, plain pictures of half the width |
| Time queries, `rg11b10ufloat` targets, 32-bit filtering | none | the lab, smaller buffers | goes without |

Low ran in the lab with the bare defaults and no extra feature, without an error. Our own ASTC packer was checked by letting a
software decoder unpack its blocks: colours come back at 34 to 41 dB, relief at 22 to 54 dB (BC on the same pictures: 37 to 49
and 32 to 42).

A card whose buffers end at less than 256 MB gets Low and Low's files, whatever is picked. A browser without WebGPU, or with
only a software adapter, gets the old scene as before.

## Estimates, not measurements

Nobody here has these devices. The figures are the card times above times a rough ratio of raw speed, which ignores memory
speed, heat and how a phone's card draws in tiles.

- **RTX 4070 laptop**, taken as 6 to 7 times slower than the RTX 5090: Medium 6 to 16 ms, High at 2560 x 1440 9 to 27 ms. So
  Medium should hold 60 pictures a second, and High would need its drawing size lowered at the heavy stops.
- **Phones**, taken as 25 to 60 times slower: Low 14 to 28 ms on the fast ones, 32 to 67 ms on the slow ones. 30 pictures a
  second need 33 ms, so the slower half would not hold it.

## Portrait screens

Seen at 390 x 844 with the panel up. With the old turns the feet of the gate, the yin and yang of the arena, the lower row of
orders and the pagoda's ground floor lay under the panel, and the right edge cut the moon and the pavilion of the summit.
`PORTRAIT_TURN_NEW_DEG` in `client/src/lib/sect/opening.ts` puts them back. Still out of the picture: the outer relics of the
forge, most of the arena's banners, and most of the steles.
