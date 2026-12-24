# Plan for the other nine stops

What each stop is, what lights it, what moves, and who builds which part. The owner said yes to the first stretch
(frames 27 to 217) on 22 December 2026, so its look is the measure for everything here: open
`client/out/show/sheet.jpg` and its pictures first.

Numbers of today's stops (hotspots, lettering, sizes, camera): `client/out/groundwork/nine-stops-facts.md`.
Places in the new world: `client/src/stage/scene/layout.ts` (`STOPS`, `stopPoint()`, `SUN_KEYS`).

## What holds everywhere

- **The first look decides.** The owner judges full frames at normal size, and wants "holy shit, this is running in a
  browser". Each stop has one hero light, one focal point and one thing that moves in a way people remember. Everything
  else is there to serve those three. Be brave with contrast.
- **A real place, filmed.** The world of Black Myth: Wukong: old, monumental, heavy, weathered, lived in, with the
  mountain taking it back. No clean platforms, no evenly spaced props, no toys. Uneven settling, repairs, wear where
  hands and feet go, soot over flames, moss in the wet, offerings, tools left lying. Nothing symmetrical down to the
  last detail.
- **Scale.** Doors are 2.4 m, steps 15 to 17 cm, rails 1 m. Those tell the eye how huge the rest is.
- **Only clearly magic things float.** Everything else stands on something you can see.
- **No people.** No modern things. Never the word "cult". The place is 日月神教.
- **Readable.** Lettering on objects reads from its stop's hold frame, with the exact characters of the facts file.
- **Every way connects at both ends** (stairs, bridges, paths), wide enough to walk, with a rail where one would fall.
- **The interface stays.** Hotspot ids and what they open never change. A hotspot's box in
  `client/public/sect/stage/meta.json` should still fit its object to about a metre. Where yours sits elsewhere, write
  the new boxes to `client/out/stops/<stop>/meta-patch.json` (`{ "hotspots": { "<id>": { "center": [..], "size": [..] } } }`);
  the lead merges it. Keep the side of the picture where the panel opens (facts, part 7) calm.
- **The camera path stays.** Nothing solid comes nearer to it than 6 m, and nothing at all crosses it. Look at your stop
  from every tenth frame of its approach and departure, and with the view turned by 60 degrees each way.
- **One day in one flight.** The sun is where `SUN_KEYS` puts it. Build for that hour's light.

## The nine stops

### Forge, 炼器峰 (hold 352, morning, sun low on the left)

The forge lies in the shadow of a mountain. Only the ridge of the hall and the rising smoke reach the sun. Down in the
blue shade, the light is fire.

- Focal point: the bronze ding, 8 m, dark and scarred, full of molten metal, on its octagonal dais. It lights the court,
  the hall's front and the smoke from below.
- The hall (double eave, 5 x 3 bays) is built half into the rock. Soot has blackened its beams. The two chimney towers
  月 and 日 stand behind it. Furnaces glow between the columns.
- Molten metal runs from the ding in narrow stone channels through the paving to a ring of radius 13.
- Over that ring hover the eleven relics (projects), 4 m things with weight: cast bronze, worn wood, jade, iron. Lit
  from below by the ring, rimmed by the cold sky. They hang still in place and only breathe (rise and sink 0.15 m, turn a
  few degrees). Under each, its own small stone stand with a chain that trails up to it.
- What people remember: sparks and smoke rise from the ding out of the shade into the sunbeams.
- Five wheels on their stand, anvils, racks, ore, bellows, half-made blades.
- Ways: in from the terrace as a plank road on beams let into the cliff (栈道), then stairs; the chain bridge out belongs
  to the arena.

### Arena, 论剑台 (hold 516, late morning, sun behind and to the left)

A pillar of granite with its head cut flat, like the peaks of Mount Hua. An 80 m iron sword has been driven through its
rim, and the rock cracked where it went in.

- Focal point: the Heavy Iron Sword 玄铁重剑 against bright cloud, black, with a rim of light. Its shadow lies across
  the whole platform.
- The platform (radius 30) is the living rock itself, levelled, with a yin and yang in dark and light stone, worn by
  feet and scored by blades.
- 36 war banners (hackathons) and 4 more stand round the rim on iron poles: long, torn, faded to different colours, all
  streaming in one wind with the sun shining through them. That is what people remember.
- Heavy chains tie the sword to the rock. The judges' tier with its three pavilions on the right.
- Ways: in over a long sagging plank bridge on chains from the forge. Out along a knife ridge with cut steps and chain
  rails, like the Blue Dragon Ridge 苍龙岭 on Mount Hua, up to the Mission Hall. It replaces the floating stones.

