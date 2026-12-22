# Still Pond and Cave Abode water

The previous [notch measurements](waterfall-pour.md) still describe the cliff.
This pass changes the flow below the notch, the two pools, their banks and the
event on the Heart-Mirror Terrace. It uses the page's scene, picker and clock.

## What to look for

At frame 217, let the view settle and watch the peach blossom to the right of
the mirror. A gust passes through it and across the water. The largest loose
petal lands near the left side of the reflected bronze ring. Watch the bright
edge of that ring split into small glints and return to a continuous line.
The cycle is 12.8 seconds. Contact is 6.4 seconds into the cycle, with the
location changing slightly each time. A click on open water can add a second
wave using the existing hotspot picker. Contact with the lotus pads or bank
doesn't start the wave. A second tap in the same place within 650 ms opens
the reader. A single click on the bank or a pad still opens it, as do the
keyboard and map controls. Reduced motion freezes the clock before contact
and keeps the original single-click action everywhere on the pond.

At frame 1380, follow the falling strands through the mist to where they hit
the pool. Look for two patches of churn and smaller fragments of foam moving
through quieter, dark water. Earlier in the approach the notch is visible too.

## What changed in the renderer

- The Still Pond's bank uses 64 radii measured around the basin in the GLB.
  New soil spans the old gap of up to about half a metre above the lawn.
  Grouped stones and reeds cross the waterline. Blades are sampled directly
  on the soil triangles. The same bank profile masks the wet strip, waves
  and shallow sand shelf.
- The blossom crown, the falling petal and the reflection share the wind
  clock. The last two also share the exact landing point and contact time.
  Each contact sends a Gaussian wave packet outward at 1.26 metres per
  second. Its radial derivative gives a surface slope, which decays with
  distance and vanishes by 5.5 seconds. Both slopes add before normalization.
  The analytic evaluation keeps the same timing at irregular frame rates
  without a separate simulation pass or render target.
- A single normal drives reflection and Snell refraction. At the shallow edge
  the refracted path displaces the bed sample and sets the amount of light
  absorbed by each channel. Deep water retains the baked return. The planar
  reflection uses 80% of each dimension of the visible rectangle on High
  and 50% on Medium. Low retains the analytic sky and ring approximation.
- At the Cave Abode the three layers spread over 30 metres. Each samples the
  same unequal channels across the lip, perturbed by turbulent streaks.
  Travel time under gravity and drag controls the phase down each layer.
  Darker wet tracks on the cliff stay anchored while water moves over them.
- The exported foot is the middle of a tilted row, about 77 cm above ground.
  Moving the splash to the lowest corner puts it over the measured pool
  level of 249.82 m. The old round mound is lower. Local coordinates along
  and across the flow control the two impact lobes, drifting foam and waves.
  Spray uses 1200, 510 or 160 smaller droplets in one instanced draw.
- Black bands remained in the original Koi Pool texture after fixing the
  splash. The pool material now shades only the horizontal water surface in
  that hotspot. An analytic reflection of the cleft catches the light on
  outward waves. The surrounding fish, rocks and terrain retain their bake.

## Checks and limits

The bank tests cover continuity, triangle indices, the submerged edge,
clearance above the exported rim, click filtering, clock sharing and Koi
Pool material selection. The water, waterfall, pour and reflection suites
cover splash placement, spray and reflection geometry. Matched browser
captures at 217 and 1380 exposed the lawn seam, the moving glints on the
ring, the stripes under the foam and the effect of replacing that surface.

The bed and waterfall reflection are local approximations. They do not trace
arbitrary submerged objects or reflect the entire cliff. Only the latest tap
and the current petal are active. Bank measurements and the Koi Pool level
must be revisited if the corresponding scene meshes are rebaked differently.

## References and assets

[Rehan's Sierra Water](https://patch.gg/rehan/sierra-water) informed the shared
water state. Its project description was accessible. The linked source and
technical notes returned only the page shell during review.
[Evan Wallace's interactive water](https://madebyevan.com/webgl-water/) and
its [height and normal code](https://github.com/evanw/webgl-water/blob/master/water.js)
show how a surface state can drive both optical paths.
[Yüksel, House and Keyser's Wave Particles](https://www.cemyuksel.com/research/waveparticles/)
motivated localized traveling disturbances. The equations and integration here
were written for these two pools.

The waterfall uses the project's existing CC0 assets. They include Martin
Vorel's [Waterfall Texture](https://libreshot.com/waterfall-texture/) for
the strand mask, [ambientCG Foam002](https://ambientcg.com/view?id=Foam002)
for foam and mist flipbooks by Thomas Iché via the
[Brackeys VFX Bundle](https://brackeysgames.itch.io/brackeys-vfx-bundle).
The [asset ledger](../../blender/xianxia-sect/assets/CREDITS.md) records the
conversions. This pass adds no third-party files or runtime dependencies.
