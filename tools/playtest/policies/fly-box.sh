#!/usr/bin/env bash
# fly-box.sh — the seaplanes' tests, plays and pictures on the box, driven from the Mac.
# (04 Seaplanes, 2026-12-09. The rules are the package's STORAGE.md, "Box first": the store's work
# area is the only place written; the AMD card draws the game and the RTX 3090 Ti is never asked;
# nothing is left running; a number measured there is never a performance number for the game.)
#
#   fly-box.sh sync                 copy this worktree's tracked files to the box (and install, when the lock files changed)
#   fly-box.sh serve                freeze a snapshot of that copy and serve it on the box, 127.0.0.1:5304
#   fly-box.sh stop                 stop that server (by its id) and remove the snapshot
#   fly-box.sh run <command …>      run a command in the snapshot (in the copy when nothing is served), in the box's environment
#   fly-box.sh evidence [what] …    sync, serve, fly-evidence.sh <what> there, fetch the results, stop
#   fly-box.sh fetch <name>         bring out/<name> back to .local/evidence/<name> (videos stay on the box)
#   fly-box.sh status               what is on the box and what is running there
#
# The copy is disposable and is never edited there. `sync` is safe at any time: a served snapshot is
# made of hard links, and rsync replaces a changed file, it does not write into it.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
NAME="$(basename "$ROOT")"
NN="$(printf '%s' "$NAME" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
BOX="${TW_BOX:-box}"
WORK="tidewater-store/work/$NAME"            # relative to the box's home
PORT=$(( 5300 + 10#${NN:-0} ))
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 "$BOX")

# the environment of everything run there (bash on the box reads this first)
read -r -d '' ENVIRONMENT <<EOF || true
set -uo pipefail
export PATH="\$(ls -d \$HOME/.nvm/versions/node/v22*/bin | tail -1):\$PATH"
W="\$HOME/$WORK"
export TIDEWATER_COORDINATION="\$HOME/tidewater-store/work/COORDINATION"   # the play slots of every session playing on the box
export TW_MAC_VOLUME="\$HOME/tidewater-store"                                # the disk the harness's limits are read against
export TMPDIR="\$W/tmp"                                                      # the browser's throwaway profile is made here, never in the ordinary one
export PLAYTEST_CHANNEL=chrome
export PLAYTEST_CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface"
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/radeon_icd.x86_64.json       # the AMD card only
export VK_DRIVER_FILES=\$VK_ICD_FILENAMES
export CUDA_VISIBLE_DEVICES=
export FLY_MIRROR=1                                                          # the picture: see fly-mirror.mjs
export FLY_URL=http://127.0.0.1:$PORT
export TIDEWATER_URL=\$FLY_URL
[ -d "\$HOME/Dev/posepuppet/public/mediapipe-wasm" ] && export POSEPUPPET_PUBLIC="\$HOME/Dev/posepuppet/public"   # read only
mkdir -p "\$W/tmp" "\$W/out" "\$TIDEWATER_COORDINATION/locks"
EOF
box() { "${SSH[@]}" "bash -s" <<EOF
$ENVIRONMENT
$1
EOF
}

cmd="${1:-}"; shift || true
case "$cmd" in
  sync)
    cd "$ROOT"
    "${SSH[@]}" "mkdir -p $WORK/checkout"
    # tracked files and new files not yet added (never an ignored one); a file deleted here is not sent
    LIST=(git ls-files --cached --others --exclude-standard)
    "${LIST[@]}" -z | perl -0ne 'print if -e' | rsync -a --from0 --files-from=- ./ "$BOX:$WORK/checkout/"
    "${LIST[@]}" | perl -ne 'chomp; print "$_\n" if -e' > "${TMPDIR:-/tmp}/fly-box-tracked.$$"; rsync -a "${TMPDIR:-/tmp}/fly-box-tracked.$$" "$BOX:$WORK/checkout/.tracked"; rm -f "${TMPDIR:-/tmp}/fly-box-tracked.$$"
    printf '%s (+%s uncommitted files)\n' "$(git rev-parse --short HEAD)" "$(git status --short | wc -l | tr -d ' ')" | "${SSH[@]}" "cat > $WORK/checkout/.synced-from"
    box '
