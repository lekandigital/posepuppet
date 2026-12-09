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
#   fly-box.sh trial [branch]       a disposable trial merge of this branch's HEAD with another (default: the Moanara
#                                   world branch), put on the box as a second tree. Nothing is merged or committed
#                                   anywhere: the merged tree is computed, archived and unpacked there. Then
#                                   FLY_BOX_TREE=trial fly-box.sh serve | run … | evidence … | stop   (port 5314)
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
TREE="${FLY_BOX_TREE:-}"                       # a second tree beside the copy of this worktree (see `trial`)
PORT=$(( 5300 + 10#${NN:-0} + ${TREE:+10} + 0 ))
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 "$BOX")

# the environment of everything run there (bash on the box reads this first)
read -r -d '' ENVIRONMENT <<EOF || true
set -uo pipefail
export PATH="\$(ls -d \$HOME/.nvm/versions/node/v22*/bin | tail -1):\$PATH"
W="\$HOME/$WORK"
T="\$W${TREE:+/$TREE}"                                                       # the tree in hand: its checkout, snapshot and server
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
    [ -z "$TREE" ] || { echo "sync copies this worktree; the tree '$TREE' is made by: fly-box.sh trial" >&2; exit 2; }
    cd "$ROOT"
    "${SSH[@]}" "mkdir -p $WORK/checkout"
    # tracked files and new files not yet added (never an ignored one); a file deleted here is not sent
    LIST=(git ls-files --cached --others --exclude-standard)
    "${LIST[@]}" -z | perl -0ne 'print if -e' | rsync -a --from0 --files-from=- ./ "$BOX:$WORK/checkout/"
    "${LIST[@]}" | perl -ne 'chomp; print "$_\n" if -e' > "${TMPDIR:-/tmp}/fly-box-tracked.$$"; rsync -a "${TMPDIR:-/tmp}/fly-box-tracked.$$" "$BOX:$WORK/checkout/.tracked"; rm -f "${TMPDIR:-/tmp}/fly-box-tracked.$$"
    printf '%s (+%s uncommitted files)\n' "$(git rev-parse --short HEAD)" "$(git status --short | wc -l | tr -d ' ')" | "${SSH[@]}" "cat > $WORK/checkout/.synced-from"
    box '
cd "$T/checkout"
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
if [ -f "$T/server.pid" ] && kill -0 "$(cat "$T/server.pid")" 2>/dev/null; then echo "already serving $(cat "$T/snap/.synced-from") on $FLY_URL"; exit 0; fi
rm -rf "$T/snap"
rsync -a --link-dest="$T/checkout" --exclude node_modules --exclude .local --exclude dist "$T/checkout/" "$T/snap/"
ln -s "$T/checkout/node_modules" "$T/snap/node_modules"
ln -s "$T/checkout/apps/tidewater-dolphin/node_modules" "$T/snap/apps/tidewater-dolphin/node_modules"
cd "$T/snap/apps/tidewater-dolphin"
nohup nice -n 10 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port '"$PORT"' --strictPort > "$T/server.log" 2>&1 &
echo $! > "$T/server.pid"
for _ in $(seq 1 60); do grep -q "ready in" "$T/server.log" 2>/dev/null && break; sleep 0.5; done
grep -q "ready in" "$T/server.log" && echo "serving $(cat "$T/snap/.synced-from") on $FLY_URL (pid $(cat "$T/server.pid"))" || { echo "the server did not start:"; tail -5 "$T/server.log"; exit 1; }' ;;
  stop)
    box '
