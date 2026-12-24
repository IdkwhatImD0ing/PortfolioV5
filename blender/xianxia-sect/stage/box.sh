#!/bin/bash
# Runs the stage's Blender work on the rented box. Never on this PC.
#
#   bash stage/box.sh run <script.py> [args...]   sync stage/, run it in Blender there, bring stage/out/ back
#   bash stage/box.sh sh "<command>"              a shell command in the mirror of stage/
#   bash stage/box.sh pull <path under stage/>    bring one file or folder back
#   bash stage/box.sh push <path under stage/>    send one file or folder (big inputs go under stage/in/)
#
# The box's address is in tools/remote.json. Several people can use the box at once: give every script its own
# output folder (stage/out/<name>/) and keep Cycles previews at 1280 x 720 or smaller.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
REMOTE="${STAGE_REMOTE:-$HERE/../tools/remote.json}"
read -r H P < <(python -c "import json;c=json.load(open(r'$(cygpath -w "$REMOTE")'));print(c['host'],c['port'])" | tr -d '\r')
O="-o BatchMode=yes -o LogLevel=ERROR -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30"
R="root@$H"; W=/root/stage
up() { tar czf - -C "$HERE" --exclude=out --exclude=in --exclude=__pycache__ . | ssh -p "$P" $O "$R" "mkdir -p $W/out $W/in && tar xzf - -C $W"; }
down() { ssh -p "$P" $O "$R" "cd $W && [ -e '$1' ] && tar czf - '$1'" | tar xzf - -C "$HERE"; }
case "$1" in
  run) shift; S="$1"; shift; up
    NAME="$(basename "$S" .py)"
    ssh -p "$P" $O "$R" "touch /root/.mark_$NAME; cd $W && /root/blender/blender -b --factory-startup -noaudio --python '$S' -- $* 2>&1 | grep -vE '^(Fra:|Saved:|Time:|Read prefs|Color management|Info: |Warning: .*deprecated|$)' | tail -80"
    ssh -p "$P" $O "$R" "cd $W && find out -type f -newer /root/.mark_$NAME ! -name '*.blend' ! -name '*.blend1' -print0 | tar czf - --null -T -" | tar xzf - -C "$HERE" ;;
  sh) up; ssh -p "$P" $O "$R" "cd $W && $2" ;;
  pull) down "$2" ;;
  push) tar czf - -C "$HERE" "$2" | ssh -p "$P" $O "$R" "tar xzf - -C $W" ;;
  *) sed -n 2,12p "$0"; exit 64 ;;
esac
