#!/usr/bin/env bash
# box-audit.sh — run the lab's membrane audit on the box, on a copy of the Pteranodon, CPU only, low priority.
#   box-audit.sh <name> <file on the box, relative to the box's home> <clip:frames …>
# Writes ~/tidewater-store/work/05-bird/audit/<name>.json there and brings it to .local/audit/<name>.json here.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../../../.." && pwd)"
BOX="${TW_BOX:-box}"; W="tidewater-store/work/05-bird"
name="$1"; file="$2"; shift 2
ssh -o BatchMode=yes "$BOX" "mkdir -p $W/tools $W/audit $W/tmp"
rsync -a "$HERE"/*.py "$BOX:$W/tools/"
ssh -o BatchMode=yes "$BOX" "export CUDA_VISIBLE_DEVICES= TMPDIR=\$HOME/$W/tmp; cd \$HOME/$W && nice -n 19 \$HOME/Dev/bodyarcade-animal-lab/work/blender45/blender -b -Y -t 4 --python-exit-code 1 --python tools/membrane-audit.py -- \$HOME/$file audit/$name.json $* 2>&1 | grep -v '^Blender\|^Read\|^Import\|^$' | tail -30"
mkdir -p "$ROOT/.local/audit"
rsync -a "$BOX:$W/audit/$name.json" "$ROOT/.local/audit/"
echo "$ROOT/.local/audit/$name.json"