if [ -f "$T/server.pid" ]; then p="$(cat "$T/server.pid")"; kill "$p" 2>/dev/null && echo "stopped the server (pid $p)"; rm -f "$T/server.pid"; fi
ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | grep -q . && { echo "a run still holds a slot; the snapshot stays:"; ls "$TIDEWATER_COORDINATION/locks"; exit 0; }
rm -rf "$T/snap"; [ -f "$W/server.pid" ] || [ -f "$W/trial/server.pid" ] || rm -rf "$W/tmp"; echo "snapshot removed"' ;;
  run)
    [ $# -gt 0 ] || { echo "usage: fly-box.sh run <command …>" >&2; exit 2; }
    box 'cd "$T/snap" 2>/dev/null || cd "$T/checkout"
'"$*" ;;
  evidence)
    what="${1:-all}"; stamp="box-$(date +%Y%m%dT%H%M%S)"
    { [ -n "$TREE" ] || "$0" sync; } && "$0" serve
    box 'cd "$T/snap" && FLY_EVIDENCE_OUT="$W/out/'"$stamp"'" nice -n 5 tools/playtest/policies/fly-evidence.sh '"$what"' 2>&1 | tail -4' || true
    "$0" fetch "$stamp"
    "$0" stop ;;
  fetch)
    [ $# -gt 0 ] || { echo "usage: fly-box.sh fetch <name>" >&2; exit 2; }
    mkdir -p "$ROOT/.local/evidence/$1"
    rsync -a --exclude '*.mp4' --exclude '*.webm' --exclude frames --exclude samples.json --exclude player.json "$BOX:$WORK/out/$1/" "$ROOT/.local/evidence/$1/"
    echo "$ROOT/.local/evidence/$1" ;;
  trial)
    cd "$ROOT"
    ref="${1:-bodyarcade-tidewater-archipelago}"
    [ -z "$(git status --short)" ] || echo "note: the trial is of HEAD ($(git rev-parse --short HEAD)); $(git status --short | wc -l | tr -d ' ') uncommitted files are not in it"
    merged="$(git merge-tree --write-tree --name-only HEAD "$ref")" || true      # exit 1 = conflicts: listed after the tree
    tree="$(printf '%s\n' "$merged" | sed -n 1p)"
    conflicts="$(printf '%s\n' "$merged" | sed -n '2,/^$/p' | sed '/^$/d')"
    git cat-file -e "$tree^{tree}" || { echo "no merged tree: $merged" >&2; exit 1; }
    FLY_BOX_TREE=trial "$0" stop > /dev/null 2>&1 || true
    "${SSH[@]}" "rm -rf $WORK/trial && mkdir -p $WORK/trial/checkout"
    git archive "$tree" | "${SSH[@]}" "tar -x -C $WORK/trial/checkout"
    # a file both sides changed: this branch's version (the world branch's note says the same for the one it expects)
    for f in $conflicts; do git show "HEAD:$f" | "${SSH[@]}" "cat > '$WORK/trial/checkout/$f'"; done
    printf 'trial merge of %s (%s) with %s (%s)%s\n' "$(git rev-parse --abbrev-ref HEAD)" "$(git rev-parse --short HEAD)" "$ref" "$(git rev-parse --short "$ref")" "${conflicts:+; kept from this branch: $(echo $conflicts)}" | "${SSH[@]}" "cat > $WORK/trial/checkout/.synced-from"
    box '
cd "$W/trial/checkout"
same() { cmp -s "$1" "$W/checkout/$1"; }
if same package-lock.json && same apps/tidewater-dolphin/package-lock.json && [ -d "$W/checkout/node_modules" ]; then
  ln -s "$W/checkout/node_modules" node_modules; ln -s "$W/checkout/apps/tidewater-dolphin/node_modules" apps/tidewater-dolphin/node_modules; echo "node_modules shared with the main copy (same lock files)"
else
  nice -n 19 npm ci > "$W/trial/npm-ci.log" 2>&1 && (cd apps/tidewater-dolphin && nice -n 19 npm ci >> "$W/trial/npm-ci.log" 2>&1) && echo installed || { echo "npm ci failed: $W/trial/npm-ci.log"; exit 1; }
fi
echo "$(cat .synced-from) · $(du -sh --exclude node_modules . | cut -f1)"' ;;
  status)
    box '
echo "copy: $(cat "$T/checkout/.synced-from" 2>/dev/null || echo none) · snapshot: $(cat "$T/snap/.synced-from" 2>/dev/null || echo none)"
if [ -f "$T/server.pid" ] && kill -0 "$(cat "$T/server.pid")" 2>/dev/null; then echo "server: pid $(cat "$T/server.pid") on $FLY_URL"; else echo "server: not running"; fi
echo "slots held: $(ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | tr "\n" " ")"
echo "work area: $(du -sh "$W" 2>/dev/null | cut -f1) · store: $(du -sh "$HOME/tidewater-store" | cut -f1) · disk free: $(df -h --output=avail "$HOME" | tail -1 | tr -d " ")"
echo "load: $(cut -d" " -f1-3 /proc/loadavg) · RTX: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader 2>/dev/null)"
ls "$W/out" 2>/dev/null | tail -5' ;;
  *) sed -n '2,17p' "$0"; exit 2 ;;
esac
