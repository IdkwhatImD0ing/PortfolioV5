# Far trees as lit crowns

Status on 2026-11-12: on the branch, High tier only. Part of the pull request opened on 2026-11-14. Round 58 was reviewed
and partly taken back (below). What is left passes its tests but has not been seen in a capture yet.

## Why

The owner, 2026-11-10: "far away objects show up as blocks which breaks the immersion", and "we
might need to replace some of the models like grass trees etc ... see how saltline does it".

The blocks were the far trees. Each one was a baked card: three flat textured quads, one of them
lying flat on top. Most of the flight looks down on the forests, so the flat quads showed as green
plates. Saltline, the game the owner pointed at, loads no model files: it builds from code and
lights live. Far trees now work that way.

## How it works

1. **Where the trees are.** `bake_trees.py -- instances` writes
   `out/web/full/veg/instances.json`: every plant the web draws (56,035), with its place, height,
   radius, family, whether the bake draws it as a near mesh or a far card, and whether the low sun
   reaches it. It needs no bake, only the tree plan and the sun ray casts a tree build leaves in its
   cache.
2. **The page's files.** `blender/xianxia-sect/tools/sect_veg.py` (plain Python, on the PC) turns
   that into `client/public/sect/full/veg/<area>.veg` and `index.json`: 24 bytes a plant, 1.35 MB
   in all. It keeps pines, shrubs, bamboo and blossom trees and drops grass and lotus.
3. **The crowns.** For every plant the bake draws as a card, the page draws one or more instances
   of an 80-triangle shell (`lib/sect/veg.ts`): a rounded crown for broadleaf trees, shrubs and
   blossom, a spire for Masson pines, a plume for bamboo, and three to five flat pads for Huangshan
   pines. Each crown is made lumpy in the vertex shader by its own noise, and each has its own width
   (0.72 to 1.12 of the plant's radius), brightness and tilt of hue, so a forest is not a field of
   equal balls.
4. **The light.** The fragment shader lights each crown from the bake's key light, with the
   plant's own sun value on top, a cool sky tint in shade, darker undersides, and a glow at the edge
   when the view looks toward the sun. Boughs 1.3 to 3.4 m across change the light only: each has a
   lit side, a shaded side and a darker crease. Leaves are two fine brightness fields that fade out
   before they get smaller than a couple of pixels. The edge is eaten away by a fine noise so it is
   ragged. A crown sunk among taller neighbours, or shaded by one toward the sun, has a darker lower
   half. Then the scene's grade and haze, as the baked trees get.
5. **Cards near, crowns far.** A card has the baked detail and looks right from the side and close
   up, so the cards are kept and each tree is drawn by one or the other. The ground is cut into
   9 m cells. A cell's trees are crowns when the camera is farther than the cell's switch distance
   (150 to 230 m, each cell its own) or looks down on it more steeply than 11 to 19 degrees. The
   card's fragment shader and the crown's vertex shader run the same lines
   (`card-shading.ts` `farCutCellGlsl`), so one of the two always draws.

## Switches and numbers

- Quality: `vegShells`, on for High, off for Medium and Low (they keep the cards everywhere). On a
  High the page picked by itself, the quality ladder turns the crowns off when frames run slow,
  right after live light, and the cards come back. It climbs them back right after MSAA. A High
  the visitor picked keeps them.
- URL: `?veg=0` forces the cards, `?veg=1` forces the crowns on any tier.
- Look: everything is in `VEG_LOOK` in `lib/sect/veg.ts` (round 58's parts: `boughs`, `depth`).
  The switch distances are in `CARD_LOOK.farCut`.
- `?debug=1` puts per-area counts on `window.__sectVeg`, and the boughs' strength on
  `window.__sectVegBough` (below).
- 48,915 card plants. The backdrop's 8,915 are always loaded.

## Round 58: boughs, bites and depth

Reviewers of round 57 called the far forests "a hazy mass of round blobs". Round 58 tried three
things, all in the page (`lib/sect/veg.ts`):

1. **Boughs as relief.** The bough field (1.5 to 3 m cells) was read with its slope
   (`sectVegNoiseD`, the value noise with its exact gradient, mirrored in TypeScript), on a lattice
   turned off the crown's axes (`VEG_BOUGH_TURN`) so the blobs do not line up in rings. The normal
   leaned down the slope (a median of 15 degrees) and the creases kept 70 % of their brightness.
2. **Bites.** The outline was cut by the same field, by up to a quarter of the projected radius
   where the boughs dip. Every crown was made 1.077 times larger to keep its area.
3. **Depth among crowns.** One number per crown, worked out in the page from the plant list when a
   chunk loads (the `.veg` file is unchanged): how far its top sits below neighbours within its
   radius, and how much of its lower half a neighbour toward the sun shades under the 7 degree sun.
   A deep crown's lower half loses 60 % of its sun and 20 % of its brightness. Over the twelve plant
   lists the median crown is 0.79 deep, and about a quarter are 0.

### What the review found

The review with crops (`.playwright-mcp/survey/review_r58_page.md`) found the round a small net
loss: the average stop score fell from 4.52 to 4.46 out of 10. Mirror, mission, scroll and
formation each lost 0.2 or 0.3; abode gained 0.3. The crowns were the cause:

- **The bites** caused 32 of the 48 confirmed regressions, and all 4 severe ones: holes through
  crowns, chips floating in the sky, straight cuts, and pads like flat lily pads.
- **The boughs** caused 8. They helped a little where a crown is far and small on screen, and hurt
  where it is near, large on screen or seen from above: "crumpled foil", "molten clay", "folded
  slabs".
- **Depth** caused 2: pine pads in the sun lost their lit tops.

The bites were wrong in the maths. They took the projected radius as rho = sqrt(1 - (N.V)^2), which
holds only on a sphere. On a flat or tall crown, and on a pine's flat pads, much of the inside has a
normal turned away from the view, so it counted as rim and was cut: a hole in the middle, or a
straight cut along a pad. Round 57's ragged edge (a fine noise with a threshold that rises toward
the edge) never cuts that deep, and reviewers did not flag it.

Depth went wrong the same way. It found the lower half by the direction from the crown's centre.
On a flat pad that direction is near level almost everywhere, so about a fifth of a pad's top (seen
from above) counted as lower half.

