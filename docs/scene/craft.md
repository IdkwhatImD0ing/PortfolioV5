# Blender detail and lighting along the flight

## Terrace remesh, 2026-12-17

The current pack keeps Blender's props, gate pine sockets and juniper. The final
rock batch for **each of the eleven stops** now comes from
`client/scripts/escarpments.mjs`. Its inputs are the shipping terrain extracted by
`craft-reference.mjs`, the camera path, area anchors and the measured bridge
parapets. It reads no master file and writes separate output under
`blender/xianxia-sect/out/escarpments/`. The earlier nine Blender rock shells
described below are intermediate results. After a Blender rebuild, run the
following from the repository root to restore the current cliff pass.

```powershell
$pack = 'client/public/sect/full'
$ids = (Get-Content -Raw "$pack/meta.json" | ConvertFrom-Json).areas.id
node client/scripts/craft-reference.mjs
if ($LASTEXITCODE) { throw 'Reference extraction failed' }
node client/scripts/bridge-paths.mjs
if ($LASTEXITCODE) { throw 'Bridge extraction failed' }
node client/scripts/escarpments.mjs
if ($LASTEXITCODE) { throw 'Cliff generation failed' }
foreach ($id in $ids) {
    $file = "blender/xianxia-sect/out/escarpments/$id.rock.bin"
    node client/scripts/install-craft.mjs --target $pack --chunk $id --rock $file
    if ($LASTEXITCODE) { throw "Install failed for $id" }
}
node client/scripts/bridge-paths.mjs
```

The generator traces radial intersections against the shipped cliff, cuts
faults through multiple dipping beds and scatters rooted pines, fragmented
caps, exposed roots and hanging growth. It reserves the gate's stair cut
and adds separate ledges beside the abode waterfall and summit bird.
On the approach to Heart-Mirror Terrace, two sloping breaks interrupt
the joints. Larger projecting beds each carry leaning fragments with
matching dip, with pines growing from the edges of exposed ledges.
Direct visibility and diffuse occlusion are traced offline against the
rock and its additions, then stored as vertex colours. Nearby architecture
and the older tree batches do not cast into this approximation. The runtime
stone shader still applies relief and the night transition. Distant shrine
peaks get instanced buttresses in `lib/sect/karst.ts`. Gate pine shoots
fork on High and Medium and share the travelling gust in `lib/sect/wind.ts`.

| Measured across the eleven area packs | Previous | Remeshed |
| --- | ---: | ---: |
| Rock triangles in the additive pass | 93,792 | 521,930 |
| All area triangles | 18,241,800 | 18,669,938 |
| High bytes | 118,452,491 | 120,367,137 |
| Low bytes | 93,968,586 | 95,883,376 |

These are stored counts before culling. The gate's High pack grew by
177,614 bytes. Rock adds a batch at the arena and summit and reuses the
existing batch elsewhere. The gate's 5,068 sockets generate 30,408
runtime triangles on High and Medium and 5,068 on Low. The installation
updates both tiers. Regenerating bridge paths last refreshes their revisions.

Visual references for the fractured shoulders and open crowns were
[Tianzi sandstone pillars](https://commons.wikimedia.org/wiki/File:Piliers_de_gr%C3%A8s_des_monts_Tianzi,_Zhangjiajie_%282026%29.jpg)
by ICOLEF / visualtravelguide.com ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))
and [a lone pine on Huangshan](https://commons.wikimedia.org/wiki/File:HuangShanClifftopLoneTree.JPG)
by Arne Hückelheim ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)).
The generated geometry contains no photographic pixels.

## What is editable

The sources are `bake_craft.py` and the six `craft_*.py` files in
`blender/xianxia-sect/sect/`. Blender 5.0.1 generated one working file per area in
`blender/xianxia-sect/out/craft/`. These local files are ignored by Git.
Each opens at the portfolio's hold camera. The gate also has the opening camera at frame 27.

The original master scene and source texture library were absent from this checkout.
Each set uses the corresponding shipped high-detail GLB as a fixed, neutral-colour mesh
named `<area>.caster`. Its triangles receive light and occlude the new pieces during the
Cycles bake. This supplies the original architectural geometry, terrain and paving.
The separate tree batches, distant scenery, painted atlases and effects appear on the site.
Use the browser for the final composite.

- The mountain gate has carved bracket sets, cloud patterns, roof ornaments, bells,
  four suspended silk lanterns, eight leaning pines, exposed roots, vines and ferns.
  The pines have bent limbs, drooping needle clusters and small wind-driven tips.
  `craft_sprays.py` tests the outer shoots against the canopy from three directions
  along the approach. It transfers the local Cycles light to the visible tips.
- Nine terrace walls have an outer layer of folded sandstone and moss. The generator
  casts rays against the existing rock, varies the bed and fault depths, then places
  juniper on the exposed ledges. The older wall shows through in the deep channels.
  This replaces the browser's first set of terrace outcrops. Background spires still
  share instanced geometry and use the existing backdrop vegetation atlas.
