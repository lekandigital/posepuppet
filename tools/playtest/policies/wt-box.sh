#!/usr/bin/env bash
# wt-box.sh — 18 Flight's plays on the box, driven from the Mac, by the rule of 2026-12-20:
# NOTHING ON THE BOX IS DELETED OR OVERWRITTEN. (Lekan: "Do not delete anything without my explicit
# permission. Never overwrite evidence." 04's fly-box.sh removes a directory in sync, serve, stop and
# trial; this file has no rm in it, and stops only a server it started, by its id. The pattern is
# 05's bird-box.sh of the same morning; the area and the ports are this lane's own.)
#
# Every copy of the source put on the box is a NEW directory made from a COMMIT (git archive), never
# edited afterwards, so what is served is what was committed:
#
#   wt-box.sh tree <label> [ref …]     HEAD (or WT_AT=<commit>), or that merged with each ref in turn by
#                                      git merge-tree (nothing is merged or committed to a branch), unpacked
#                                      into a new directory work/18-flight-r20/trees/<label>-<sha>-<time>/ ; prints its id
#   wt-box.sh verify <id>              every file of the copy against the blobs of the tree it was made from
#   wt-box.sh serve <id> [port]        the game from that copy on 127.0.0.1, on a free port (5450 to 5489)
#   wt-box.sh stop <id>                stop that server (its own process id, checked to be it)
#   wt-box.sh run <id> <command …>     a command in that copy, in the box's environment (AMD card only);
#                                      $FLY_URL is its server, $W the area, $OUT the area's out/
#   wt-box.sh toolset                  tools/ and packages/ of HEAD as a small new directory; then
#                                      WT_TOOLS=<its id> wt-box.sh run <id> …   runs from it against <id>'s server
#   wt-box.sh fetch <name> [as]        out/<name> to .local/evidence/r20/<name or as> here (never over a folder that
#                                      exists, never a run that has not finished)
#   wt-box.sh status                   trees, servers, slots, disk
#
# The old work area (work/18-flight: the outputs of 2026-12-09) is read and never written.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BOX="${TW_BOX:-box}"
# The area: relative to the box's home, or (WT_AREA=/dev/shm/…, since 2026-12-22) an absolute path. On 2026-12-22 the
# box's disk had 1.2 GiB free and the harness rightly refuses a game run under 8: a copy, its runs and the browser's
# scratch are then put in memory-backed storage (they use no disk and are gone at a restart; fetch what is to be kept),
# with the node_modules of a copy already installed in the standing area (read, never written).
STANDING="tidewater-store/work/18-flight-r20"
AREA="${WT_AREA:-$STANDING}"
case "$AREA" in /*) WPATH="$AREA"; VOLUME="$AREA" ;; *) WPATH="\$HOME/$AREA"; VOLUME="\$HOME/tidewater-store" ;; esac
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 "$BOX")

read -r -d '' ENVIRONMENT <<EOF || true
set -uo pipefail
export PATH="\$(ls -d \$HOME/.nvm/versions/node/v22*/bin | tail -1):\$PATH"
W="$WPATH"
STANDING="\$HOME/$STANDING"
OUT="\$W/out"
export TIDEWATER_COORDINATION="\$HOME/tidewater-store/work/COORDINATION"   # the play slots of every session playing on the box
mkdir -p "\$W"
export TW_MAC_VOLUME="$VOLUME"                                # the storage the harness's limits are read against: where this area is
export PLAYTEST_CHANNEL=chrome
export PLAYTEST_CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface"
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/radeon_icd.x86_64.json       # the AMD card only
export VK_DRIVER_FILES=\$VK_ICD_FILENAMES
export CUDA_VISIBLE_DEVICES=
export FLY_MIRROR=1                                                          # the picture: see fly-mirror.mjs
[ -d "\$HOME/Dev/posepuppet/public/mediapipe-wasm" ] && export POSEPUPPET_PUBLIC="\$HOME/Dev/posepuppet/public"   # read only
mkdir -p "\$W/trees" "\$W/toolsets" "\$W/servers" "\$W/out" "\$W/tmp" "\$TIDEWATER_COORDINATION/locks"
EOF
box() { "${SSH[@]}" "bash -s" <<EOF
$ENVIRONMENT
$1
EOF
}

