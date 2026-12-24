# The green country

Forested mountains round the flight, wooded slopes at the feet of the nine later stops, and more growth on the rock that was
there. Built by `client/scripts/stage/green.mjs` (under a minute, on the PC, one thread below normal priority; a new carving of
all the land takes two).

| Step | File | What it does |
|---|---|---|
| Land | `green/land.mjs` | Crest lines drawn by hand (`CHAINS`), worn down by a water model. The feet of the stops (`FEET`, `spurs()`) are ribs with ravines between them and bare faces where they broke off. Four layers: `open` (always), `behind` (from frame 300, too high for the sunrise), `feet` (from 314), `library` (192 to 326: the library's feet alone, while its neighbours are not there yet) |
| Sight | `green/sight.mjs` | Which cells of 8 m a visitor can see, in which frames, from how near. The view turns all the way round (free look), so the survey does too; what only a turned view shows is marked `aside` and made plainer. Also adds the land to `height.bin` for the clouds |
| Rock | `green/outcrops.mjs` | Cliffs out of the `rock-range` family, sunk into steep flanks |
| Ground | `green/skin.mjs` | The ground as a mesh, tiles of 256 m. All land over the cloud is there, seen or not (unseen: a few rough triangles), so it has no edge and no hole |
| Crowns | `green/crowns.py` | Pictures of whole crowns, drawn leaf by leaf, in the free corners of the ivy sheet. Where they lie: `green/crowns.json` |
| Trees | `green/trees.mjs` | Stands of 5 to 40 trees as one mesh each, for a gentle and a steep slope. Two families, see below. A tree is a trunk and one to nine round bodies with a crown's picture on each |
| Woods | `green/woods.mjs` | Where which stand grows: the near family within 430 m of the flight, the far one beyond, at 1.3 of its size far aside. Each stand is held against the ground tree by tree; near the flight bushes close what is left open |
| Rock growth | `green/cling.mjs` | Ivy over lips, bushes on ledges, green in joints on all rock along the flight, and within 640 m on what a turned view shows. Nearer than 105 m shrubs instead of tiny pines |

## Near woods and far woods

From 430 m on (`STANDS`, `KINDS`) a stand is some twenty trees of much the same size, each of them one body. Within 430 m (`NEAR_STANDS`, `NEAR_KINDS`) one sees what a mountain wood is made of, so a stand is
planted by a plan, oldest first: one or two old crowns 9 to 14 m tall, heaped from nine heads; spires (cedars) and canes that keep
together in stands of their own; middling and young trees; bushes in every gap. Heights in one stand differ three to four times.

- Which one grows where is `nearly()` in `woods.mjs`: spires on the darker, higher ground, canes in the hollows, maples in threes. A
  meadow near the flight gets bushes, or it is a bald cap.
- A near tree keeps its bodies from level to level (`keep`), and the errors (`NEAR_ERRORS`) are honest, so nothing jumps at a change.
- Trees stand at their full size, within 120 m of the flight at 0.84 of it. Before, the nearest were 0.44 of it: every level then came at 0.44 of
  its distance too, and at 200 m a tree was one ball on a stick, a hundred times.
- Within 66 m of the flight only small makes grow (`near-close`, `near-few-b`), within 35 m only bushes. This is for phones: Low keeps the
  finest level that any single stand of a make ever needs, for all of them. `low-packs.mjs` stops when it is too much.
- The clouds decide until when a stand is there. `cloudTop()` is the page's own sea (`scene/sea.ts`, `seaNow`), laid down as maps
  because the survey asks it a hundred million times. A slope that rises out of the cloud is wooded five metres into it; a valley's
  floor and a hill that is wholly under it are not, or lone tips would stand on the cloud.
- The flat top behind the cliff of reflection (x -143 to -123, z -488 to -448, 101 m) wears broken heads and pines set by hand:
  `CROWN` in `outcrops.mjs`. The slab itself belongs to the rock builder and is as it was.

Leaves under the moon: `wgsl/light.ts` takes the green out of them (`pale`); a crown's own rim and its share of the sky are in
`wgsl/surface.ts`, `leaf()` and the vertex stage (tint byte 210).

It needs `client/out/plants/sprays.json` (`plants/textures.py`; `crowns.py` also `sheet-ivy.png` from there) and keeps the carved maps and the untouched rock map in
`client/out/green`. `plants-cling` counts what grows on the rock already, so it comes after any new `plants-*` of the stops. After a new `rock-range`, `rock-*` or `height.bin` from the rock builder: `node scripts/stage/green.mjs --rock`.
After a change in `CHAINS` or `FEET`: `--carve`. Then `build-scene.mjs`, the click shapes (`collision.mjs`) and `low-packs.mjs`.

Things that went wrong once:

- Boughs as single flat pictures turn into green planks from 100 m on. Round patches of leaves lying on the crown do not.
- A crown is one body in the depth picture. The short march for contact shadows put its own near side in the shade of a sun
  behind it and left a thin bright line round every tree. From 90 to 220 m on leaves skip it (`wgsl/light.ts`).
- Mountains that reach the border of the map give NaN. They fade out 160 m before it.
- A stand is flat, a spur is not: where the ground falls away under its rim a smaller handful is set.
- Indirect dispatches in rows of 65535: the 65536th cluster cost 0.2 ms in idle groups. The rows are 2048 long now (`geo/cull.wgsl.ts`).
- Leaf by leaf pictures of a twig, two metres wide, look like putty or shingles: at a hundred metres one sees clumps with dark
  gaps, not leaves. Pictures of whole crowns cured it with fewer triangles than before.
- Crowns hung in the air at the edge of the cloud: no trunk from the second level on, stands set by their middle only, and trees
  whose ground lay in the cloud. Now the trunk goes last of all, and a stand has to touch the ground with every tree.
- A stand's first and last frame came from what the path sees, so whole hills stood bare behind a visitor who had turned.
- `cloudTop()` was a rough copy of the sea that had it fully risen at frame 250. It climbs until 300, and the hill between mirror
  and forge lost the lower half of its wood in plain sight. Ask the page's own function.
- One body for a whole crown, drawn out downwards to hide the missing trunk, pulls its picture into vertical stripes. Several bodies
  of nearly round shape do not.
- Small round trees on stalks instead of bushes (`leafy()` in `plants/stops.mjs`, `head-*` and `ledge-*` in `trees.mjs`) are toys as
  soon as white cloud stands behind them. Now they are shrubs, green down to the foot.
- After a new sheet from `plants/textures.py ivy` run `crowns.py` again, or the trees lose their crowns.
