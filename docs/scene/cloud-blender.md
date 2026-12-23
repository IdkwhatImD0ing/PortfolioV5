# Editing the scene in a Blender on a rented box

How does Claude work in a live Blender without running one on this PC? The Blender MCP (the tool server Claude
uses to control Blender) talks to a Blender on a rented Vast.ai box through an SSH tunnel. Set up and tested on
2026-12-21.

## Which tool for what

| Job | Tool |
| --- | --- |
| Look around the scene, try a change, render a quick look | The `blender-cloud` MCP server |
| Bakes, long renders, anything that must be repeatable | `blender/xianxia-sect/tools/rblender.py` |

A change made over the MCP lives only in the Blender on the box. When it is right, write it into the scene's
Python under `blender/xianxia-sect/sect/` (or a patch script) and run that with `rblender.py`. The box is
destroyed at the end, so anything not copied back is gone.

## Start

From `blender/xianxia-sect`, in Git Bash:

1. Check the credit with `bash tools/vast_credit.sh`. Spend only what is there.
2. Rent with `python tools/box/vast_rent.py <offer id> <label> 40`. It needs `VAST_API_KEY` in the environment.
   A 24 GB card is enough. A fast CPU matters more, because loading the scene is CPU work.
3. Run this in the background. Its last step is the tunnel, so it keeps running:
   `bash tools/box/mcp_up.sh <host> <port> <scene .blend>`. Read "Which scene is current" below before picking one.
4. When it prints `MCP_READY`, run `tools/box/mcp_smoke.py` with the MCP's own Python (the command is at the top
   of the file). It says which machine answered.

If the tunnel drops, Blender keeps running on the box. Run `bash tools/box/mcp_up.sh --tunnel <host> <port>`.

The Claude side is a user-level MCP server called `blender-cloud`. A session that was already open when it was
added may need a restart to see its tools. To add it on another machine, use the same `blender-mcp` program with
these settings:

| Variable | Value | Why |
| --- | --- | --- |
| `BLENDER_MCP_HOST` | `127.0.0.1` | The PC's end of the tunnel |
| `BLENDER_MCP_PORT` | `9877` | The PC's own Blender uses 9876 |
| `BLENDER_PATH` | a path that does not exist | Blocks the six `*_for_cli` tools, which would start a Blender on this PC |

## Working in it

- A call that takes over 5 minutes fails on Claude's side, though Blender carries on. The limit is fixed in the
  MCP server.
- The first render of the current scene took 18 s and the next, after an edit, 14 s. `render.use_persistent_data`
  is already on in the file.
- Each stop is a collection with the stop's name. `shared` holds the railings and small parts between stops, and
  `backdrop` the far cliffs and forests. Set `hide_render` on a collection to leave it out.
- Meshes are often shared: the ten roof dragons are ten objects on one mesh. Check the mesh's user count first.
- There is no window, so the screenshot and `jump_to_*` tools return an error. Render to a file under
  `/root/mcp/shots`, then copy it back with `scp`.
- Pick the graphics card in the first call, or Cycles may use the CPU: set `compute_device_type = "OPTIX"` in the
  Cycles preferences, call `get_devices()`, switch the card on, and set `scene.cycles.device = "GPU"`.
- To keep a scene, save it with `save_as_mainfile(filepath="/root/mcp/<name>.blend", copy=True)` and `scp` it back
  under a new name. 178 MB came back in 11 s and matched.

## Which scene is current

`out/current/sect_current.blend` (716 MB, made 2026-12-21 from the live site). It holds all eleven stops: 4,284
objects and 24.3 million triangles, with the baked colours, the pictures packed inside and the camera flight on
frames 1 to 1729. The holds are timeline markers. The camera matched the site exactly at the nine frames compared.

The scene is captured from the running page because the exported packs are only part of it. The browser adds stairs,
rock, carving and planting when it loads. What to know before using it:

- Colours are the baked ones, shown unlit. Adding a lamp changes nothing until a part gets a normal material.
- It is a copy for looking, planning and modelling. Nothing goes from it back to the site by itself. A change that
  should ship still has to become code or a baked mesh ([`craft.md`](craft.md) has the installer).
- Left out: grass, mist, clouds, fire, sparks, the night at the last two stops and the final colour grade.
- Simplified: far tree crowns (right place and size, plainer shape), waterfalls (flat sheets), the arena floor
  (no yin and yang) and shader detail on stone, columns and roofs.

`out/craft/<stop>.blend` are the December working files, built again the same day with the commands in
[`craft.md`](craft.md#regenerate). They hold the added pieces as separate objects with real lamps, over a plain
grey copy of the stop. The gate's pines, brackets, lanterns and roof dragons are easiest to edit there. Their cliff
pieces are older than the site's, which now come from `escarpments.mjs`.

`sect_chase.r56.blend` is from 10 November and looks nothing like the site now. Keep it for history.

`.blend` files are not in git. Copies are in the main checkout's `out/` folder, which is on the G: drive.

### Make it again after the site changes

1. In `client/`, with `PLAYWRIGHT_CORE` set to a playwright-core folder, run `node scripts/capture-scene.mjs`. It
   opens the live site once, muted, waits for all eleven stops and writes `out/current/` (626 MB, about 100 s).
   `--base` points it at another build.
2. On a box, mirror `out/current/`, `client/public/sect/full/`, `client/public/sect/fx/moon.webp`, `client/src/`
   and `sect/import_current.py` under `/E:/Github/PortfolioV5`. The scene uploads fast as four gzipped pieces, and
   the packs can come straight from the live site.
3. Run `blender -b --factory-startup --python sect/import_current.py -- --save out/current/sect_current.blend --pack
   --shots 93,217`. It takes about 40 s with the pictures.

A fresh worktree can hold placeholders where the packs should be: `git lfs ls-files` marks those with `-`, and
`git lfs pull` downloads them.

## Finish

1. Copy back what you want to keep.
2. Stop the tunnel.
3. Destroy the box, then list the instances and make sure the list is empty.

## Safety

The add-on's port has no password and runs any Python it is sent. `mcp_up.sh` keeps it on `127.0.0.1` at both
ends, so only the SSH key gets in. Never bind it to `0.0.0.0` or open the port on Vast.

## The runs

| Date | Box | What | Cost |
| --- | --- | --- | --- |
| 2026-12-21 | RTX 3090, Utah, $0.255 an hour | The link, tested on the November scene | $0.09 |
| 2026-12-21 | RTX 3090, Alberta, $0.294 an hour | The current scene and the eleven December files, then an edit over the link | $0.07 so far, billing can lag |
