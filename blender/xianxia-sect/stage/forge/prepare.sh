#!/bin/bash
# What the forge's scripts need besides the repo, sent to the rented box. Run once, and again when the rock changes; then
#   for p in ding relics hall court way; do bash stage/box.sh run forge/$p.py; done; bash stage/box.sh run forge/export.py
#   node ../blender/xianxia-sect/stage/forge/pack.mjs      (from client/)
set -e
STAGE="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$STAGE/../../../client" && NODE_NO_WARNINGS=1 node ../blender/xianxia-sect/stage/forge/heights.mjs)
cp /c/Windows/Fonts/simkai.ttf "$STAGE/in/forge/"
bash "$STAGE/box.sh" push in/forge
bash "$STAGE/box.sh" sh 'mkdir -p "/C:/Windows/Fonts" && cp in/forge/simkai.ttf "/C:/Windows/Fonts/simkai.ttf"'
