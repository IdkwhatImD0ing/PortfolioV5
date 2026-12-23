#!/bin/bash
# Put a live Blender on a rented box and connect the Blender MCP to it, so a scene is edited there and
# never on the PC.
#
#     bash tools/box/mcp_up.sh <host> <port> <scene .blend>    # set up, start Blender, open the tunnel
#     bash tools/box/mcp_up.sh --tunnel <host> <port>          # open the tunnel again after it dropped
#
# Run it in Git Bash on the PC with run_in_background: the last step is the tunnel, which stays open until
# it is stopped. "MCP_READY" is printed just before it. It
#   1. runs tools/box/box_setup.sh on the box (Blender 5.2.2),
#   2. installs this PC's own copy of the Blender Lab "MCP" add-on there, so both ends are one version,
#   3. uploads the scene as /root/mcp/scene.blend (a copy: the PC's file is never written) and the scan textures
#      it reads (assets/web, from the main checkout; without them the rock and grass render flat pink),
#   4. starts Blender without a window, serving the MCP on the box's own 127.0.0.1:9876,
#   5. forwards the PC's 127.0.0.1:9877 to it over SSH.
#
# The add-on's port has no password and runs any Python it is sent. Keep it on 127.0.0.1 at both ends and
# never open it to the internet. The Claude side is the "blender-cloud" MCP server; docs/scene/cloud-blender.md
# has its settings, the limits and how to finish.
LOCAL_PORT="${SECT_MCP_PORT:-9877}"
O="-o BatchMode=yes -o LogLevel=ERROR -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30"
HERE="$(cd "$(dirname "$0")" && pwd)"
CANON="E:/Github/PortfolioV5/blender/xianxia-sect"   # the scene names its textures by this path

tunnel() {
  echo "MCP_READY: PC 127.0.0.1:$LOCAL_PORT -> box 127.0.0.1:9876"
  exec ssh -N -p "$2" $O -o ExitOnForwardFailure=yes -L "127.0.0.1:$LOCAL_PORT:127.0.0.1:9876" "root@$1"
}

if [ "$1" = "--tunnel" ]; then tunnel "$2" "$3"; fi

H="$1"; P="$2"; SCENE="$(cygpath -u "${3:-/none}")"   # scp reads "E:/..." as a host name
if [ -z "$H" ] || [ -z "$P" ] || [ ! -f "$SCENE" ]; then
  echo "usage: mcp_up.sh <host> <port> <scene .blend>   |   mcp_up.sh --tunnel <host> <port>"; exit 64
fi
ADDON="$(cygpath -u "$APPDATA")/Blender Foundation/Blender/5.2/extensions/lab_blender_org/mcp"
[ -f "$ADDON/blender_manifest.toml" ] || { echo "no MCP add-on at $ADDON"; exit 1; }
R="root@$H"

# CRs stripped, as in box_up.sh: bash on the box stops at "set -e\r".
sed 's/\r$//' "$HERE/box_setup.sh" | ssh -p "$P" $O "$R" 'mkdir -p /root/mcp; cat > /root/box_setup.sh' || exit 2
ssh -p "$P" $O "$R" 'nohup bash /root/box_setup.sh > /root/setup.log 2>&1 < /dev/null &' || exit 2
# Skipped when the box already has this exact file: 178 MB took under a minute once and more than 3 another time.
SUM="$(md5sum < "$SCENE" | cut -d" " -f1)"
if [ "$(ssh -p "$P" $O "$R" 'md5sum < /root/mcp/scene.blend 2>/dev/null' | cut -d" " -f1)" = "$SUM" ]; then
  echo "scene already on the box"; UP=
else
  scp -P "$P" $O "$SCENE" "$R:/root/mcp/scene.blend" & UP=$!
fi
tar czf - -C "$ADDON" --exclude=__pycache__ . | ssh -p "$P" $O "$R" 'rm -rf /root/mcp/addon; mkdir -p /root/mcp/addon; tar xzf - -C /root/mcp/addon' || exit 3
tar czf - -C "$(cygpath -u "$CANON")" assets/web | ssh -p "$P" $O "$R" "mkdir -p '/$CANON'; tar xzf - -C '/$CANON'" || exit 3
[ -z "$UP" ] || wait $UP || { echo "scene upload failed"; exit 4; }
ssh -p "$P" $O "$R" 'for i in $(seq 1 120); do grep -q "SETUP_OK\|SETUP_FAIL" /root/setup.log && break; sleep 3; done
  tail -9 /root/setup.log; grep -q SETUP_OK /root/setup.log' || { echo "box setup failed"; exit 5; }

ssh -p "$P" $O "$R" 'cd /root/mcp && B=/root/blender/blender
  python3 -c "import shutil; shutil.make_archive(\"/root/mcp/mcp\", \"zip\", \"/root/mcp/addon\")"
  $B --background --command extension install-file -r user_default -e /root/mcp/mcp.zip | tail -3
  [ -f blender.pid ] && kill "$(cat blender.pid)" 2>/dev/null && sleep 2
  nohup $B --background --online-mode /root/mcp/scene.blend --command blender_mcp --host 127.0.0.1 --port 9876 > /root/mcp/blender.log 2>&1 < /dev/null &
  echo $! > blender.pid
  # The port, not the log: Blender keeps "MCP server started" in its buffer when it writes to a file.
  up() { python3 -c "import socket; socket.create_connection((\"127.0.0.1\", 9876), 2)" 2>/dev/null; }
  for i in $(seq 1 180); do up && break; kill -0 "$(cat blender.pid)" 2>/dev/null || break; sleep 1; done
  tail -5 blender.log; up' || { echo "Blender did not start"; exit 6; }
tunnel "$H" "$P"