- The arena sword has a bound grip, relief guard, inlays and a jade centre. The summit
  has a lotus crown, bronze roof ribs and eight hanging lanterns.

## Light and materials

The daytime sets use a low western sun, a broader amber light and a graded sky.
The abode uses the original blue-hour key direction at 252° azimuth and 28° elevation.
The summit uses moonlight at 45° and 22°. The lanterns have emissive silk and local
point sources. Cycles records direct and indirect diffuse illumination with two diffuse
bounces, plus emission, in the face-corner `Light` attribute. The export averages corners
that share a vertex, compresses the highlights and converts the mesh to Y up.

The browser keeps the original texture atlases and live lighting. It projects a small
pool of amber light onto existing architecture near each new lantern. This is an
approximation of spill on the old surfaces. The baked meshes already include it.
The sandstone uses the site's noise field and, when available, its rock scan.
The shader reads relief across the light direction to bring out broken edges.
It separates bedding, damp seams and chips by scale, with coarser detail in the
distance. The abode stone keeps its own twilight colours throughout the descent.
See the [sky and airborne light](../sect/lux.md#sun-shafts-postshaftsts) for
the cloud bake and the weather field.

## Regenerate

Run from the repository root after installing the client dependencies and fetching
Git LFS objects. Substitute the path to Blender if it is outside PATH. The two
Blender commands with `--save` regenerate the working scenes, so keep manual edits in
a separate file. Add `--cpu` to bake with the CPU. Each area can be built independently.

```powershell
$walls = 'gate','mirror','forge','mission','library','steles','scroll','formation','abode'
$props = 'arena','summit'
$script = 'blender/xianxia-sect/sect/bake_craft.py'
$sprays = 'blender/xianxia-sect/sect/craft_sprays.py'
$out = 'blender/xianxia-sect/out/craft'
$pack = 'client/public/sect/full'
node client/scripts/craft-reference.mjs
if ($LASTEXITCODE) { throw 'Reference extraction failed' }
blender --background --factory-startup -t 10 --python-exit-code 1 --python $script -- @walls --samples 256 --save
if ($LASTEXITCODE) { throw 'Terrace bake failed' }
blender --background --factory-startup --python-exit-code 1 --python $sprays
if ($LASTEXITCODE) { throw 'Gate spray export failed' }
blender --background --factory-startup -t 10 --python-exit-code 1 --python $script -- @props --samples 192 --save
if ($LASTEXITCODE) { throw 'Sword or summit bake failed' }
foreach ($id in ($walls + $props)) {
    $extra = @()
    if ($walls -contains $id) { $extra = @('--rock', "$out/$id.rock.bin") }
    if ($id -eq 'gate') { $extra += @('--sprays', "$out/gate.sprays.bin") }
    node client/scripts/install-craft.mjs --target $pack --chunk $id --model "$out/$id.model.bin" @extra
    if ($LASTEXITCODE) { throw "Install failed for $id" }
}
node client/scripts/bridge-paths.mjs
```

To rebake a manually adjusted gate, keep the caster, sandstone name and `Light`
attributes intact. Apply mesh modifiers before export. New meshes need a face-corner
float colour attribute called `Light` and a diffuse or emissive material. Keep the
lamp coordinates in the client in sync if moving lamps. With the variables above,
the following uses the open file's materials and lights, writes both binary streams
and leaves the edited file untouched. The tip file is valid only while the pines
and their lighting match the saved bake. If the trees or lights were edited,
omit `--sprays` and its path until the placements have been regenerated. The
placement script checks the generated pine vertex order and positions.

```powershell
blender --background "$out/gate.blend" --python-exit-code 1 --python $script -- gate --opened --samples 256
if ($LASTEXITCODE) { throw 'Bake failed' }
node client/scripts/install-craft.mjs --target $pack --chunk gate --model "$out/gate.model.bin" --rock "$out/gate.rock.bin" --sprays "$out/gate.sprays.bin"
if ($LASTEXITCODE) { throw 'Install failed' }
node client/scripts/bridge-paths.mjs
```

The reference extractor skips earlier additions. The installer replaces just the
generated tail of the GLB, updates both tiers, their byte counts, triangle counts and
content hashes. The bridge fitter records the corresponding revisions. Repeat the
sequence after a full upstream scene replacement. Recheck the gate planting, stairs,
lamps and fittings whenever the reference moves. Refresh the [loading posters](../sect/lux.md#loading-posters)
after changing the approach.

## Browser cost and checks before the terrace remesh

The new meshes total 508,824 triangles spread over eleven areas. Each GLB adds at most
two batches. Positions are 16-bit, colours are 8-bit linear RGBA, and meshoptimizer
compresses the streams. Both texture tiers share the geometry and need no extra
texture or geometry requests. The combined area packs including trees grew from
116,421,093 to 118,452,491 bytes on High and from 91,940,442 to 93,968,586 on Low.
The opening gate accounts for 1,114,822 additional bytes on High. These counts
exclude the global pack, sky and separately streamed live maps.

The gate includes 5,068 branch positions, directions, colours and random seeds in
the model node's extras, 16 bytes each before base64 encoding and gzip. The
browser turns these into 10,136 more triangles on High, half as many on Low.
One indexed draw uses a 128 × 128 cutout with mipmaps to break up the canopy.
No individual branch objects are needed. The editable sets and compressed
geometry are independent of the generated sky.

Distant tree crowns share one instance buffer and switch index ranges by distance.
Different outward and return thresholds prevent flicker. The 1,729-pose camera
simulation with normal area culling measured 4.8% fewer submitted crown triangles
on average and 13.7% fewer at the gate hold. Those percentages refer only to the
crowns. The two tiers of every area are checked in `craft-assets.test.ts`.
Re-extracting the eleven reference sets reproduced their original bytes, and
reinstalling the gate in a scratch pack reproduced both GLBs byte for byte.

At frame 144 (Cloud Bridge), the same camera on High at 1366 × 768 in local
production Chrome on an RTX 4070 Laptop GPU gave the following renderer counts.
All eleven chunks were resident. The newer versions draw four in full at this
point, with distant stand-ins beyond the active range.

| Version | Submitted triangles | Draw calls |
| --- | ---: | ---: |
| Original | 19,885,901 | 944 |
| First browser pass | 7,135,570 | 459 |
| Blender pass with distant crown detail | 6,646,415 | 464 |
| Denser pines, relief and cloud lighting | 6,837,340 | 464 |

The first Blender pass measured a median GPU frame time of 7.56 ms over 120 samples at
this stationary view. This excludes browser scheduling and CPU waits while
moving between areas.

A separate run of that version at 1600 × 900 used the visible portfolio interface,
an 80-step wheel scroll to the summit, then the return. Including ten seconds
of settling in each direction, the 4,216 animation-frame intervals measured
8.8 ms at the median and 24.3 ms at the 95th percentile. Fourteen exceeded
50 ms and three exceeded 100 ms, with a maximum of 159.9 ms. There are still
occasional hitches. This measures local Chrome on the laptop, with cached and
uncached assets mixed, and does not predict performance on a phone.

## Scrolling with the denser vegetation

Area geometry now reaches the GPU through the texture queue. Each step binds a group
of meshes with a zero-length draw, aiming for 4 MiB of unique attribute and index
buffers. A single geometry can exceed that. The backdrop stays demand-loaded.
New texture uploads during motion target 4 MiB per band on eligible maps, down
from 8 MiB. An area warming up at rest can use 2 ms of small steps per frame.
Visible work still comes first.

The grass worker receives the surface layout produced for scattering.
The page transfers ownership of the scratch buffers and receives packed root
locations without copying the arrays. If the worker fails, the same generator
runs in short slices between frames. Nearby trees use a spatial index to query
canopy density. The Heart-Mirror probe shows full terrace geometry, with more
distant scenery supplied by the backdrop. That keeps a newly visible area from
starting another six-face capture.

To check the flight, run the production server locally, then run the following
from `client` with Chrome and `playwright-core` available. As in `render-probe.mjs`,
`PLAYWRIGHT_CORE` can point to a separate installation. Use `auto` to check
automatic quality selection. The measurements below fixed the tier to High.

```powershell
node scripts/flight-probe.mjs 3150 high
```

The probe opens a fresh muted browser at 1600 × 900 on the home page with the
normal interface. It waits 12 seconds after Enter, sends 80 wheel events of
380 pixels spaced by 120 ms plus browser dispatch time, pauses ten seconds,
then repeats in reverse. The page measures intervals between animation callbacks.
The active portions exclude the two end pauses. The timed part has no screenshots.

| Metric on the RTX 4070 Laptop GPU | Previous Blender pass | Before panel change | Repeat before panel change | Final |
| --- | ---: | ---: | ---: | ---: |
| Outbound wheel p95 | 42.3 ms | 21.0 ms | 21.0 ms | 27.7 ms |
| Return wheel p95 | 29.3 ms | 20.9 ms | 20.8 ms | 20.9 ms |
| Entire run p99 | 41.9 ms | 27.9 ms | 27.7 ms | 27.8 ms |
| Intervals above 50 ms | 28 | 4 | 8 | 6 |
| Intervals above 100 ms | 8 | 1 | 3 | 2 |
| Longest interval | 229.3 ms | 118.2 ms | 173.5 ms | 104.3 ms |

All four local High runs completed the route in both directions. In the two
intermediate runs, the first portfolio panel appeared during a long frame.
A Chrome trace showed the cost of painting the panel for the first time.
The final build keeps the panels on separate compositor layers and marks
hidden panels inert. The gate spike did not recur in the final run. The six
remaining intervals above 50 ms were on the ascent, with the two longest
near the mirror and the summit. The return stayed below 50 ms.

The repeat used the checked-in probe. The other runs used the same wheel
sequence with additional timing diagnostics. Scheduling, graphics memory
pressure and cache state can change these numbers across runs. The stationary
GPU time at Cloud Bridge was 6.53 ms at the median over 120 samples.