cmd="${1:-}"; shift || true
case "$cmd" in
  tree)
    label="${1:?usage: wt-box.sh tree <label> [ref …]}"; shift
    cd "$ROOT"
    at="${WT_AT:-HEAD}"
    if [ "$at" = HEAD ] && [ -n "$(git status --short)" ]; then echo "commit first: a copy is made from a commit ($(git status --short | wc -l | tr -d ' ') files are not committed)" >&2; exit 2; fi
    head="$(git rev-parse "$at^{commit}")"; tree="$(git rev-parse "$head^{tree}")"; base="$head"; made="$(git rev-parse --short "$head")"; kept=""
    for ref in "$@"; do
      merged="$(git merge-tree --write-tree --name-only "$base" "$ref")" || true        # exit 1 = conflicts, listed after the tree
      tree="$(printf '%s\n' "$merged" | sed -n 1p)"
      conflicts="$(printf '%s\n' "$merged" | sed -n '2,/^$/p' | sed '/^$/d')"
      git cat-file -e "$tree^{tree}" || { echo "no merged tree with $ref: $merged" >&2; exit 1; }
      if [ -n "$conflicts" ]; then
        # a file both sides changed: this branch's version (in a throwaway index file, never the worktree's)
        idx="$(mktemp -d -t wt-box)/index"; GIT_INDEX_FILE="$idx" git read-tree "$tree"
        for f in $conflicts; do GIT_INDEX_FILE="$idx" git update-index --add --cacheinfo "$(git ls-tree "$head" -- "$f" | awk '{print $1","$3}'),$f"; done
        tree="$(GIT_INDEX_FILE="$idx" git write-tree)"; kept="$kept $conflicts"
      fi
      base="$(git commit-tree "$tree" -p "$base" -p "$(git rev-parse "$ref")" -m "trial: $made + $ref (wt-box.sh; on no branch)")"
      made="$made + $ref $(git rev-parse --short "$ref")"
    done
    id="$label-$(git rev-parse --short "$head")-$(date +%H%M%S)"
    "${SSH[@]}" "mkdir -p $AREA/trees && mkdir $AREA/trees/$id"                          # fails if it exists: never over a copy
    git archive "$tree" | "${SSH[@]}" "tar -x -C $AREA/trees/$id"
    printf '{ "id": "%s", "made": "%s", "head": "%s", "tree": "%s", "keptFromThisBranch": "%s", "at": "%s" }\n' "$id" "$made" "$head" "$tree" "${kept# }" "$(date -u +%FT%TZ)" \
      | "${SSH[@]}" "tee $AREA/trees/$id/apps/tidewater-dolphin/public/wt-build.json > $AREA/trees/$id.json"
    box '
cd "$W/trees/'"$id"'"
want="$(cat package-lock.json apps/tidewater-dolphin/package-lock.json 2>/dev/null | sha1sum | cut -c1-12)"
depsAt=""; for b in "$W" "$STANDING"; do [ -z "$depsAt" ] && [ -f "$b/deps-$want.path" ] && [ -d "$(cat "$b/deps-$want.path")/node_modules" ] && depsAt="$b/deps-$want.path"; done
if [ -n "$depsAt" ]; then
  d="$(cat "$depsAt")"; ln -s "$d/node_modules" node_modules; ln -s "$d/apps/tidewater-dolphin/node_modules" apps/tidewater-dolphin/node_modules
  echo "node_modules: those of $(basename "$d") (the same lock files, $want)"
else
  nice -n 19 npm ci > "$W/trees/'"$id"'.npm-ci.log" 2>&1 && (cd apps/tidewater-dolphin && nice -n 19 npm ci >> "$W/trees/'"$id"'.npm-ci.log" 2>&1) \
    && { [ -f "$W/deps-$want.path" ] || pwd > "$W/deps-$want.path"; echo "installed (lock files $want)"; } || { echo "npm ci failed: $W/trees/'"$id"'.npm-ci.log"; exit 1; }
