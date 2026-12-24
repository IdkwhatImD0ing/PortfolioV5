# Log of the new flight

Short notes so the work can be picked up again after a break. Newest at the top of each section.
The brief is [`new-renderer-prompt.md`](new-renderer-prompt.md). The renderer choice is in
[`../decisions/2026-12-21-own-webgpu-renderer.md`](../decisions/2026-12-21-own-webgpu-renderer.md).

## Where it stands

- Branch `claude/sect-new-renderer`, local only. Nothing pushed.
- All eleven stops and what lies between are done, with final light, on High, Medium and Low. The new flight is the default;
  browsers without WebGPU get the old one (`?scene=old` shows it anywhere).
- He flew it on 22 December ("genuinely, this is pretty amazing") and asked for more myth: the xianxia pass (below), finished and joined
  in the night to 23 December. Two rounds of independent checks; the last one: "the owner may see it now".
- Waiting for the owner: his verdict on that, whether it may be pushed, and whether the old scene may go (319 MB of files, about 400 code files; visitors
  without WebGPU would then get the plain page).
- **Before the first push:** the scene's files (`client/public/sect/stage`) lie in many commits by now, from `ed1eef8` on. Only their last state
  may go up, in one commit, or every version stays in Git LFS for good.
- The backend's place list (`server/prompts_sect.py`) has changed too and needs a deploy together with the page.

## How to work on it

From `client/`:

| Job | Command |
|---|---|
| Look at any point of the path | `node scripts/stage/lab.mjs --scene public/sect/stage --shots 60,93:20:-5 --passes` |
| Time a flight in the lab | `node scripts/stage/lab.mjs --scene public/sect/stage --fly 27:217:400 --size 2560x1440` |
| Time a real visit | `node scripts/flight-measure.mjs --base http://127.0.0.1:<port> --query scene=new --label <name>` |
| Rebuild the scene index | `node scripts/stage/build-scene.mjs public/sect/stage` |
| Any heavy command on the box | `node scripts/stage/box.mjs <command>` |
| Keep local jobs quiet | `powershell -File scripts/stage/quiet.ps1` (in the background) |
| Blender on the rented box | `bash ../blender/xianxia-sect/stage/box.sh run <script>` |

The lab, the light bake, the rock builder and the texture scripts run on the rented box by themselves when started on
the owner's PC, and bring their files back. `STAGE_LOCAL=1` keeps one here, for timings on his card.

Where things stand in the world: `client/src/stage/scene/layout.ts`. Surfaces: `materials.ts` beside it.

## Baseline (step 1)

21 December 2026, production build of `f887cb5`, muted, fresh profile, 100 Mbit/s, headless Chrome 159, 2560 x 1440.

| | Measured | The brief's figure |
|---|---|---|
| Enter ready | 8.2 s after 45 MB | 19 s after 78 MB |
| Whole visit | 243 MB | 167 MB |
| Frames over 50 ms / over 100 ms / worst | 4 / 2 / 128 ms | 78 / 12 / 561 ms |
| Script per frame, median / 95% / worst | 1.3 / 5.2 / 67 ms | |
| JavaScript heap | 81 MB | 740 MB |
| Memory on the graphics card | 4.3 GB | 2.2 GB |

The brief's run was on the live site with a game open. This one was on a quiet card and with no limit on the frame
rate, so it hitched less. Both agree on the cause: the hitches are on the page's thread and in uploads.
Stills and a film are in `client/out/baseline/` (not in git).

## Frames 27 to 217 against the targets

22 December 2026, production build, muted, fresh profile, 100 Mbit/s, headless Chrome 159, 2560 x 1440 on High, the
stretch scrolled down and back. The first column is a quiet RTX 5080 (two runs alike). The second is the same page while
a game held up to 80% of the card (five runs).

| | Quiet | With a game running | Target |
|---|---|---|---|
| Enter ready | 3.5 s | 3.6 to 4.8 s | under 5 s |
| Before Enter | 22.5 MB | 22.5 MB | under 25 MB |
| 95% of frames under | 5.6 ms | 8.1 to 12.1 ms | 9 ms |
| Frames over 50 ms | 0 | 0 to 11 | 0 |
| Worst frame | 33 ms | 37 to 81 ms | |
| Page's thread per frame | 0.7 ms | 1.1 ms | under 4 ms |
| Memory on the graphics card | 1.1 GB | 1.2 GB | under 1.5 GB |

