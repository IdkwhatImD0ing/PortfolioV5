# Bridges and the flight between stops · 17 December 2026

Watch the sky through the opening gate at 117. The pavilion now sits over a succession of timber bearings, cantilevers and stone piers. Follow the sunlit flank down to the damp masonry at 132. At 144 turn 13° in yaw and 7° in pitch to see the next stretch of the climb behind the pines.

## From reference to structure

- [Chengyang Yongji Bridge, Rutger van der Maar](https://commons.wikimedia.org/wiki/File:Chengyang_Yongji_wind-and-rain_bridge.jpg) helped establish the scale of transverse timber over a broad pier. Each of the 52 shafts follows a surveyed support in `bridge-paths.json`. Corbels project over the faces they carry. Courses alternate in height and turn the corner with the taper. Paired discharge stains run below the bearings. A separate stone shoe follows the ground sampled around each foot. The Steles crossing has a curved vault with measured springings.
- [Huangshan steps, Politizer](https://commons.wikimedia.org/wiki/File:Huangshan_steps.jpg) and [the north stair of the Hall of Union, Daniel Case](https://commons.wikimedia.org/wiki/File:North_stair_of_Hall_of_Union,_Forbidden_City.jpg) guided the worn lips, dark corner joints, raised carving and width of the traffic paths. Eight flights follow the shipped step edges. A CPU check against 120,420 locations on the old top faces caught diagonal matches at 58 rows. Those rows now share the correct endpoints. The separate gate climb has 288 risers. Each of its twelve circular panels joins two carved half slabs. The dragon, crane, clouds, feathers and scales come from swept strokes and cut heights. Close geometry carries the relief and the smaller cuts affect the surface slope and cavity light.
- [The Tianzi pillars, ICOLEF](https://commons.wikimedia.org/wiki/File:Piliers_de_gr%C3%A8s_des_monts_Tianzi,_Zhangjiajie_(2026).jpg) and [the Wulingyuan pillars, Scott Edmunds](https://commons.wikimedia.org/wiki/File:The_sandstone_pillars_of_Wulingyuan_(53963199701).jpg) suggested a change from scattered boulders to long vertical cracks crossing thin, nearly continuous beds. Broken fingers and ledges now carry roots. The five wind-shaped pines and three broadleaf silhouettes have paired side views generated from branching geometry. The near grove keeps modelled boughs and needles. The photos were used for study only.

## Light and streaming

`scripts/causeway-rays.mjs` turns the local Blender-axis reference meshes into a CPU ray intersection tree. The piers sample a 13-ray solar disc and 48 cosine-weighted sky directions at each of five stations across each face, down the length of the shaft. Separating the two lets the late flight cool the stone without erasing shade beneath a ledge. The cut stones and timber use material coordinates in metres. Wider salt and water marks survive after individual joints become smaller than a pixel. The rock beds also store the sky and sun separately. These samples estimate static visibility. They do not solve indirect transport.

The runtime entry points are `addBridgeTrimSliced`, `addCauseway` and `addCausewayRocksSliced` under `client/src/app/sect/experience`. The stairs, railings and pier meshes each follow their area's visibility. The winding stair borrows shorter braces where its pitch changes. Low preserves the silhouettes with fewer cuts. High and Balanced use the existing ground and stone textures for weathering. The Forge crossing adds linked iron at 44 bays over the original 323 timbers. On the next crossing, the 21 separate stepping stones keep the intentional openings through to the cloud sea. At Mission Hall they meet a sill, border stones and a worn apron. The approach preserves the space around the seven star drums.

A distant cliff can occupy much of the view while its real area has yet to arrive. Seven stand-ins use measured profiles of the loaded escarpments. The two highest areas also get reduced wall meshes lit from the corresponding atlas. Changes are limited to identified connected groups in the backdrop and checked against the applicable pack revisions. The replacement retires with its own proxy group. Peaks spanning several areas stay with the backdrop. This keeps the Library and Forge crests in place when the courtyard below unloads. The extra ledges at 1127 restore the split skyline lost during an earlier simplification. The Scroll walk now excludes grass at the threshold, with planting confined to the adjoining beds.

For a stalled Arena load, the distant sword now retains its grip, guard, bevels and red fissures. `causeway-duel.mjs` simplifies the actual 66,048-triangle local sword separately by alloy. It projects the letter shapes from the existing court's luminous triangles onto a single-channel coverage mask. The stonework, joints and bronze rings are shaded from their local dimensions. Forty banners use the original anchors, eight dyes and embroidery on a stationary drape. The whole replacement is one draw. The detailed sword, live cloth, court and interaction still arrive through the normal Arena loader.

## Local comparisons

The following files live under the ignored directory `.playwright-mcp/lumen/causeway/`. Each pair has matching camera, look, exposure and grade in its `take.json` records, High at 1600 × 900, muted and with WebGL error 0. These are development checkpoints. The first bridge and Mirror comparisons use the start-of-night build on port 3194. Other pairs follow individual changes on port 3201. Some surrounding scenery also changed during development. Contact sheets `dusk/ascent.png` and `dusk/crossings.png` show the pairs in order.

| View | Earlier | Later |
| --- | --- | --- |
| Imperial stair | `rails0a/02-f78_0_-26.png` | `dirt2/01-f78_0_-26.png` |
| Through the footgate | `before/00-f117.png` | `cross1/00-f117.png` |
| Cloud Bridge bearings | `before/01-f132.png` | `cross1/01-f132.png` |
| Mirror slope | `ridge0/01-f144_13_7.png` | `cross1/02-f144_13_7.png` |
| Pine roots above the stair | `before/05-f158.png` | `cross1/03-f158.png` |
| Ridge behind Forge | `beacon0/02-f352.png` | `beacon3/02-f352.png` |
| Iron crossing | `middle0/01-f418.png` | `chain2/01-f418.png` |
| Crossing as the camera turns | `middle0/02-f428.png` | `chain2/02-f428.png` |
| Mission threshold | `stairs1/01-f597_5_-19.png` | `dusk/03-f597_5_-19.png` |
| Spires above the Scroll gate | `../tablet/third/04-f1127_-7_0.png` | `dusk/01-f1127_-7_0.png` |
| Side of the exit walk | `outer2/04-f1131_-31_-21.png` | `dusk/02-f1131_-31_-21.png` |

`dusk/free-look.png` compares an earlier ridge checkpoint at 144 against the baseline. Both `ridge0/` and `ridge1/` have `02-f144_-85_-7.png` and `03-f144_28_-8.png` with matching camera and grading. The first row checks the preserved foreground grove, the second shows the pier beneath the pavilion and the new outline beyond it. The close Mirror slope changed again after those captures.

`duel/proof.png` compares the old stand-in, new stand-in and loaded scene in that order at 516, 503 and 542. `duel/silver/scores.json` records one held Arena request, identical camera matrices, motion 0 and WebGL error 0 in all six new views. The proxy harness uses `proof=clean`. It records the matrix and load state but lacks separate exposure telemetry. For the Library bridge behind the Arena, see `distant/live3/proof.png`. To inspect terrain close up, see `dusk/terraces.png`, `dusk/lawn.png` and `dusk/welcome.png`.

At 516 the average absolute RGB difference during the load fell from 39.2 to 22.9 levels over the court and from 15.1 to 11.2 around the sword on a 0–255 scale. Each comparison uses the stand-in and the loaded image from the same run. The banner area changed less, from 15.2 to 14.6. `duel/error.json` records the fixed crop rectangles and the difference between the two loaded images. These measurements describe the visible change when the mesh arrives. They include background pixels and say little about a surface's realism.

Three details still change visibly in the forced Arena stall. The gate below the camera, the right-hand pavilion base and the moving metal highlights simplify before the load completes. The far trees use crossed profiles and reveal them at steep angles. At Mission Hall the lamp shadow ends abruptly at a curb. On Low, the Abode stand-in uses the moon direction from the late approach, so its shafts stay cool even if viewed early across the valley. The last Low colour correction has CPU test coverage only in this set of comparisons.

## Rebuilding the data

Use Node 22.18 or newer from `client/`. These are CPU tools. Start with the corresponding local scene packs and the outputs of `craft-reference.mjs`, `bridge-paths.mjs`, `escarpments.mjs` and `install-craft.mjs`. The visibility and cliff tools also read the Blender export folders under `blender/xianxia-sect/out/`. Run only the relevant steps when a source changes. The scripts write their default output into this checkout.

```sh
node scripts/causeway-light.mjs
node scripts/causeway-flights.mjs
node scripts/causeway-geology.mjs
node scripts/causeway-headwall.mjs
node scripts/causeway-garden.mjs
node scripts/causeway-spires.mjs
node scripts/causeway-spires.mjs --divide
node scripts/causeway-spires.mjs --basin
node scripts/causeway-spires.mjs --ravines
node scripts/causeway-spires.mjs --outer
node scripts/causeway-rims.mjs
node scripts/causeway-fells.mjs
node scripts/causeway-duel.mjs
node scripts/causeway-crowns.mjs
node scripts/causeway-relief.mjs
node scripts/causeway-flight.mjs
```

`causeway-rims` needs the original strip layout. `causeway-fells` uses seed triangles in the compressed backdrop. Check the seed groups and bearings if an underlying model is repacked. `causeway-duel` reads the local backdrop, Arena and `fx/arena-jian.glb.gz`. Its latest regeneration matched the installed JSON byte for byte. Keep the first twelve hex digits of each WebP's SHA-256 in `causeway-canopy.ts` or `finish-maps.ts`. The current sky foliage, rail relief and stair panel use `bbd190927a62`, `9b558b82fcdc` and `34afb44fe53a` respectively.

## Costs and checks

Geometry totals below sum every area. Streaming and frustum culling determine the part drawn in a given frame. Bytes cover vertex and index arrays. These figures describe the resulting geometry, including the older stair work it replaces.

| Geometry | Detailed triangles | Detailed bytes | Low triangles | Low bytes |
| --- | ---: | ---: | ---: | ---: |
| Piers and Steles vault | 341,680 | 6,486,330 | 84,592 | 1,663,902 |
| Rail and stair meshes | 330,772 | 6,848,062 | 99,092 | 1,632,576 |

The three WebPs total 259,946 bytes. The fourteen `causeway*.json` files under `src/lib/sect` total 735,360 bytes or 384,871 bytes when individually compressed with gzip level 9. Those are source sizes. The production JavaScript includes parsing and other scene code, and its transfer size depends on how the build splits and serves it. The Arena portion is 59,095 bytes compressed, 5,117 sword triangles and a 768 × 768 R8 glyph map with mipmaps. It requires no extra scene-pack request.

The focused run passed 90 tests across ten files. The affected modules also passed scoped TypeScript and ESLint. The tests cover bounds, 16-bit indices, cancellation, budget, revisions, plant contact, packing, shader composition, seam closure and the 96 corners at the bottoms of the Low Abode shafts. Run the same group from `client/`.

```sh
node node_modules/vitest/vitest.mjs run src/app/sect/experience/causeway \
  src/app/sect/experience/architecture.test.ts src/app/sect/experience/grass-jobs.test.ts \
  src/app/sect/experience/reflect/garden.test.ts src/app/sect/experience/bridges.test.ts \
  src/app/sect/experience/pine-boughs.test.ts src/app/sect/experience/rock-outcrops.test.ts --maxWorkers=1
```

The local browser harness starts muted before site scripts run and blocks off-site and API calls. From `.playwright-mcp/lumen/`, these commands reproduce the central comparisons against the local development server. Use fresh output folders for another run.

```sh
node take.mjs causeway/check-bridge '78:0:-26,117,132,144:13:7,144:-85:-7,144:28:-8,158,174' 3201 high
node take.mjs causeway/check-hills '418,428,597:5:-19,1103,1127:-7:0,1131:-31:-21' 3201 high
node proxy.mjs causeway/check-arena 3201 arena '503,516,542' high
```