### What was taken back, and what was kept

1. **The bites are gone.** `VEG_LOOK.rim` and the 1.077 widening are out, so crowns are round 57's
   size again. Round 57's ragged edge is back as it was: noise cells of 0.45 m or 0.08 of the
   crown's radius, a threshold from 0.3 to 0.85 toward the edge, a soft cut with alpha to coverage
   on a multisampled buffer and a hard one without. It keeps about 0.9 of a crown's face-on disc.
2. **Boughs change the light only, and softer.** The lean is 0.45 (a median of about 10 degrees at
   full strength, was 15) and the deepest crease keeps 80 % (was 70 %). Both ease off to 35 % of
   themselves while a bough cell grows from 12 to 36 pixels on screen, and they still fade flat when
   a cell nears a couple of pixels. The crease eases toward its mean over the field, so a crown's
   brightness does not change with the strength. Cells are seeded from 1.3 to 3.4 m (was 1.5 to 3),
   so lumps differ more from crown to crown.
3. **Depth goes by the height on the shell.** The lower half is where the unit shell point (before
   the radii) is low, so a flat pad's top keeps its sun: about 1 % of a pad's top counts as lower
   half now, against about a fifth before. The underside's darkening still goes by the direction
   from the centre, as before.

The boughs' strength is one shared uniform, `uVegBough`: x the lean, y the deepest crease's
brightness (1 is no crease), z the share of both kept when a cell is large on screen. Every chunk's
material uses the same object. With `?debug=1` it is `window.__sectVegBough`, so it can be tuned
from the console, for example `__sectVegBough.set(0.6, 0.7, 0.5, 0)`. The page draws on demand, so
scroll a little to see the change.

Numbers:

- `light.gain` is still 1.22, round 57's. Round 58 kept it too and matched its crease's mean to
  round 57's gaps instead. Now the softer crease keeps 0.938 of the brightness on average, against
  0.910 for round 57's gaps (3.1 % brighter). Depth at the forests' mean depth (0.6) takes about
  2.9 % back seen from 10 to 70 degrees above. Together that is within 0.1 % of round 57.
- At that depth a round crown is about 3 % darker than round 57's seen nearly level and 4 % brighter
  from 70 degrees, and the same on average within about 1 %. Easing off or fading flat moves it by
  under 2 %.
- Noise per pixel: 40 hashes (round 57: 56, round 58: 24). Two more varyings: the unit shell point
  and the edge's cell size. Still one float per crown more than round 57.
- Building a chunk's crowns, depth included, takes 5 to 38 ms on the owner's PC, once per page.

Left out on purpose:

- Pixel-sized leaves and holes. They would shimmer while the camera moves.
- A leaf-sized fringe on the rim. It would be gone by 110 to 140 m, and the crowns start at 150 m.
- Stands of trees sharing a tone. Each crown's own variety would swamp it, and the cards would not
  match it at the switch.

### What the last review saw

The whole round was reviewed again after these fixes (`.playwright-mcp/survey/review_r58_final.md`).
None of the first review's crown faults came back: no holes, no foil, no pine pads without their lit
tops, no brightness step where the shells take over from the cards. But the reviewers also saw no
gain: "far crowns: no visible change at any stop", and far forests still read as smooth domes. So
the lumps are harmless and nearly invisible at their present strength. Making far forest read as
canopy needs real crown shapes (cards baked from the new leafy trees, or shells with gaps), which is
a Blender job, not more shader.

