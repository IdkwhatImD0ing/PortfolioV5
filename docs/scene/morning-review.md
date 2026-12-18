# Sun Moon Divine Sect · Morning review

The latest interactive homepage is in the local client working tree. The production preview runs on [port 3251](http://127.0.0.1:3251/). [Open the comparisons on port 3252](http://127.0.0.1:3252/) and drag the divider, or use the square bracket keys to step between cameras.

## What to look for

- **Under the gate, frames 93–132.** Look through the pierced wings, then turn back at frame 141. The reverse has a relief landscape, a pair of carved dragons, pierced lotus screens and joints at the ends of the beams. The moving reflection in the lacquer comes from a bank of local views of the courtyard. The gate also has a new fitted Cycles bake, gilded edges, wood joints and areas of damp paving.
- **Across the valley.** The spires have split faces and planted shoulders. The arena cloth moves from its fittings. Beside the library, watch the water leaving the ice shelf and the cooling edges of the lava. The stele entrance has carved cranes against the front panel and swallows on the reverse.
- **Formation, frames 1181–1255.** A pine grows out of the new stair abutment. Visibility records for 303,207 vertices and 64 separate face charts give the bronze armillary and stone columns their own light. The inscription, trigrams and two brazier assemblies now arrive with the terrace. These are the original exported shapes. The renderer reserves the corresponding 60,202 triangles in Abode and restores them when Formation leaves. The tests cover both quality packs and the gate cuts that share the same index buffers.
- **Cave Abode and the summit.** Compare the beds beside the path and the shape of the bright streams as they break on the cliff. Above the mist, look for the moonlit rock behind the warmer lamps.

## Evidence and scope

The gallery’s Flight section compares the earlier overnight production snapshot (`summit`) with the final local production build (`daybreak`). All 19 comparisons match camera, 1600 × 900 dimensions, High tier, frozen time, surface and frame grades, and 2.297397× live exposure. Differences in streaming state can still matter. The Details section includes controlled studies and a cold versus resident comparison. Motion contains three silent fixed-clock browser crops at 30 frames per second. Archive preserves the earlier free-flight, water and approach footage.

The last High pass covered all 11 stops in 28 views, including a return across the waterfall and the Formation. All had zero WebGL errors and no failed stream entries. Windows Chrome exposed a shader that needed 17 fragment samplers with the full live lights attached. The underlying Abode cliff now shares the wet-noise texture for lichen, retains the fracture scan and links at 16 of 16. The foreground waterfall rock keeps both scans. The production build, TypeScript, project lint and all 227 test files passed. There were 3,385 passing tests and five skips.

A 390 × 844 emulated touch viewport also reached Formation, the waterfall and the return on Low with zero GL errors. The gallery check opened 26 pairs and eight videos, moved the comparison slider and checked the phone layout. Five of the films are from the earlier build.

At frame 1218 with pitch −10°, the cold and resident views previously differed by 6.81 RGB levels on average across the instrument. With the ownership change this fell to 0.24 levels. Both pairs use the same 683 × 286 crop at (453,379) and a frozen clock. See `v-gold-b96` images 02 and 07 and `v-ink-final` images 02 and 12. This measures a streaming transition, not FPS.

### Production flight

One fresh Chrome Auto session per build, 1600 × 900, local RTX 4070 Laptop through ANGLE D3D11. Times include the actual first entry and a wheel flight to the end and back. MB are decimal.

| Metric | Earlier overnight build | Morning |
| --- | ---: | ---: |
| Enter enabled | 13.32 s | 17.53 s |
| Bytes by Enter | 76.43 MB | 79.77 MB |
| Total transfer | 293.04 MB | 239.00 MB |
| Moving p95 towards summit | 27.8 ms | 27.8 ms |
| Moving p95 on return | 21.1 ms | 20.9 ms |
| Frames longer than 50 ms | 14 | 11 |
| Worst interval | 118 ms | 528 ms |

The reduced transfer did not translate to a faster start. Startup and the isolated 528 ms hitch early in the climb remain unresolved. Logs are `aaa-prior-auto-cold.json` and `aaa-daybreak-auto-cold.json` in the local review directory. The earlier Auto and High cold and warm runs under `lantern-both` preceded the Windows shader fix and overlapped other checks. Only the cold Auto performance run was repeated after the correction. The final High route check is a set of stabilized views.

## Limits and reproduction

The latest screen and reverse relief use lower-sample lighting for their 36,070 added records over the verified gate bake. The complete revised geometry was extracted locally as `gate-r3` but did not get another full cloud bake before wrap-up. The intermediate canopy remains coarser than the resident crowns. Some rock edges are angular close up and the distant volcanic rim is still flat. Fast jumps may show simplified scenery before a chunk arrives.

The matched renders and logs are local and ignored. From the checkout, the production captures are in `.playwright-mcp/lumen/morning/daybreak/`, the working log is in `.playwright-mcp/aurora/progress.md`, and the gallery is `.playwright-mcp/lumen/morning.html`. The site and gallery processes listen only on the loopback interface. The gallery can be restarted with `node .playwright-mcp/lumen/morning-server.mjs`. Browser checks blocked external services and muted music before the page scripts ran.

The new Formation files are generated from the packed scene with `client/scripts/dial-light.mjs` and `client/scripts/dial-inlays.mjs`. The file digests and the placement tests must match the resulting assets. The original GLBs were left intact. The render worker received only the selected scene assets, isolated graphics code and test harness. The gate worker received its separate numeric scene, reflectance maps and bake script. No repository history, app secrets, backend or deployment were included. All six rented workers were released and no pending rentals remained. The final billing check showed about $1.41 including late usage records.
