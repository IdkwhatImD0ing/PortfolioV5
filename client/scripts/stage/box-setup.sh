#!/bin/bash
# Prepares a fresh rented box for the stage scripts: Blender and drivers (tools/box/box_setup.sh), Node, Chrome, a screen.
#   ssh root@<box> bash -s < scripts/stage/box-setup.sh      after box_setup.sh has run there
set -e
export DEBIAN_FRONTEND=noninteractive
cd /root
if ! command -v google-chrome >/dev/null; then
  apt-get update -qq
  wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y -qq xvfb ffmpeg python3-pip python3-numpy python3-pil fonts-noto-cjk ./google-chrome-stable_current_amd64.deb >/dev/null
fi
if [ ! -x /usr/local/bin/node ]; then
  V=v24.12.0
  wget -q https://nodejs.org/dist/$V/node-$V-linux-x64.tar.xz
  wget -q -O node.sums https://nodejs.org/dist/$V/SHASUMS256.txt
  grep " node-$V-linux-x64.tar.xz" node.sums | sha256sum -c -
  tar xf node-$V-linux-x64.tar.xz
  for b in node npm npx corepack; do ln -sf /root/node-$V-linux-x64/bin/$b /usr/local/bin/$b; done
  npm install -g pnpm@10 playwright-core@1 --silent && ln -sf /root/node-$V-linux-x64/bin/pnpm /usr/local/bin/pnpm
fi
mkdir -p /root/client /root/stage
pip3 install --break-system-packages -q scipy fonttools 2>/dev/null || true
google-chrome --version; node --version; pnpm --version; nproc
nvidia-smi --query-gpu=name,driver_version,utilization.gpu --format=csv,noheader
echo STAGE_BOX_OK