cd "$W/checkout"
# a source file that is no longer tracked on the Mac must not stay (modules are found by their file names)
find apps/tidewater-dolphin/src apps/tidewater-dolphin/test tools packages -type f -not -path "*/node_modules/*" -not -path "*/dist/*" -not -path "*/.local/*" -not -path "*/.build/*" 2>/dev/null | sort > .have
sort .tracked > .tracked.sorted
comm -23 .have .tracked.sorted | while IFS= read -r f; do echo "removing stale $f"; rm -f -- "$f"; done
rm -f .have .tracked.sorted
want="$(cat package-lock.json apps/tidewater-dolphin/package-lock.json 2>/dev/null | sha1sum | cut -c1-12)"
if [ ! -d node_modules ] || [ ! -d apps/tidewater-dolphin/node_modules ] || [ "$(cat .installed 2>/dev/null)" != "$want" ]; then
  nice -n 19 npm ci > "$W/npm-ci.log" 2>&1 && (cd apps/tidewater-dolphin && nice -n 19 npm ci >> "$W/npm-ci.log" 2>&1) && echo "$want" > .installed && echo "installed" || { echo "npm ci failed: see $W/npm-ci.log"; exit 1; }
fi
echo "box copy is $(cat .synced-from)"' ;;
  serve)
    box '
if [ -f "$W/server.pid" ] && kill -0 "$(cat "$W/server.pid")" 2>/dev/null; then echo "already serving $(cat "$W/snap/.synced-from") on $FLY_URL"; exit 0; fi
rm -rf "$W/snap"
rsync -a --link-dest="$W/checkout" --exclude node_modules --exclude .local --exclude dist "$W/checkout/" "$W/snap/"
ln -s "$W/checkout/node_modules" "$W/snap/node_modules"
ln -s "$W/checkout/apps/tidewater-dolphin/node_modules" "$W/snap/apps/tidewater-dolphin/node_modules"
cd "$W/snap/apps/tidewater-dolphin"
nohup nice -n 10 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port '"$PORT"' --strictPort > "$W/server.log" 2>&1 &
echo $! > "$W/server.pid"
for _ in $(seq 1 60); do grep -q "ready in" "$W/server.log" 2>/dev/null && break; sleep 0.5; done
grep -q "ready in" "$W/server.log" && echo "serving $(cat "$W/snap/.synced-from") on $FLY_URL (pid $(cat "$W/server.pid"))" || { echo "the server did not start:"; tail -5 "$W/server.log"; exit 1; }' ;;
  stop)
    box '
if [ -f "$W/server.pid" ]; then p="$(cat "$W/server.pid")"; kill "$p" 2>/dev/null && echo "stopped the server (pid $p)"; rm -f "$W/server.pid"; fi
ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | grep -q . && { echo "a run still holds a slot; the snapshot stays:"; ls "$TIDEWATER_COORDINATION/locks"; exit 0; }
rm -rf "$W/snap" "$W/tmp"; echo "snapshot removed"' ;;
  run)
    [ $# -gt 0 ] || { echo "usage: fly-box.sh run <command …>" >&2; exit 2; }
    box 'cd "$W/snap" 2>/dev/null || cd "$W/checkout"
'"$*" ;;
  evidence)
    what="${1:-all}"; stamp="box-$(date +%Y%m%dT%H%M%S)"
    "$0" sync && "$0" serve
    box 'cd "$W/snap" && FLY_EVIDENCE_OUT="$W/out/'"$stamp"'" nice -n 5 tools/playtest/policies/fly-evidence.sh '"$what"' 2>&1 | tail -4' || true
    "$0" fetch "$stamp"
    "$0" stop ;;
  fetch)
    [ $# -gt 0 ] || { echo "usage: fly-box.sh fetch <name>" >&2; exit 2; }
    mkdir -p "$ROOT/.local/evidence/$1"
    rsync -a --exclude '*.mp4' --exclude '*.webm' --exclude frames --exclude samples.json --exclude player.json "$BOX:$WORK/out/$1/" "$ROOT/.local/evidence/$1/"
    echo "$ROOT/.local/evidence/$1" ;;
  status)
    box '
echo "copy: $(cat "$W/checkout/.synced-from" 2>/dev/null || echo none) · snapshot: $(cat "$W/snap/.synced-from" 2>/dev/null || echo none)"
if [ -f "$W/server.pid" ] && kill -0 "$(cat "$W/server.pid")" 2>/dev/null; then echo "server: pid $(cat "$W/server.pid") on $FLY_URL"; else echo "server: not running"; fi
echo "slots held: $(ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | tr "\n" " ")"
echo "work area: $(du -sh "$W" 2>/dev/null | cut -f1) · store: $(du -sh "$HOME/tidewater-store" | cut -f1) · disk free: $(df -h --output=avail "$HOME" | tail -1 | tr -d " ")"
echo "load: $(cut -d" " -f1-3 /proc/loadavg) · RTX: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader 2>/dev/null)"
ls "$W/out" 2>/dev/null | tail -5' ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
