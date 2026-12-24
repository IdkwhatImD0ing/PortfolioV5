# The xianxia pass

22 December 2026. The owner flew the finished new flight: "genuinely, this is pretty amazing". What he misses is the myth in
it. His notes, and what is done about each.

| He said | What we do |
|---|---|
| At the end it should be night, with stars | A real night: the meter no longer turns moonlight into evening. Stars, the Milky Way, the moon rises ahead |
| The sun does not travel, at least not in the shadows | It crosses the sky in front of the visitor and sets in the picture. While he rests at a stop the day goes on, so shadows creep. At the arena the great sword's shadow lies across the yin-yang disc on arrival and travels off it in about three quarters of a minute (for that the sun turns back once between the pond and the arena, out of sight of the court) |
| The floating islands are gone. "It's mostly tailored towards xianxia sects ... floating islands and more mythical elements" | Islands in every picture, some with halls, some with falls. The Ice-Fire Island floats again |
| The relics at the forge no longer turn. "making it floating, but in a xianxia aesthetic, where they float based on qi" | They ride a slow wheel round the ding again, and one sees the qi that carries them |
| "The flags at the battle arena, the physics doesn't really make sense" | Real cloth: simulated on the card, in the one wind |
| "Smaller stuff where the environment interacts ... a flower petal would fall into the lake and there will be ripples" | Petals land and ring the water; koi rise, a dragonfly dips, eaves drip into puddles; the pointer stirs the water |
| "I do kind of miss the sprawling green scenery ... tons and tons of trees" | Forested ranges rise out of the cloud, ridge behind ridge. The stone needles stay as accents |

What stays from the brief: photoreal light and surfaces, no trembling anywhere, nothing pops, nothing may cost the smoothness
(95% of frames under 9 ms at 2560 x 1440 on an RTX 5080), readable texts, the same eleven stops and the same path. **Realistic
light on impossible things** is the rule: an island may float, but it is lit, shaded, weathered and overgrown like real rock.

## One wind

`client/src/stage/wgsl/wind.ts`: `gustAt(p, t, way)` in WGSL (needs COMMON) and in TypeScript. Gusts are fronts that travel over the
land at 7.5 m/s. Whatever the wind moves asks there and nowhere else, so a gust bends the grass, then lifts the banner behind
it, then carries off the petals behind that. `env.wind` / `air.wind` hold direction xz, strength, seconds. Direction (0.8, 0.3).

**Banners** (`wgsl/cloth.ts`): a heavy sheet broadside to the wind only leans in it and stands like a board, so banners and
flags get eddies 1.6 times as strong, never weaker than in a wind of 2.7 m/s, and long swells that run down them (`rolled`).
Ribbons and rags are as they were. A pole behind the middle of a wide banner brings whatever got round it back in front: pushed
straight out from the pole, the arena's banners hung over their own poles for seconds with a crease down the middle.

## The far clouds, the night

The heaped clouds that stand along the horizon are a ring, drawn once round by direction, slice by slice (`wgsl/air/heaps.ts`, turns of
its three pictures in `passes/air/heaps.ts`). How many there are along the path: `HEAPS` in `day.ts`; the fewer, the lower they
stay, so that the moon hangs clear of them over the summit. They part before the low sun. They drift with the clock, so which
cloud stands where is never the same twice: judge them at several moments (`lab.mjs --clock 300`).

The Milky Way (`GALAXY` in `wgsl/air/atmosphere.ts`) goes over the sky left of the moon in both last pictures, the summit's stop and
the end, and comes in from the right from 1480 on. Its place was worked out from the camera's path: after a change of that, look at
1500, 1647 and 1729 again. Everything on the sky that moves by itself tells the smoothing over time where it was
(`skyBefore()` in `passes/temporal.ts`).

## Who builds what

Each in a git worktree of its own (`.claude/worktrees/stage-<name>`, branch `claude/stage-<name>`), joined by the lead.

| Name | Part | Files that are his |
|---|---|---|
| lead | sky, stars, clouds in the sky, sun, moon, colour, the joining, the final light bake | `scene/day.ts`, `wgsl/air/*`, `passes/air*`, `sect-scene.ts` |
| isles | floating islands, the Ice-Fire Island | `scripts/stage/isles*`, `scripts/stage/rock-island.mjs`, `scripts/stage/island/`, `scene/isles.ts`, packs `isle-*`, `rock-range-icefire`; in `surface.ts` only `solid()`'s mapping for things on a mover |
| green | forested ranges, more green on rock | `scripts/stage/green*`, `scripts/stage/plants/*`, packs `rock-green-*`, `plants-green*`, other `plants-*` |
| cloth | simulated cloth, trees and grass in the one wind | `passes/cloth*.ts`, `wgsl/cloth.ts`, `scene/cloths.ts`, `scripts/stage/cloth*`; in `surface.ts` only `VERTEX_STAGE`; `geo/cull*` |
| forge | the wheel of relics and its qi | the `forge-*` rows of `scene/movers.ts`, `scene/fx.ts`, `passes/fx.ts`, `wgsl/fx.ts`, packs `forge-*`, `scene/meta.ts` |
| life | petals, ripples, koi, pointer, leaves, drips | `scene/life.ts`, `passes/life*`, `wgsl/life.ts`, new `wgsl/water-events.ts`; in `surface.ts` only `water()` and the puddles |

