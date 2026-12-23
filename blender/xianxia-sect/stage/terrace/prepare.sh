#!/bin/bash
# Fills in/terrace/ (not in git) from the repo, the box and the rock packs. Run once, and again when the camera or
# the rock changes; then:
#   bash stage/box.sh run terrace/terrace.py && bash stage/box.sh run terrace/bridge.py
#   node ../blender/xianxia-sect/stage/terrace/pack.mjs      (from client/)
set -e
STAGE="$(cd "$(dirname "$0")/.." && pwd)"
CLIENT="$STAGE/../../../client"
mkdir -p "$STAGE/in/terrace" "$STAGE/out/terrace"
cp "$CLIENT/public/sect/stage/camera.json" "$CLIENT/src/app/sect/assets/sect-brush.woff2" "$CLIENT/src/app/sect/assets/sect-lyrics-brush.woff2" \
  "$CLIENT/out/plants/sprays.json" "$STAGE/in/terrace/"
bash "$STAGE/box.sh" sh "mkdir -p in/terrace && cp /root/blender/*/datafiles/fonts/NotoEmoji-VariableFont_wght.woff2 in/terrace/"
bash "$STAGE/box.sh" pull in/terrace/NotoEmoji-VariableFont_wght.woff2
python "$STAGE/terrace/zodiac.py"
(cd "$CLIENT" && NODE_NO_WARNINGS=1 node ../blender/xianxia-sect/stage/terrace/heights.mjs)
bash "$STAGE/box.sh" push in/terrace
