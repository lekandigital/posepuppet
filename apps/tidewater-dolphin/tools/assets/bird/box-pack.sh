#!/usr/bin/env bash
# box-pack.sh — make the game's copies of the flying animals on the box, and bring them back.
#   box-pack.sh [pteranodon|monarch …]
# Reads the lab's packages in place (never written), works in ~/tidewater-store/work/05-bird/, CPU only, low priority.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$(cd "$HERE/../../.." && pwd)"
BOX="${TW_BOX:-box}"
W="tidewater-store/work/05-bird"
names=("$@"); [ ${#names[@]} -gt 0 ] || names=(pteranodon monarch)
ssh -o BatchMode=yes "$BOX" "mkdir -p $W/tools $W/models $W/tmp"
rsync -a "$HERE"/*.mjs "$HERE"/*.json "$BOX:$W/tools/"
for n in "${names[@]}"; do
  src="$(sed -n 's/.*"source": *"box:~\/\([^"]*\)".*/\1/p' "$HERE/$n.pack.json")"
  ssh -o BatchMode=yes "$BOX" "export PATH=\"\$(ls -d \$HOME/.nvm/versions/node/v22*/bin | tail -1):\$PATH\" CUDA_VISIBLE_DEVICES= TMPDIR=\$HOME/$W/tmp; cd \$HOME/$W && nice -n 19 node tools/pack-animal.mjs \$HOME/$src models/$n.glb tools/$n.pack.json --report=models/$n.pack-report.json && sha256sum models/$n.glb | cut -c1-16"
  dir="$APP/public/models/arcade/bird/$([ "$n" = monarch ] && echo butterfly || echo "$n")"
  mkdir -p "$dir"
  rsync -a "$BOX:$W/models/$n.glb" "$BOX:$W/models/$n.pack-report.json" "$dir/"
  ls -la "$dir/$n.glb"
done