## Stand-in trees keep their cards (2026-11-14)

An area that is not loaded shows as a stand-in from the backdrop: its rock, its buildings and its
trees as cards. Stand-in trees get no shells, because an area's shells come with its own files.

They lost their cards anyway. In `backdrop_trees.glb.gz` the backdrop's own far trees and all eleven
areas' stand-in trees are meshes of one material, `trees.cards.backdrop`. The switch distance is a
uniform on the material (`setCardFarCut`), and `farCardMeshes` leaves the stand-in meshes out, but
the material it set the distance on was theirs too. So on High every stand-in tree further than
150 to 230 m was cut and nothing drew in its place. At the gate the far spires stood bare.

An independent review of the pull request found it by reading the code, and a capture confirmed it.

- `prepare.ts` now gives stand-in tree meshes their own copy of the card material, with its own
  switch-distance uniform that stays at 0. It is the same shader, so no extra program is built.
- A test in `prepare.test.ts` builds the far trees and a stand-in on one shared material, as the
  file has them, and checks that the cut reaches the far trees only. The older test in
  `veg-mesh.test.ts` gave every mesh a material of its own, which is why it did not catch this.
- Checked in a capture on High, 1600 x 900: at the gate the spires have their trees again
  (4,249 pixels change, all among the far stand-ins), and the summit view is the same to the pixel.

## Trunks (2026-11-15)

The owner, looking at the far places drawn in full: "Far trees dont hav etrunks".

A crown covers only the top of its tree. A broadleaf crown's centre sits at the tree's height
less the crown's half height, so the lower 40 percent or more of the tree was empty air and the
crown floated. In a forest nobody saw it. On single trees it read as green balls hanging over the
ground, most of all on the far pagoda island seen from the arena. Since far places are drawn in
full (`background-fill.md`), there are many more far trees with crowns on screen.

Every crown tree now has a trunk.

- **Where.** From the tree's foot to its crown's centre, so it ends inside the crown and no gap can
  show. A Huangshan pine's trunk runs to its top pad's centre: one leaning line that the pads were
  laid along. Shrubs have none.
- **What it is.** A ribbon of two triangles that always faces the camera (`plantTrunk`,
  `vegTrunkVertexGlsl` and `vegTrunkFragmentGlsl` in `lib/sect/veg.ts`; `createTrunkMesh` in
  `experience/veg-mesh.ts`). At 150 m and more a trunk is 1 to 4 pixels wide, so a cylinder would
  be wasted.
- **How thick.** The foot's radius is a share of the tree's height, taken from the scene's own
  trees in `blender/xianxia-sect/sect/lib/nature.py`: broadleaf and blossom 0.04, Huangshan pine
  0.045, Masson pine 0.025, bamboo 0.008. It is held between 4 cm and 60 cm and under 0.3 of the
  crown's radius, and the top is 0.45 of the foot.
- **Never thinner than 1.4 pixels.** A thinner ribbon is widened to that and made fainter by the
  same share, so a far trunk fades out and does not flicker.
- **Colour.** The scene's bark, mixed 40 percent toward the darkest colour of the tree's own
  canopy, so trunks sit in the canopy's shade. Lit by the key light and the plant's own sun value,
  then the same grade and haze as the crowns.