One run took 11.5 s to Enter while other jobs of ours ran on the PC. It did not come back in thirteen more runs. Shaders the
driver had never seen cost about half a second, so they were not the cause.

Not measured: an RTX 4070 laptop, integrated graphics, phones, Safari, Firefox.

What still looks fake, worst first: the terrace cliff between frames 165 and 185 is plain and soft; pines near the camera
are black pads with no light through them; the peaks behind the visitor are bare cones (other stops will stand there); at
some moments the smaller fall at the right breaks into separate puffs; stops 3 to 11 are open cloud with bare rocks.

## Decisions

- Own WebGPU renderer, no three.js (see the decision file).
- The sun moved. It stood beside the camera, where light shafts and bright cloud edges hardly show. It now rises
  front left: just outside the picture at the gate, inside it over the bridge.
- The cloud sea reaches the great stair now (top at 26 m), so the flight really rises out of it. It used to lie 80 m
  below the camera.
- The Cloud Bridge became two slender stone arches that meet on a needle of rock, over a gorge. The camera leaves the
  court beside the bridge at deck height. The turn rate stays at 0.76 degrees a frame, the same as before.
- Cloud pours over a ridge behind the bridge. It shows through the gate's middle bay from the gate stop.
- One day in one flight (the owner's idea, 21 December): the sun rises ahead at the gate, passes high over the middle
  stops and sets behind the visitor, then the moon rises ahead at the summit. It follows the scroll. The sun stays
  under 55 degrees because light from straight above is flat. The keys are `SUN_KEYS` and `MOON_KEYS` in `layout.ts`.
- So the giant moon is not in the dawn picture: a full moon stands opposite the sun and hangs behind the visitor then.
- Each stop's bounced light has to be baked for the hour the visitor sees it in, not for one sun.

## Judged blind

A fresh agent that knows nothing of the project gets a mix of our frames, photographs and stills of big-budget games, and
says what each is and how sure it is. The game stills stay out of the repository.

| Round | Our frames called "3D in a web page" | What gave them away | Done about it |
|---|---|---|---|
| 1 | all, 75 to 94% sure | cloud like cotton wool, cliffs like stacked boxes, trees out of scale, plain bridge | round two: volumetric fall, new bridge line, flagstones, trees to scale, baked light |
| 2 | all, but only 45 to 62% sure; "offline render" came second | blurry cloud, box-like slabs, the wet floor changing from stone to stone, the needle like stacked discs, flat pond | finer cloud, pools that run across stones, round three of the rock |
| 3 | all five, 45 to 66% sure; "offline render" second. Every photograph and game was named right | a hard edge on the falling cloud, leaves in the cloud speckled black, plain slabs on the left cliff, black pine pads, cone-like peaks on the horizon | softer frayed cloud and the speckles, after the judging. The other three are open |

The third judge could see the names of this project's skills, so it was not fully blind.

Round 4, 22 December, the whole flight: thirteen of our frames in two sets, four critics beside them (`out/judge/round4.md`,
not in git). All ours called "3D in a web page", 54 to 94% sure. Both judges say much of that came from what the pictures
show (company names, the same emblem on every frame, the name of their working folder) and that by rendering alone the
gate and the abode could pass for offline renders. What gave the rest away, strongest first: plants like cut-out cards,
the clay-like volcano, soft rock close to the lens, cloud and water with little inner shape, exact copies, things that
do not touch the ground. Done about it: a volcano from an erosion simulation, new cypresses, ivy and far trees, a sharp
texture for near rock, a real bridge between library and steles, a new condor, carved jade on the notice wall.

## Mistakes worth remembering

- The cloud layer remembers earlier frames. Where a needle and a gap take turns in one pixel, half of the cloud seen
  through the gap lay over the needle: whole crowns looked frosted. It forgets now when the ray ends somewhere else.
- The lab's yaw is positive to the left, like the page's framing. For an afternoon everybody judged two stops with the
  wrong sign. The holds are 619:8:2 and 1091:8:-2.5.
- Packs and `scene.json` belong together. With an old index whole mountains vanish: run `build-scene.mjs` at once.

- The list of clusters the depth check puts off held 65,535. The opening needs up to 64,000, and in one picture it ran
  over: two crags were gone for a thirtieth of a second. `lab.mjs --count 27:217:200` prints the counts along a flight,
  and a film shows it as one picture unlike both its neighbours. The list holds 262,144 now.
- Judge moving cloud in a film, never in one still. A trim that cured one still had thinned the fall and left scraps on
  the rock ten seconds later. `lab.mjs --clock 28` shows any later moment.
- Leaves inside the cloud were speckled black: the cloud is traced at a coarser size, and a leaf between the samples
  got none. Such a pixel now also asks the ring of samples around it (0.03 ms).
- A branch before `dpdx` breaks the whole surface shader. Take the derivatives first.
- `next build` with `NEXT_DIST_DIR` writes its own lines into `tsconfig.json`. Put the file back before a commit.
- Chrome on the rented box uses the card only in a window (Xvfb) with `--enable-features=Vulkan --use-angle=vulkan`.
- Model weights cost more than the box: 111 GB at $0.029 each.

## Tried and dropped

- three.js r188's cluster pipelines (see the decision file).
- Rounding away invisible precision before packing: 3% smaller, because the packer hides it from gzip. With our own column
  format 15 to 20%, at the price of a second format and slower unpacking. Not worth it (nearly all bytes are vertices).

## Rented boxes

| Date | Box | For | Cost |
|---|---|---|---|
| 21 to 22 December | RTX 3090, $0.27 an hour | Blender models, light bakes, pictures, films | about $1.05. Closed 02:25 |
| 21 to 22 December | RTX 4090, $0.47 an hour, 1.6 hours | sculpted ornament | about $0.75, plus $3.20 for 111 GB of model downloads at $0.029 a GB. Closed 00:31 |
| 22 December, from 13:40 | RTX 5080, $0.29 an hour, 1 hour | the first part of the xianxia pass. Closed 14:47, before the account would have recharged |
| 22 December 14:52 to 23 December 00:31 | two RTX 5080, $0.29 and $0.40 an hour | the rest of it. The second stood unused for two hours: its address had been copied from an old file. The first garbled data (below) and went back at 21:20 | about $5.75 |
| 22 December 21:20 to 23 December 00:31 | RTX 4090, EPYC with 503 GB, $0.43 an hour | in the place of the first of the two | about $1.40 |
| 22 December | RTX 5090, $0.80 an hour, 7.6 hours | the other nine stops: Blender, light, plants, pictures, films, tests of the real page | about $6.20. Closed 10:27, $8.71 of credit left |

The account recharges itself at $5. On 22 December at 14:50 the owner approved up to $200 of charges for this work; about $7.50 of it
is used. No machine of ours is running.

## 22 December: the owner said yes

He saw frames 27 to 217 at 02:42 and wants the other nine stops in this style. Two remarks, both dealt with:

- **"Little shaking in some places."** Causes: the smoothing over time threw away the past at thin things (branches, rails),
  the old film path has 38 small jolts, the picture's size changed under load, and it ran at 30 pictures a second at rest.
  Now the smoothing believes the past wherever the same thing stood there a frame ago (`passes/temporal.ts`, `known()`),
  follows leaves, cloth and movers, and the path is averaged over its neighbours (`scripts/stage/camera.mjs`). At rest
  0.00% of the picture changes visibly, from 0.64%. `lab.mjs --steady` and `steady.py` measure it.
- **"Missing the small things floating in the air."** Petals, birds, cranes, fireflies, dust, embers and incense are back:
  one table, `src/stage/scene/life.ts`, one pass, 0.07 ms. Never leave them out of a new place.

## The other nine stops

Plan and ownership: `nine-stops-plan.md`. Rock, buildings, effects, surfaces, life and plants were built side by side.
Lessons and decisions:

- Distance is what made the middle of the flight look like a web page. In perfectly clear air a peak a kilometre away is as
  crisp as one at hand. The LOOK table in `day.ts` now has haze for every hour, thick by the cloud, thin above.
- The moon's sky and the sun's sky each need their own colour correction. With a shared one, dusk turned purple.
- A low moon is as orange as a low sun. Eyes see it silver, so moonlight is turned silver (`silver()` in `day.ts`).
- The shade is graded bluer from dusk on (`COOL`), or lantern light makes everything brown.
- The flight now looks down on the formation while it passes over it (`TILT` in `camera.mjs`, only the new path).
- A ray along the brow of the cloud sea can use up its steps. What is left of it is put on the sea beyond
  (`wgsl/air/march.ts`), or rock under the cloud shows as a dark line.
- The list of visible clusters needs 94,000 places at frame 460, where five stops stand in one picture. It has 196,608.
- Every pixel asks every lantern, so only lanterns that can reach the picture are handed over (323 stand in the scene).
- When several people edit the page at once, look at your own work through a copy of the source on the rented machine.

## The finished flight against the targets

22 December 2026, 13:06, the final production build, all eleven stops scrolled down and back. Same setup as the first
table: RTX 5080, 2560 x 1440 on High, muted, fresh profile, 100 Mbit/s, headless Chrome 159. One run.

| | Result | Target |
|---|---|---|
| Enter ready | 3.7 s | under 5 s |
| Before Enter | 23.5 MB needed, 30.4 MB loaded by then | under 25 MB |
| 95% of frames under | 7.4 ms down, 8.5 ms back | 9 ms |
| Frames over 50 ms | 0 of 5,210 | 0 |
| Worst frame | 32 ms | |
| Page's thread per frame | 1.0 ms | under 4 ms |
| Memory on the graphics card, Chrome included | 1.6 GB | under 1.5 GB, missed |

The 6.9 MB between the two sizes is the next rock (`rock-later.spk`), which loads behind the title and holds nothing up.
The card was quiet when the run began, but Blender jobs of another project were back when it ended, so part of the run may
have shared the card. A quiet run that morning, before the last fixes, had 6.0 and 6.6 ms. With four Blenders on the card
throughout, the final build had 21 to 25 ms and 25 frames over 50 ms.

## 22 December, the last checks

Four independent checks of the finished flight, all on the rented machine: a blind judge (our pictures mixed with photographs
and big games), someone who watched the whole flight as a film, a tester at a desktop, a tester for phones, weak levels and
browsers without WebGPU.

- **Blind, fifth round.** Nine of our pictures. "3D in a web page": one (the arena, given away by the English plates). Good
  small game: four. Offline render or film: four. Round four had all of them down as web 3D. None passed as a photograph or a
  big game. What gives us away: plants in equal clumps, falling water, large plain shapes, the snow and lava on the island.
- **An even pace.** On a 360 Hz screen the page drew as often as it could, filled the card, and 50 frames took over 50 ms.
  `createPace()` (`draw-rule.ts`) now draws every second to fourth picture of a fast screen: none over 50 ms.
- **Things fade, nothing pops.** Every thing on the path has a first and a last frame. They used to switch at a blow: a
  mountain's shadow left 12% of the picture in one frame at 440, a bridge stood there from nothing at 292, and between the
  last frame of one make and the first of the next lay a gap of one frame, 82 times. Now each instance carries how much of it
  is there (`FADED` in `geo/layout.ts`, moved on by the first culling pass), and pixels are let through by the same dice for
  the one that comes and the one that goes. 0.9 s, shadows alone 2.6 s. It costs nothing one can measure, because the shader
  that can drop pixels is only used while something may be fading. A pack that arrives late fades in the same way.
- **Dots on the cloud in flight.** The mist is kept in cells 12 pixels wide, each read at a depth of its own by the dice,
  and in motion only half of the past is kept: the dice stood on the cloud as a sieve of dots. Every cell now takes the mean
  of itself and its eight neighbours before the slices are added up (`even()` in `wgsl/air/march.ts`). Gone, for no time one
  can measure, and still pictures are the same. First guess (the new fading) was wrong: switch a suspect off before curing it.
- **Order on a slow line** (`src/stage/scene/order.ts`). At 10 Mbit/s trees stood in the air, because packs of equal need
  came in list order. Now: rock, the thing the stop is there for, other buildings, light, water, plants; and nothing is
  drawn before the rock it stands on. The ink over a jump waits only for what the place cannot do without.
- **What can be clicked.** The builder of the click shapes simplified thin things away to nothing (jade slips, beads). They
  get boxes now, rock stays fine near everything that can be clicked, birds are hit where they fly
  (`src/stage/scene/meta.ts`), and `scripts/stage/click-check.mjs` fires a ray at every hotspot from its stop. After a
  rebuild: `hotspots.mjs`, `collision.mjs`, `click-check.mjs`.
- **Low.** Coarse levels of a floor had lost up to 59% of it while claiming a small error, so paving fell apart into
  shingles. `low-packs.mjs` checks for that. Low's vertex buffer is 129 of the 134 MB every card allows: a larger scene has
  to thin it more, split it, or let passed stops go.
- **Small screens.** Upright tablets lift the picture and put the panel under it, as phones do. A phone on its side gets a
  small panel in the corner and the view turns, so the subject stands beside it (`SHORT_TURN_NEW_DEG`).
- **Tried and dropped:** a wider wet film on the rock beside the abode's fall. It made the whole cliff glow orange.

## 22 December, the xianxia pass

After his first flight the owner asked for the myth back: islands, qi, cloth, one wind, a real night, green mountains, and that
every place answers a touch. What was built and by which rules: [`xianxia-pass.md`](xianxia-pass.md), the forests:
[`green-country.md`](green-country.md), the decisions with his words: [`../decisions/README.md`](../decisions/README.md).
Lessons:

- **The light meter fought the night.** Exposure follows the light, so moonlight came out as a blue evening. In full night the
  moonlit air is held back by hand (`NIGHT` in `day.ts`) and dusk follows a curve fitted to pictures of the open sky
  (`NIGHTFALL`, one factor each for red, green and blue): the meter opens thirtyfold, and the last red of the day outlives its
  blue. To fit it anew: `lab.mjs --at` from high over everything, a fixed look at the open sky hour by hour, and nudge each row
  until the picture's colour is the wanted one.
- **Two faults of a table looked like weather.** The sky jumped from blue to violet at 1476 and swelled twice at dusk. The table
  of light that bounced more than once held numbers too small for a 16-bit float (green and blue rounded to nothing before
  red did), and it was so coarse in the sun's height that between two cells the light was guessed several times too bright. It
  is stored 16384 times over now and is 256 cells wide (`MULTI`). Fit a curve only after the sums under it are right.
- **The sun must be seen.** It had moved from the start, but beside and behind the visitor. Now it crosses the sky ahead of him.
  Turning it cost a new bake of every stop.
- **What hangs far off need not be drawn for every picture.** The heaped clouds on the horizon were walked through for each pixel:
  few steps with dice made a weave, many cost too much, and there was never enough left for a real shape. They stand so far away
  that the flight does not shift them, so now they are drawn into a ring round the horizon, by direction (`wgsl/air/heaps.ts`), a
  64th of it at a time, with as many steps as a clean cloud needs and no dice. The ring holds what the clouds do with light and
  not the light itself, so exposure and colour follow at once; only the shape of their shade comes about a second late, one ring
  passing into the next. All levels look the same and it costs no more than before (0.3 to 0.5 ms with the whole sky at
  2560 x 1440; it was 0.25 to 0.57). A narrow slice costs the card its waiting, not its work: ask for all reads of a step at
  once, and a slice twice as wide is nearly free.
- **What moves by itself on the sky has to say so.** At rest the moon went soft and the stars became dashes, because the smoothing
  over time took the sky for a still thing. `skyBefore()` in `passes/temporal.ts` knows the ways of moon, sun and stars now. The
  stars swing slowly to and fro instead of going round: after ten minutes of reading the Milky Way would have left the summit.
- **A line in the lighting is dear.** Golden specks on night rock (the last red of the west in rough stone) went away with one
  factor there, for 0.1 ms at every place and hour. The same factor on the blurred steps of the sky map costs nothing.
- **The bake's pieces had spiralled down.** It sizes them by the last one's speed; a piece too small only measures its own start,
  so the next got smaller still, down to a fortieth of the speed. There is a floor now (`SLOWEST` in `bake/baker.ts`). Two hours
  went into blaming the new woods first: time the same job on the old scene, alone on the machine, before suspecting the new.
- **Five builders, five git worktrees** (`.claude/worktrees/stage-<name>`), each with its own folder on the rented machine
  (`box.mjs` takes it from the worktree's name) and at most six browsers drawing at once. Movers are known by their number in the
  list: rows appended in two branches clash silently, so packs built in one of them had to be renumbered after joining.
- **A rented machine can garble data.** One read the same file twice with two checksums, now and then: packs that would not unpack,
  a crag missing from a picture without a word. The lab now stops when a file is missing, the page asks for a broken one once more.
  Everything packed there was built again on a sound machine and came out byte for byte the same. Before trusting a new machine: write 1.5 GB,
  read it a dozen times side by side, compare the checksums.
- **A fresh machine has only the light baked on it.** `bake-stop.mjs --final arena` there joined the light of three stops and dropped the
  other eight. It refuses now; send the parts first (`node scripts/stage/box.mjs ls out/bake`), then `--final --join`.
- **Pictures of an old state.** `box.mjs` of before 22 December, 14:00 knows one folder on the machine for all checkouts: drawing an old
  commit with its own copy mixes it with today's scene, without a word. Put today's `box.mjs` into the old checkout first.
- **A first visit costs about a second more.** The graphics driver keeps every shader it has once built, so a second run on the same
  computer flatters. `flight-measure.mjs --cold` changes a digit in each shader and so measures a first visit: on the owner's PC (RTX 5080,
  2560x1440, 100 Mbit) Enter after 5.2 to 5.7 s instead of 4.2, and no frame over 28 ms. The joined flight there: 95 % of the frames
  under 4.7 ms going down, 3.8 going up.
- **Look with strangers' eyes.** Two checkers who had built nothing found what five builders and the lead had not: fog painted on
  night rock, an island that dissolved in clear sky, trees without trunks, land that ended in saw teeth once the view turned.

### The finished pass, measured

On the owner's PC (RTX 5080, 2560x1440, 100 Mbit), whole flights down and up, muted:

| | This pass | Target |
|---|---|---|
| Enter can be pressed | 4.1 to 4.6 s; a first visit 5.0 to 6.0 s (once 12.9, not seen again) | |
| Loaded before Enter | 22.5 MB High, 17.8 MB Low | |
| 95 % of the frames | under 3.0 to 4.2 ms | 9 ms |
| Frames over 50 ms | none of about 38,000 in the last five flights | |
| Card memory | 1.7 GB | |

Checks: 3,723 tests, types, lint; 57 + 49 checks on the real page with every outgoing call blocked; all things to click reachable.

Still weak: the near woods on an upright phone show smooth ground between the trees (690 to 710, 873 to 905); the arches in the summit stair glow
yellow at dusk; the terrace wall (140 to 195) is large and even; no rainbow at the library any more, since the sun stands ahead of the
visitor. Low has 0.3 MB of vertex room left.

## 23 December, after the pull request opened

- The gate's twelve paper lanterns sway (`src/stage/scene/sway.ts`). Phones never moved anything that hangs from a named mesh:
  `low-packs.mjs` had dropped the names. It keeps them now, and five low packs were rebuilt.
- The readers have no box. Ink soaks in from the side, the view turns the landmark clear of it (`src/lib/sect/reading-view.ts`),
  and the scene goes on beside the text. Why: `docs/decisions/README.md`, 2026-12-23.
- A pond does not glow gold when its line in a reader is pointed at. It looked like paint.
- The owner's phone closed the page ("A problem repeatedly occurred"). Low builds its shaders two at a time and trimmed, holds 90 MB
  less, and a flight that was cut off opens as one page next time. The cause is likely, not proven: `phone-memory.md`.
- 24 December, first runs in Safari, on GitHub's virtual Macs: the flight goes to the summit at 634 MB. Pictures do not work on
  those machines, so how it looks in a real Safari is still open. One lost picture no longer ends the flight. `phone-memory.md`.

## Next

Pull requests 14 and 15 are merged and live. Left: the flight on a real iPhone, High in Safari and Firefox (none of them tested
yet). Then perhaps the end of the old scene.

Known and left: the volcano, the great trees and the water still give the scene away to a careful eye; on a 10 Mbit/s line the
mission hall and the steles can arrive a few seconds after the visitor; on a phone held sideways the panel hides four of the
seven job plates; the frame limit of a slow phone is a guess (`quality-levels.md`).

After any change of a pack: `bake-stop.mjs --final <stop>`, `hotspots.mjs`, `collision.mjs`, `build-scene.mjs <dir> --squeeze`,
`low-packs.mjs`, `click-check.mjs`. The sculpted ornaments' sources lie outside the repo, in `G:/PortfolioV5-new-renderer/`.
