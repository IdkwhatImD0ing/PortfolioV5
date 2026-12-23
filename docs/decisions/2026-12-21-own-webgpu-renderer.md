# The new flight is drawn by our own small WebGPU renderer

21 December 2026. Status: chosen after the spike, first stretch in progress.

## What was decided

The new flight does not use three.js. It is drawn by a renderer written for this one scene, in `client/src/stage/`.
It talks to the graphics card through WebGPU, the browser's newer way to use it.

Four ideas carry it:

1. **The graphics card decides what to draw.** Every model is cut into clusters of up to 96 triangles, offline.
   Each frame a few small programs on the card pick the level of detail, throw away what is hidden, facing away or
   too small to see, and write the list of triangles that are left. The page issues two draw calls per view,
   however much there is to see.
2. **One surface program for everything solid, one for everything with leaves.** Stone, wood, bronze and roof tiles
   are rows in a table, not separate programs. A new stop adds rows and files. So every program can be built behind
   the loading screen, and none is left to build during the flight.
3. **Light is computed, not painted.** One sun with real shadows, a physical sky, and bounced light that was traced
   beforehand and stored next to the models.
4. **Slow work stays off the page's thread.** Files are downloaded and unpacked in workers and handed to the card in
   small steps. Pictures travel as AVIF and are compressed for the card on the card itself.

## The numbers behind it

Measured on 21 December, RTX 5080, Chrome 159, no frame limit. Other jobs were using the card, so read the
graphics times as upper limits.

| | Today's flight | Spike: today's gate, terrace and backdrop in the new renderer |
|---|---|---|
| Drawn size | 2560 x 1440 | 2560 x 1440 |
| Page thread per frame, median / 95% / worst | 1.3 / 5.2 / 67 ms | 0.2 / 0.3 / 0.6 ms |
| Graphics card per frame, median / 95% | not measured today | 3.7 / 6.3 ms, with four live shadow maps |
| Time to load that geometry from disk | | 0.24 s for 61 MB, after 0.48 s to start up |
| Programs after a full visit | 255 (the owner's count) | 21 or so, all built before the first frame |

In plain words: the page's own thread does almost nothing now, and that thread was where today's flight hitched.

## What lost, and why

**three.js r188 with its new `MeshletDrawingPipeline`.** The closest rival, tried the day it came out. It is fast:
2,000 rocks of 100,000 triangles, with sun shadows and anti-aliasing, took 1.3 ms on the card and 0.6 ms on the page
thread. It lost on four points:
- Its shadow and effect programs are not covered by its own "compile ahead" call. The first frames stalled for 50 to
  400 ms, and a change of drawing size for 78 to 183 ms. Our target is no frame over 50 ms.
- Prebuilt geometry can only be handed over through a private field, and each vertex takes 80 bytes. Ours takes 24.
- The code is 331 KB compressed. Ours is a small fraction of that.
- It is marked experimental, and a material it does not support drops to the slow path without a word.

**`VisibilityBufferDrawingPipeline`.** Slower here, and it fell apart with many different materials: 13 ms on the card
and 7.5 s of program building with 20 models and 20 materials.

**Keeping `WebGLRenderer`.** It cannot let the card choose what to draw, which is the whole point.

**Ready-made skies.** `@takram/three-atmosphere` crashes on r188. `@takram/three-clouds` is WebGL only. Neither can
pour cloud over a ridge.

## What it costs us

- We own the code. There is no community fix to wait for when a driver misbehaves.
- Browsers without WebGPU keep the old flight until the new one covers them or the owner decides otherwise.
- three.js helpers do not apply. What we need, we write.

## Still open

Phones and weak laptop graphics are not measured yet. The renderer has settings for them, and nothing here proves
they are enough.