- **When.** By the same ground-cell switch as the crowns, tested at the foot, so a trunk is drawn
  when its tree's crown is. Near the switch a card can still be drawing its top while the foot
  already counts as far. There the ribbon draws only the part the card has cut (the same test run
  per pixel at the pixel's height), so a card's own trunk and the ribbon never both show.
- **Not drawn** with `?veg=0`, on Medium or Low, or after the ladder turns the crowns off: the
  cards come back and they have their own trunks.

All numbers are in `VEG_LOOK.trunk`. `window.__sectVeg` (with `?debug=1`) has `trunks` and
`trunkTriangles` per area.

Checked in a browser against the build before (production builds, 1600 by 900, High):

- At the arena the pagoda island's trees stand on thin hazed trunks, and so does the grove on the
  forge's pillar. At the gate the grove across the valley has a row of stems, and a pine's floating
  pads are joined by one leaning trunk. Looking back from the summit, the far pillar tops' trees
  have trunks. No crown was left floating, and no trunk stood without a crown, on a shrub, through
  a roof or beside a card's own trunk.
- 28,998 trunks in all, 58,000 triangles. A view gains 8 to 12 draw calls and at most 0.2 ms of
  GPU time (2.37 to 2.45 ms at the arena).
- Scrolling slowly past the arena and the steles, two stills 0.3 s apart differ by the same
  number of pixels as before, so the trunks add no flicker.
- With `?veg=0` and reduced motion the page draws what the build before drew, to the pixel.

Not checked: High with MSAA off, where a far trunk cuts out once it is under 0.7 pixels wide. In a
reflection the least width is counted in the main view's pixels, so it is a little thin there.

## Forest preparation and culling (2026-12-16)

On every tier, `experience/prepare.ts` now writes each packed near-tree instance into the final
buffers for its cell. Positions are still 32-bit floats. UVs keep their original format, including
the floating-point coordinates on some needle cards. The trunk primitive no longer copies the
unused second UV set it shares with the needles in Blender. Other input layouts keep the general
merge path.

The High tier also groups far crowns into smaller instanced draws. `crownBatches` in
`experience/veg-mesh.ts` splits large forests along the longer horizontal axis after computing
each crown's shade from its neighbours. Each batch has a sphere large enough for its displaced
crowns. Three can skip a grove outside the current camera's view, including in a reflection.
All batches of a chunk share one material. The trunk ribbons remain a single draw per chunk.
With `?debug=1`, `window.__sectVeg.chunks.gate.batches` gives the gate's batch count.

The vegetation and live-light exporters now refresh the asset fingerprints in
`public/sect/full/manifest.json` through `blender/xianxia-sect/tools/sect_revs.py`.
The existing loader uses the same versioned URLs for preloads and on-screen textures.
The browser can reuse unchanged maps and forests across page loads without asking the host
to revalidate each file. A changed map or forest gets a new URL.

| Local check | Before | After |
| --- | ---: | ---: |
| Merged near-tree vertex and index buffers across all eleven areas | 269.61 MB | 201.43 MB |
| Median CPU time in `prepareScene` across the eleven tree files | 1,139 ms | 705 ms |
| Mean far-crown triangles submitted per stop, High with all areas resident | 3,228,051 | 1,606,749 |
| Mean far-crown draws per stop under the same conditions | 10 | 30 |

The CPU comparison used seven runs of each version in alternating order on the same machine
with Node 26 and GLTFLoader. It timed synchronous preparation after meshopt decoding, with
stubbed image decoding. Both versions produced 217 merged cells with 5,040,444 triangles.
The checksums matched for positions, indices, decoded UVs used by the materials, and bounds.
The crown comparison used Three's camera frustum against the 49,414 crowns at the eleven
1600 × 900 stops. These counts describe geometry submission. Frame time also depends on the GPU,
draw overhead, overdraw and later rendering passes.

### High tier distant crown detail

Every grove starts with the 80-triangle shell. The flight camera selects the 32-triangle
shell only when the nearest point of the grove's bounding box exceeds both 380 m and
68 times its largest crown radius. Some tree crowns span 24 m, so a distance limit alone
can change a large silhouette. On the return trip the thresholds fall to 320 m and 60
radii to prevent flicker. The box includes displacement. The trunk ribbons keep their
original two triangles.

Both shells occupy a single vertex and index buffer per grove. The smaller one adds 408
bytes per batch, or 29,376 bytes across all 72 batches. Changing the index range leaves
the instance data, draw count and shaders untouched. The main camera sets the range
before the reflection passes. The debug triangle count reflects the selected ranges,
before frustum culling.

The following Three.js simulation traced all 1,729 camera samples in order, including
the stop framing offsets, at 1600 × 900. It used the High tier's area distance limits
with all sets ready. Counts cover crowns in the main camera frustum.

| Crown triangles | Fixed detail | Distance selection |
| --- | ---: | ---: |
| Mean over the full forward flight | 1,133,402 | 1,079,136 |
| Gate hold | 1,505,440 | 1,298,896 |
| Mean over the eleven stops | 1,103,076 | 1,054,500 |
| Mean over the same stops with all distant sets enabled (`?far=1`) | 1,606,749 | 1,337,823 |

Eight changes of detail intersected the camera frustum during the default flight.
The median projected diameter of crowns in view at those changes was four pixels,
estimated using the longest axis before displacement. The 95th percentile was 14 pixels.

## Not done

- Near trees are still the baked models. From close up some read as low-polygon lumps.
- Crowns cast no shadows of their own.
- The changes after the review have not been captured. Worth looking at: the four stops that lost
  the most (mirror, mission, scroll, formation), crowns just past the 150 to 230 m switch and seen
  from above, pine pads in the sun, and High with MSAA off (a hard cut instead of the soft one).
  The bough strength is worth tuning live there before it is settled.
- The underside's darkening still goes by the direction from the crown's centre. On a flat pad that
  dims the top a little (a few percent).
- Depth sees only the crowns of its own chunk, so a crown at the edge of an area misses neighbours in
  the next one.
- Each plant's sun value is for the 7 degree sun. The key light reaches more of them, so the shader
  gives every crown a floor of light (`VEG_LOOK.light.floor`).
