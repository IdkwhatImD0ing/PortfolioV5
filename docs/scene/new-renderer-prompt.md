# Prompt: rebuild the sect from the renderer up

Written 2026-12-21 for Claude Opus 5.6. Paste everything below the line into a new Claude Code session
in this repo.

---

Rebuild the 3D flight on my home page so the first reaction is "holy shit, this is running in a
browser?" The place is 日月神教, the Sun Moon Divine Sect. It should look like a real mountain
monastery shot by a film crew in the world of Black Myth: Wukong, and it should never stutter.

This is a rebuild. If someone needs a before/after slider to see the difference, it failed.

## Why the earlier rounds fell short

More than 60 rounds polished textures, cracks, leaves and baked light inside the same renderer. I
looked at the result and saw no difference. The last two briefs (`docs/scene/aaa-fidelity-prompt.md`
and `overnight-photorealism.md`) asked for AAA quality, banned an engine rewrite and listed small
fixes. Read them only to see what not to repeat.

Measured on 2026-12-21, live site, Auto quality, 1600 x 900, RTX 5080. A game was running on the same
GPU, so treat the times as rough and measure again yourself.

| What | Today |
|---|---|
| Wait before Enter works | 19 s, after 78 MB |
| One scroll to the end | 167 MB in total, 78 frames over 50 ms, 12 over 100 ms, worst 561 ms |
| Main thread during the scroll | idle 6% of the time |
| Shader programs after one scroll | 255 (94 in mid November) |
| JavaScript heap | 740 MB |
| Draw calls and triangles per view | up to 666 and 10 million |
| GPU time per frame, from the November docs | about 2 to 3.5 ms |

My reading, which you should check first: the graphics card is mostly waiting. The time goes to one
JavaScript thread that walks the scene, updates matrices, uploads textures and issues draws. So there
is a lot of unused GPU power to spend on realism once that thread is out of the way.

How it is built now:

- three.js 0.186 `WebGLRenderer`, about 110,000 lines of scene code, and 65 files that change
  three's shaders by string replacement. Views already use 15 or 16 of the 16 texture slots.
- Nearly every surface is an unlit `MeshBasicMaterial` showing baked light. Only the stop you are at
  gets live light, and that light is patched in.
- Textures are WebP, so they sit uncompressed on the GPU: about 2.2 GB with every stop loaded.

What gives the picture away at normal size:

- Light is even and hazy everywhere. Few deep shadows, few bright highlights, no clear hero light.
- Trees and bushes are clumps of paper cutouts. Lawns are flat green carpets.
- Rock looks painted. Far mountains are flat blue shapes. Clouds are a smeared picture on a dome.
- Scale reads as a tabletop model: clean, evenly spaced props on trimmed platforms.
- Forge artifacts look like plastic stickers floating in front of the scene.
- The summit, which should be the finale, is mostly empty dark sky.

## What stays

- The eleven stops, their order, names, landmarks and Jin Yong references, and the day running from
  sunrise at the gate to moonlight at the summit.
- All portfolio content, hotspots, readers, the map and its ink travel, deep links, free look, scroll
  snap, keyboard and touch, music and lyrics, reduced motion, `/?view=page`, the no-JS text and
  `/music`.
- The voice agent and its navigation contract (`client/CLAUDE.md`).
- A gentle camera. Fast turns and roll make me motion sick. No people in the shot.
- Text on objects must be readable from its stop. Only things that are clearly magic may float.

## What you may throw away

Everything that draws the scene: renderer, materials, shaders, post effects, streaming, models,
textures, bakes, file formats. You may also reframe a stop or reshape the path between stops, as long
as the content above still works. Do not port the old scene code file by file. Write down the small
interface the UI needs from a scene (where the camera is, where hotspots are, go to a stop, ready,
quality), then build a new scene behind it.

Keep the current flight working behind a switch until the new one replaces it. It can also serve
browsers without WebGPU until the new one covers them. Never load both.

## Where I would bet

You choose the architecture. Test these early and drop any that lose:

1. **WebGPU with GPU-driven drawing.** three.js r188 has `WebGPURenderer`, shaders in TSL, and
   experimental `MeshletDrawingPipeline` and `VisibilityBufferDrawingPipeline`, which cull and pick
   detail on the GPU. Neither `onBeforeCompile` nor the current `postprocessing` library works there,
   which is one more reason to start clean. Read the current docs, since these APIs are new. If the
   experimental parts are not solid, write your own culling.
2. **Use the rail.** The camera's position is always on one known path, and the time of day depends
   only on where it is. Visitors can only turn. So visibility, detail, texture sharpness, loading
   order and bounced light can all be worked out offline for each stretch of the path. An open-world
   game cannot do that. Spend the savings on what is close to the lens.
3. **Real materials under one light model.** Physically based surfaces everywhere, a live sun or moon
   with sharp-to-soft shadows, path-traced bounce light in lightmaps and probes, local reflections,
   and stable temporal anti-aliasing.
4. **GPU-compressed textures** and geometry that go straight to the graphics card. Watch download
   size too, because these files can be bigger than WebP.
5. **Better source assets.** Scanned rock, bark, ground and plants (CC0 or CC-BY, credited) instead of
   procedural lookalikes. Real tree structure with leaves that let light through. Test other methods
   for hard things, such as Gaussian splats for far forest and cliffs.
