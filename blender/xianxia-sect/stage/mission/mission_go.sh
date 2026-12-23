#!/bin/bash
# Export, pack and look: mission_go.sh "<parts>" "<shots>" <label> [more lab arguments]
set -e
cd "$(dirname "$0")/../../../../client"
[ -n "$1" ] && bash ../blender/xianxia-sect/stage/box.sh run mission/mission_export.py $1 2>&1 | grep -E "RAW|Error|error|Trace" 
[ -n "$1" ] && node ../blender/xianxia-sect/stage/mission/mission_pack.mjs 2>&1 | grep -E "mission|MB|lamps|rror"
S="$2"; L="$3"; shift 3
node scripts/stage/lab.mjs --scene "${SCENE:-public/sect/stage}" --shots "$S" --label "$L" --out out/shots "$@" 2>&1 | grep -E "gpu|rror|failed|gone"