Shared files (`layout.ts`, `movers.ts`, `stage.ts`, `surface.ts`, `materials.ts`): add rows at the end of a list, keep edits small and in one
place, never reorder or reformat.

## Room

The scene had about 1.5 ms to spare at its heaviest frame. Card time at 2560 x 1440 on the rented RTX 5080, each part's most:
isles 0.35 ms, green 0.5 ms, cloth 0.15 ms, forge 0.15 ms, life 0.1 ms, sky 0.3 ms. Download on High: isles 6 MB, green 6 MB, others
under 0.5 MB each. **Nothing new loads before Enter** except what the first picture shows (isles: 1 MB at most); give every new
pack its row in `NEEDED` and `SHOWS_FROM` (`layout.ts`). On Low all vertices of the scene together must stay under 134 MB (24 bytes each;
129.9 are used): isles at most 60,000 vertices there, green 70,000.

## Every place answers (second round)

22 December, the owner after reading what was being built: "Apart from interacting with the pond, like other place should be
maybe interactable?" So the pond is the first of many. Two layers, both the same all over the sect:

**1. The pointer is a breath of wind.** Wherever it moves, what is light gives way: grass and leaves bend, a banner swells and
swings, petals and fireflies part, and over the cloud sea it draws a furrow that slowly fills again. One place in the code
(the breath: a point in the world, its movement, how fresh it is) that plants, cloth, small life, water and cloud all ask, as
they all ask `gustAt()`. It dies away within a second or two when the pointer rests, and a finger does the same as a mouse.

How it is built (22 December): `wgsl/touch.ts` holds the table. A pointer is a hand that sweeps over the picture, so a row of
it is a stretch of its way as the eye saw it, and whatever lies under that gives way, near or far; the page need not know what it
was. Once a picture the rows are laid out as a small map (`wgsl/breath.ts`), which plants, petals and mist look up; cloth goes
through the rows itself. Cloud is slower and has a list of its own (`wgsl/air/dents.ts`: furrows and hollows, 5.5 s), and
`scene/sea.ts` tells the page where a ray meets the cloud: it does the sums of `CLOUD_PLACE`, so change both together. Plants turn
about their foot; pushed sideways, a crown is drawn out like dough. What a tap sets free (flurry, dust, leaves) are entries with
`tap` in `scene/life.ts`: not drawn and not paid for until then. The march through the cloud and the petals have a second make
without all this for the time nobody touches anything, because even asking cost 0.1 ms.

To see it: `lab.mjs --film 700:700.01:5 --act 0.5:sweep:.15:.86:.85:.82:1` (places on the picture, from the top left), and the same
film without `--act` to compare: all of it runs by the clock, so the difference of the two is the answer and nothing else.

**2. One thing at each stop answers a tap.** The things that hold no text of their own answer at once; a second tap opens what they have to
say, as the pond does. Whatever holds a part of the portfolio (projects, jobs, wins, skills, schools) opens on the first tap,
always.

| Stop | Tap | What happens |
|---|---|---|
| Gate | the two swords | A sword's cry: a glint runs up the blade, the chains shiver, rings run through the puddles |
| Mirror | the mirror | Its face rings like water, and what it shows wavers |
| | the blossom tree | It shakes: a shower of some 380 petals with the low sun through them; nearly a third sail out over the pond and each rings it |
| Forge | the ding | The fire roars up, sparks fly, the wheel of relics is given a push |
| Arena | the great sword | A wave of sword qi over the stones: dust, leaves, and every banner snaps away from it |
| Mission hall | the bell | It is struck: beam and bell swing, a ring in the air, all orders on the wall flutter in turn |
| Library | the flying books | They whirl up round the pagoda and find their places again |
| Steles | a stroke along the letters | They light up as if just written; the leaves before the stone are blown off |
| Jade slips | a stroke along them | They swing one after the other, as chimes do |
| Formation | a pillar, or the dome | The light starts from there; where the dome is touched a ring runs over it |
| Cave home | the fall, the cranes | The water parts round the hand; a crane spreads its wings and bows |
| Summit | the sky | A lantern rises from where one tapped, and goes with the others |

How it is built (22 December): `scene/answers.ts` is the list: what answers, the words for it, how long, which wind it sets free, and
where from and how much later (`from`, `wait`: the log has to swing back before it strikes the bell, so its tap lies half a second in
the future until then). A number there goes by place, so new rows go at the end. The shaders' side is `wgsl/answers.ts`; what the
page moves itself (bell, slips, books, cranes, lamps, the wheel) is `scene/kicks.ts`; the visitor's lanterns are `scene/sent.ts`. Both
layers read the one table: letters and jade light up under a stretch of the pointer's way (`strokeAt`, `strokeOver`), the newest one
while it still grows, and a fall parts where the hand's ray goes through it. `scene/poke.ts` says what a click does where no hotspot
lies: water, a fall, the night sky over the summit, the formation's dome, the sea of cloud, and else a clap. The smoothing over time
(`passes/temporal.ts`) is told where an answer runs, or it would average fast light away.

Rules: a function of the tap's place and time and nothing else, so nothing has to be stored and nothing can hang; over within
a few seconds; never in the way of scrolling, of dragging the view or of a click on something to read; with reduced motion a tap opens
the text at once. The label under the pointer says what a tap does ("Ring the bell"), so nobody has to guess.