fi
echo "'"$id"' · $(du -sh --exclude node_modules . | cut -f1) · '"$made"'"'
    [ -z "$kept" ] || echo "kept from this branch where both sides changed:$kept"
    echo "$id" ;;
  toolset)
    cd "$ROOT"
    [ -z "$(git status --short tools packages)" ] || { echo "commit first: a toolset is made from a commit" >&2; exit 2; }
    ts="tools-$(git rev-parse --short HEAD)-$(date +%H%M%S)"
    "${SSH[@]}" "mkdir -p $AREA/toolsets && mkdir $AREA/toolsets/$ts"
    git archive HEAD tools packages package.json package-lock.json | "${SSH[@]}" "tar -x -C $AREA/toolsets/$ts"
    box '
cd "$W/toolsets/'"$ts"'"
want="$(cat package-lock.json | sha1sum | cut -c1-12)"
d=""; for f in "$W"/deps-*.path "$STANDING"/deps-*.path; do [ -f "$f" ] && [ "$(sha1sum < "$(cat "$f")/package-lock.json" | cut -c1-12)" = "$want" ] && d="$(cat "$f")"; done
[ -n "$d" ] || { echo "no installed copy has this root lock file ($want): make a tree first"; exit 1; }
ln -s "$d/node_modules" node_modules
echo "'"$ts"' · $(du -sh --exclude node_modules . | cut -f1) · node_modules of $(basename "$d")"'
    echo "$ts" ;;
  verify)
    id="${1:?usage: wt-box.sh verify <id>}"
    cd "$ROOT"
    tree="$("${SSH[@]}" "cat $AREA/trees/$id.json" | sed -n 's/.*"tree": "\([0-9a-f]*\)".*/\1/p')"
    git cat-file -e "$tree^{tree}" || { echo "this repository does not have the tree $tree" >&2; exit 1; }
    want="$(mktemp -t wt-box-want)"; have="$(mktemp -t wt-box-have)"
    git -c core.quotepath=off ls-tree -r "$tree" | awk -F'\t' '{split($1,a," "); if (a[2]=="blob" && a[1]!="120000") print a[3] "  " $2}' | LC_ALL=C sort > "$want"
    box 'cd "$W/trees/'"$id"'" && find . -type f -not -path "./node_modules/*" -not -path "./apps/tidewater-dolphin/node_modules/*" -not -path "*/.vite/*" -not -name wt-build.json -print0 | xargs -0 git hash-object --no-filters -- 2>/dev/null | paste - <(find . -type f -not -path "./node_modules/*" -not -path "./apps/tidewater-dolphin/node_modules/*" -not -path "*/.vite/*" -not -name wt-build.json | sed "s|^\./||") | awk "{h=\$1; \$1=\"\"; sub(/^ /,\"\"); print h \"  \" \$0}" | LC_ALL=C sort' > "$have"
    n="$(wc -l < "$want" | tr -d ' ')"
    missing="$(LC_ALL=C comm -23 "$want" "$have")"
    extra="$(LC_ALL=C comm -13 "$want" "$have" | sed 's/^[0-9a-f]*  //')"
    [ -z "$extra" ] || echo "only on the box (not of the tree): $(printf '%s' "$extra" | tr '\n' ' ')"
    if [ -z "$missing" ]; then echo "verified: all $n files of $id are byte for byte the tree $tree"; else echo "DIFFERENT from the tree $tree:"; printf '%s\n' "$missing" | head -20; exit 1; fi ;;
  serve)
    id="${1:?usage: wt-box.sh serve <id> [port]}"; port="${2:-}"
    box '