6. **Real sky and air.** Volumetric clouds and mist you fly through, lit by the same sun and casting
   shadows on the mountains.
7. **The best picture decides where each thing is made.** Blender, a scan or browser code are all
   fine, as long as the targets below still hold. Being easier to build is not a reason. My starting
   guess: solid things seen up close (buildings, stairs, rock, carving) come from Blender or scans
   with their bounce light baked, and things that move or repeat (grass, water, mist, fire, sky, tree
   placement) are made in the browser. When it is unclear, make one piece both ways, compare full
   frames from its stop, and keep the better one.

[Afterlight](https://developers.openai.com/blog/building-afterlight-with-astra) is worth reading. It
is one small building with a fixed sun, and it runs on plain WebGL. Its realism comes from correct
light and wear, so do not expect a new API alone to do the job.

## The picture I want

Give every stop one hero light, one focal point and one thing that moves in a way people remember.
Be brave with contrast. Some ideas, to beat or replace:

- **Opening.** We rise through the cloud sea in near darkness, break the surface, and the first sun
  hits the gate. Shadows of the pillars sweep across wet stone.
- **Cloud Bridge.** The drop is terrifying. Clouds pour over a ridge like a slow waterfall.
- **Forge.** The cauldron really lights the hall, the smoke and every passing artifact.
- **Cave Abode.** You feel the weight of the waterfall. Mist drifts across the lanterns, rock is wet.
- **Summit.** The whole sect lies below in moonlight, lanterns lit all the way back to the gate.

## Order of work

1. **Measure** the current site on a production build, and save stills and a scroll video.
2. **Spike.** Put real gate geometry in the new renderer. Prove the frame time, load time and light
   before building more. Write the choice and the losing options in `docs/decisions/`.
3. **One finished stretch:** frames 27 to 217 (gate, Cloud Bridge, Heart-Mirror Terrace), at final
   quality, with the real UI, sound off, both directions, free look included.
4. **Stop and show me.** Give me a local link, a video, and full-frame stills beside today's. This is
   the only checkpoint. Do not start the other stops until I say yes.
5. **Roll out** to all eleven stops and the spaces between, then Medium, Low and phones, then delete
   the old scene code once nothing uses it.

If the stretch is only "better", change the approach before showing me. Do not tune it.

## Targets

On a production build, through the real loading screen, with a fresh browser profile:

| | Target |
|---|---|
| Enter ready on a 100 Mbit/s line | under 5 s, under 25 MB |
| Frames over 50 ms after Enter, full scroll and back | 0 |
| 95th percentile frame, High, my PC at its real screen size | under 9 ms |
| Same, RTX 4070 laptop class | under 16.7 ms |
| Main thread work per frame | under 4 ms |
| GPU memory, High | under 1.5 GB |
| Phones and integrated graphics | steady 30 fps and still beautiful |

Smoothness is part of realism. Reach these with smarter drawing, never by taking things out of the
picture. If a target turns out to be wrong, show me the measurement and propose another. If you
cannot test a device, say so and do not guess its numbers.

## How to judge it

- Look at full frames at normal size first, in motion second, close up last.
- Every few passes, mix your frame with photographs of Huangshan, Zhangjiajie and Wudang and stills
  from current AAA games. Ask a fresh agent, with no history, which one is the browser and what gave
  it away. Fix the first thing it names. Keep game stills out of the repo.
- Turn off bloom, fog, grain and vignette and look again. They may not hide weak work.
- Check turned views, fast reversal, map jumps and the return flight for popping, shimmer and light
  leaks.
- `client/scripts/render-probe.mjs` and `docs/sect/smooth-flight.md` show how the old site was
  captured and timed. Build the same for the new scene early.

## Rules

- Mute the site before any browser test and keep it muted (`client/CLAUDE.md` says how). Put this in
  every subagent's brief.
- I am often gaming on this PC. Run heavy jobs at below-normal priority and leave a core free.
- Never run Blender on this PC, and never use the plain `blender` MCP server. Blender runs on a rented
  Vast box. Look around and try changes there through the `blender-cloud` MCP server, then write what
  works into scripts and run those and the bakes through `blender/xianxia-sect/tools/rblender.py`.
  `docs/scene/cloud-blender.md` has the setup and the limits.
- Run `git lfs pull` first, or the newest scene files are only placeholders. The current scene for
  Blender is `out/current/sect_current.blend` (all eleven stops, captured from the live site on
  21 December). Use it for layout, sizes and the camera. Its colours are baked and it has no grass,
  mist or night. `sect_chase.r56.blend` is from November and looks nothing like the site now.
- You may rent without asking, using only credit already in the account. Check the credit first,
  confirm the GPU is in use, and destroy the box after.
- No other paid services or live API calls without asking me. Mock voice and backend calls in tests.
- Work on a new branch. Put new assets in a new folder and leave the shipped ones alone. Large files
  stay in Git LFS for good, so commit only final bakes. No push, pull request, merge or deploy until
  I say so. The repo is public, so check for secrets.
- Keep lint, typecheck, tests and build passing. Keep tests for the parts that stay.
- Keep a short log in `docs/scene/new-renderer-log.md` with decisions, failed ideas, numbers and the
  next step, so you can pick up after a context reset.

Report to me in plain words: what I will see, the numbers against the targets, and what still looks
fake. Start with step 1.
