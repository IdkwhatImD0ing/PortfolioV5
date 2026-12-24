#!/bin/bash
# Build, pack, index and look in one go: steles_go.sh <stop> "<lab arguments>" [--draft]
set -e
cd "$(dirname "$0")/.."
STOP=$1; LAB=$2; shift 2
if [ "$1" != "--only-look" ]; then
  bash box.sh run $STOP/$STOP.py "$@" 2>&1 | grep -vE 'Deprec|HIPEW|Blender' | tail -14
  cd ../../../client
  MSYS_NO_PATHCONV=1 SIZES= node scripts/stage/box.mjs node /root/stage/steles/steles_pack.mjs $STOP
  node scripts/stage/build-scene.mjs public/sect/stage | tail -1 | cut -c1-200
else cd ../../../client; fi
[ -z "$LAB" ] || node scripts/stage/lab.mjs --scene public/sect/stage --out out/stops/$STOP --label $STOP $LAB 2>&1 | grep -vE '^ +(shadow|warning)' | cut -c1-200
