# The floating islands

Twenty-eight islands along the flight, from stones of 20 m to a court of 180 m, and the Ice-Fire Island. Built by
`client/scripts/stage/isles.mjs` on the rented machine (two minutes; a body that has not changed comes from its cache).

| Part | File | What it does |
|---|---|---|
| Table | `client/src/stage/scene/isles.ts` | Which body hangs where, how large, in which frames, with what on it: houses, a fall, a rag of cloud, the mover it rises and sinks with |
| Bodies | `scripts/stage/isles/bodies.mjs` | Thirteen outlines, each grown together from lumps: `dawn`, `brush` (a writing brush held point down), `court` (a range stood on its head), `keep` (the evening palace: a deep fang, a high shelf, crags in the middle), `boat`, `crescent` (the sickle moon on its back), `eye` (broken through, an old pine in the hole), `peach` (round), `bowl` (a tarn that runs over), `block`, and the small `crumb`, `shard`, `leaf` |
| Stone | `isles/body.c`, `isles/stone.mjs` | The stone itself, broken the way our cliffs are, its mesh, levels and weather |
| Growth, houses | `isles/garden.mjs`, `isles/houses.mjs` | Trees, ivy and roots; pagoda, hall, house, pavilion |
| Sight | `isles/sight.mjs` | What the flight sees of them, for the tests and for placing |
| Ice-Fire Island | `scripts/stage/rock-island.mjs`, `island/` | Its underside is broken basalt: columns that broke off at uneven heights (`basaltAt` in `body.c`), rubble between them |

## The ice

The glacier's side of the Ice-Fire Island is `iceAt()` in `isles/body.c`: a curtain that stands out in upright ribs, each
reaching down as far as its own water did, fluted icicles under it, and above it a rounded roll that stays under the snow.

- All its blue and white is painted on its corners (the `isIce` part of `body.c`): deep blue inside and low down, pale on
  the ribs, white at thin ends, snow running down over the upper edge. The material row only scales them.
- The row uses the `marble` picture, read large. The `ice` picture has level bands, and on upright ice they looked knitted.
- After a change: `rock-island.mjs`, `build-scene.mjs` (the page reads materials from `scene.json`), `low-packs.mjs`.

## Placing one

`src/stage/scene/isles.sight.test.ts` looks at every island through the whole flight, with the framing of the stops, against
the hills (`height.bin`, and the green ranges beyond it). It fails when

- a large island ends on a crest or goes down behind one, so that it seems to stand there. Either there is sky under its foot
  or it hangs well before a hillside that is much farther away;
- the same body is seen twice within 250 frames. Turning it is not enough: people know the outline again;
- one comes or goes while it is in the picture. It takes 0.9 s to fade, so there have to be some 14 frames on both sides;
- the first one touches the name 日月神教, at 16 : 9 or at 4 : 3, or shows at all on an upright phone. There is no room for
  it whole beside the name there, and half an island at the edge looks like a fault;
- one comes or goes in sight on a 21 : 9 screen, which sees farther to both sides.

It asks the packs, so build them first. The hills it knows are the cloud's map and the rock of `rock-green`, `rock-range`,
`rock-far`, `rock-first`, `rock-later`, `rock-arena` and `rock-mission`; a crag of another pack is not seen by it, so look
at the picture too. What may hide a coming or going besides land (a roof) is listed in the test with its
reason. Smoke does not hide one: it opens again before the fade is over.

Hills are the hard part. Most of the time the free sky over the crests is a band of only 10 to 25 percent of the picture, so wide
and flat bodies fit where deep ones do not.

## On Low

An island is seen all round against the sky, so every facet shows. `low-packs.mjs` treats their stone apart from other
rock (`KINDS.isle`): 1.5 pixels instead of 18, one coarser level beside the finest, and only the two that one flies close by may be
off by more. `NEAR` there sets that for one body in one pack (the island beside the library flight is finer than the
rule). That is paid for with a fourth, very plain make of the houses. Leaves are not checked for lost area any more, in no
pack: with that rule a far pine was drawn from its finest needles and faded to a grey ghost.

## Went wrong once

- The first island was moved left for the phone and came to stand on the gate's tall crag, as if on a needle. The test did
  not know that crag; it does now.
- Two-legged bodies look like pulled teeth, and an L that leans looks like a mushroom as soon as its foot meets a hill.
- A row of stones round an island leaves one of them alone in front of a white cloud, where it looks like dirt on the lens. They
  hang together now, close under the rim.
- `rock-island.mjs` took the hill under the Ice-Fire Island out of `height.bin` each time it ran again. It leaves it alone now.