S="$W/servers/'"$id"'"
if [ -f "$S.pid" ] && kill -0 "$(cat "$S.pid")" 2>/dev/null; then echo "already serving '"$id"' on http://127.0.0.1:$(cat "$S.port")"; exit 0; fi
port="'"$port"'"
if [ -z "$port" ]; then for p in $(seq 5450 5489); do ss -ltn 2>/dev/null | grep -q ":$p " || { port=$p; break; }; done; fi
ss -ltn 2>/dev/null | grep -q ":$port " && { echo "port $port is in use"; exit 1; }
cd "$W/trees/'"$id"'/apps/tidewater-dolphin" || exit 1
log="$S.$(date +%H%M%S).log"
[ -e "$log" ] && { echo "$log exists: wait a second and serve again"; exit 1; }
nohup nice -n 10 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort > "$log" 2>&1 &
echo $! > "$S.pid"; echo "$port" > "$S.port"
for _ in $(seq 1 80); do grep -q "ready in" "$log" 2>/dev/null && break; sleep 0.5; done
grep -q "ready in" "$log" || { echo "the server did not start:"; tail -5 "$log"; exit 1; }
served="$(curl -s "http://127.0.0.1:$port/wt-build.json")"
echo "serving on http://127.0.0.1:$port (pid $(cat "$S.pid"), cwd $(readlink /proc/$(cat "$S.pid")/cwd))"
echo "it answers as: $served"' ;;
  stop)
    id="${1:?usage: wt-box.sh stop <id>}"
    box '
S="$W/servers/'"$id"'"
[ -f "$S.pid" ] || { echo "no server was started for '"$id"'"; exit 0; }
p="$(cat "$S.pid")"
if kill -0 "$p" 2>/dev/null && readlink "/proc/$p/cwd" | grep -q "/trees/'"$id"'/"; then kill "$p" && echo "stopped the server of '"$id"' (pid $p)"; date -u +%FT%TZ >> "$S.stopped"; else echo "pid $p is not that server any more: nothing stopped"; fi' ;;
  run)
    id="${1:?usage: wt-box.sh run <id> <command …>}"; shift
    [ $# -gt 0 ] || { echo "usage: wt-box.sh run <id> <command …>" >&2; exit 2; }
    box '
cd "$W/trees/'"$id"'" || exit 1
[ -z "'"${WT_TOOLS:-}"'" ] || cd "$W/toolsets/'"${WT_TOOLS:-}"'" || exit 1
S="$W/servers/'"$id"'"
[ -f "$S.port" ] && export FLY_URL="http://127.0.0.1:$(cat "$S.port")" TIDEWATER_URL="http://127.0.0.1:$(cat "$S.port")"
# (the throwaway profile of the browser is made under TMPDIR and holds a socket, whose whole path may be 107
# characters: the folder is a short number made from the name of the copy, never the name itself; a copy named
# final-e8cefde-073405 was one character too many and Chrome would not start)
export TMPDIR="$W/tmp/$(printf %s "'"$id"'" | cksum | cut -d" " -f1)"; mkdir -p "$TMPDIR"
export WT_BUILD="'"$id"'"
'"$*" ;;
  fetch)
    name="${1:?usage: wt-box.sh fetch <name> [local name]}"
    dest="$ROOT/.local/evidence/r20/${2:-$name}"
    [ -e "$dest" ] && { echo "$dest exists: not fetched over it (give a second name to keep both)" >&2; exit 1; }
    # (a run that has not written its result is still flying: a fetch then would leave half a folder that is never fetched over)
    "${SSH[@]}" "test -f $AREA/out/$name/result.json" || { echo "out/$name has no result.json yet: not fetched" >&2; exit 1; }
    mkdir -p "$dest"
    rsync -a "$BOX:$AREA/out/$name/" "$dest/"
    echo "$dest" ;;
  status)
    box '
echo "trees:"; for j in "$W"/trees/*.json; do [ -f "$j" ] && sed "s/^/  /" "$j"; done
echo "servers:"; for p in "$W"/servers/*.pid; do [ -f "$p" ] || continue; n="$(basename "$p" .pid)"; if kill -0 "$(cat "$p")" 2>/dev/null; then echo "  $n: http://127.0.0.1:$(cat "$W/servers/$n.port") (pid $(cat "$p"))"; else echo "  $n: stopped"; fi; done
echo "slots held: $(ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | tr "\n" " ")"
echo "this area: $(du -sh "$W" 2>/dev/null | cut -f1) · disk free: $(df -h --output=avail "$HOME" | tail -1 | tr -d " ")"
echo "load: $(cut -d" " -f1-3 /proc/loadavg) · RTX: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader 2>/dev/null)"
ls "$W/out" 2>/dev/null | tail -12' ;;
  *) sed -n '2,25p' "$0"; exit 2 ;;
esac