### Mission Hall, 任务殿 (hold 619, near noon, high sun from the left)

The busiest place in the sect. A wall of orders, a great hall, bell and drum.

- Focal point: the notice wall 任务榜, 26 m wide, dark timber under its own roof. Seven jade tablets (roles) set in it,
  their letters lit from within, in the shade of the roof.
- Hundreds of paper and bamboo slips are pinned all over the timber around them and flutter in the wind. That is what
  people remember.
- The hall (7 x 4 bays, double eave) on its 3 m terrace behind, huge and calm, with deep black shade under the eaves and
  incense haze in the sun. Bell tower 钟楼 on the right with a bronze bell that swings slowly, drum tower on the left.
- The seven star drums of the Big Dipper in the paving, in front.
- Ways: out by the side gate and a marble stair to the library.

### Library, 藏经阁 (hold 772, afternoon, sun behind us)

An old wooden pagoda, eight-sided, seven tiers, 46 m, like the one at Yingxian: dark, broad, full of brackets.

- Focal point: the pagoda, warm in full sun against a dark, steaming sky. Floors 1, 3 and 5 (schools) glow from inside.
- Behind it the Ice-Fire Island 冰火島 rises out of the cloud sea: black volcano with threads of lava on one half,
  blue glacier on the other, a column of steam where they meet, falls that never reach the bottom.
- In that spray stands a real rainbow, right behind the pagoda. That is what people remember.
- Bamboo books and scrolls circle the pagoda in a slow spiral (magic).
- The lotus pool on the left mirrors the tower. Two study pavilions, bamboo, old cherries.

### Stele Forest, 碑林 (hold 974, late afternoon, sun flat from the left)

Twenty tall steles on stone turtles in two groves of ancient cypress. Long shadows across the pale aisle.

- Focal point: the master stele 獨孤九劍 in its open pavilion at the end of the aisle, gold letters, under a thousand
  year old ginkgo, all gold.
- Its leaves fall through the light, all the way down the aisle, and lie in drifts against the turtles. That is what
  people remember.
- Each row's letters glow faintly in its own colour, deep in the cut: cyan, blue, violet, crimson, amber. The stone is
  black and wet at the foot, with moss and rubbings' ink.
- The camera passes at 4.4 m from a stele here: that one is seen at arm's length.

### Jade Slip Pavilion, 玉简阁 (hold 1103, golden hour, sun from the left)

A scroll of jade slips, 22 m wide and 9 m high, hangs between two vermilion posts.

- Focal point: the scroll with the sun shining through it. Every slip a little different, veined, chipped, with its
  verse cut in and gilded. It throws green light on the wet paving.
- The slips sway and touch in the wind, one after another, like a wave going through them. That is what people remember.
- Six-sided pavilion of two storeys to the right, a stone desk with brush and ink, the Sword Tomb 劍塚 with rusted
  swords in the boulder, a leaning pine.

### Formation, 护宗大阵 (hold 1208, last sun from behind; then the flight looks straight down on it)

A plaza 100 m across that is a machine. It is seen from the side, and then from 150 m above.

- Focal point: the armillary sphere, 13 m, bronze rings turning inside each other round a small sun.
- Eight dragon columns with jade eyes (the steps of how the site works) round it. Channels of light run from one to the
  next and into the middle, in that order, again and again.
- A dome of force over the whole plaza, almost invisible, that ripples like water when the light arrives. That is what
  people remember.
- The floor must carry the view from above: rings of trigrams, the chant of the holy fire in gold, bronze set in
  granite, all worn. Holy-fire altars, braziers, the five element banners.

### Cave Abode, 洞府 (hold 1380, dusk: the last red light on the cliff's head)

A round moon gate in a dark wet cliff beside a roaring waterfall.

- Focal point: the lantern light in the moon gate and on the balcony. Everything around it is blue.
- The waterfall, 46 m, has weight: thick ropes of water, a white blast at the foot, spray that drifts across the
  lanterns, wet rock that shines. That is what people remember.
- 洞天福地 cut in red into the cliff. The instruments of the 笑傲江湖 duet left lying, tea still warm, a cherry, koi in
  the pool under the fall, a crane.
- Ways: a stair with lanterns climbs out of the picture on the left, to the summit.

### Moon-Gazing Terrace, 望月台 (hold 1647, night)

The end of the flight, and its quietest and widest place.

