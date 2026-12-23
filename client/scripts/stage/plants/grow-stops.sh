#!/bin/bash
# Grows the packs of the later stops side by side: bash scripts/stage/plants/grow-stops.sh [stop ...]   (on the rented box)
#   node scripts/stage/box.mjs bash scripts/stage/plants/grow-stops.sh --work out/plants steles scroll
stops=()
for a in "$@"; do case "$a" in --work|out/*) ;; *) stops+=("$a") ;; esac; done
[ ${#stops[@]} -eq 0 ] && stops=(forge arena mission library steles scroll formation abode summit range)
mkdir -p out/plants2/logs
for s in "${stops[@]}"; do node --no-warnings --max-old-space-size=20000 scripts/stage/plants/grow.mjs --stop "$s" > "out/plants2/logs/$s.log" 2>&1 & done
wait
for s in "${stops[@]}"; do cat "out/plants2/logs/$s.log"; done
node --no-warnings scripts/stage/build-scene.mjs public/sect/stage