- Focal point: the full moon, huge, just above the sea of cloud, with the round pavilion dark against it and the
  crescent arch.
- The cloud sea below in moonlight, peaks standing in it like islands.
- Sky lanterns 孔明灯 rise by the hundred out of the cloud from all the stops below, slowly, near ones as big as a
  barrel, far ones like stars. That is what people remember. Two cranes cross the moon.
- Whoever turns round sees the whole sect below, every lantern lit, back to the gate.

## Who builds what

| Who | Owns these files |
|---|---|
| Rock and cloud | `client/scripts/stage/rock*`, `height.bin`, `roots.json`, packs `rock-*`, the cloud's height in `wgsl/air/clouds.ts` and `bake/light.ts`, `PEAKS` in `layout.ts` |
| Effects | `client/src/stage/passes/fx*`, `wgsl/fx*`, `scene/fx.ts`, `scripts/stage/water.mjs`, pack `water`, the water branch and `runs` materials in `wgsl/surface.ts` |
| Surfaces | `client/scripts/stage/textures.py` (new layers), `tex/`, `textures.json`, the entries after `cliff_far` in `materials.ts` |
| Small life | `client/src/stage/passes/life*`, `wgsl/life.ts`, `scene/life.ts` |
| One builder per stop | `blender/xianxia-sect/stage/<stop>/`, packs `<stop>-*`, `lamps-<stop>.json`, its own movers in `movers.ts` |
| Plants (later, when rock and floors stand) | `client/scripts/stage/plants/`, packs `plants-*` |
| Lead | everything else, `scene.json`, `volume.bin`, `meta.json`, `day.ts`, commits, the light bake |

Two people may need one file (`movers.ts`, `scene/life.ts`, `scene/fx.ts`): add your own lines at the end, re-read the file
right before the edit, and replace exact text.

## How a stop is built

1. Look at the first stretch's scripts: `blender/xianxia-sect/stage/gate/` (timber, brackets, roofs with tiles, carving,
   plaques, lanterns, wear: `kit.py`, `timber.py`, `carving.py`, `props.py`) and `terrace/` (stone, rails, pavilion,
   ropes, chains, lettering: `kit.py`, `parts.py`, `pavilion.py`). **Use them.** The same hands built the whole sect.
   When you improve or add a piece others can use, put it in `blender/xianxia-sect/stage/shelf/<name>.py` with a line in
   `shelf/README.md`, and look there before you make something yourself.
2. Sculpture (dragons, lions, chiwen, turtles) comes from `blender/xianxia-sect/stage/sculpt/` (`pieces.json` lists what
   exists; finished pieces are in `stage/out/sculpt`, sources in `client/out/assets/sculpt/`).
3. Write scripts, run them with `bash ../blender/xianxia-sect/stage/box.sh run <stop>/<script>.py` (Blender on the rented
   machine), export with `export_raw.py`, pack with `raw.mjs` / `pack-lib.mjs` as `terrace/pack.mjs` does, and run
   `node scripts/stage/build-scene.mjs public/sect/stage`.
4. Look with `scripts/stage/lab.mjs`: full frames at the hold first, then the approach, then turned views, then close.
   Compare with real photographs. Fix the worst thing, again and again.
5. Light of your own bake: `node scripts/stage/bake-stop.mjs <stop>` makes `out/stops/<stop>/scene`, a copy with your
   stop's light in it; look at that with `--scene out/stops/<stop>/scene`. Never bake `public/sect/stage` itself.

Conventions:

- Solid things that move: `obj["mover"] = "<name>"` in Blender and an entry in `client/src/stage/scene/movers.ts`
  (spin, swing, drift). Cloth, ropes and paper sway by the wind mask, as the gate's banners do.
- Light that comes from a thing: a lamp in `public/sect/stage/lamps-<stop>.json` (see `lamps-gate.json`) and a glowing
  material. Lamps cast no shadows, so keep their reach honest. A big fire may reach 45 m.
- One-of-a-kind things get `obj["lit"] = True`; repeated things do not.
- Budget for a stop, all its packs together, squeezed: 3 MB to download, 250,000 triangles at full detail before
  repetition, 9,000 placed parts. Leave out what no frame of the flight can see.
- Card time at 2560 x 1440 on the rented RTX 5090 (`--passes`): under 3.2 ms for the whole frame at every hold.

## Order

Rock and floors, buildings, effects, surfaces and life run side by side. Then plants. Then the light bake, blind
judging, and the worst things fixed first.
