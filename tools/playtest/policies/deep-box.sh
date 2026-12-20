#!/usr/bin/env bash
# deep-box.sh — Tidewater 19's plays on the box, driven from the Mac. It is 05 Bird's bird-box.sh of
# 2026-12-20 (game/05-bird 0a9c9f4) with this prompt's own names: its own work area, its own build
# marker, its own ports. The rule it keeps: NOTHING ON THE BOX IS DELETED OR OVERWRITTEN. There is no
# rm in this file; it stops only a server it started, by its id, after checking that the process is it.
#
# Every copy of the source put on the box is a NEW directory made from a COMMIT (git archive), never
# edited afterwards, so what is served is what was committed (verify checks it file by file, and a
# served copy says which one it is at /deep-build.json: nothing depends on a sync marker):
#
#   deep-box.sh tree <label> [ref …]   HEAD (or HEAD merged with each ref in turn by git merge-tree: nothing is
#                                      merged or committed to a branch) unpacked into a new directory
#                                      work/19-underwater-r20/trees/<label>-<sha>-<time>/ ; prints that id
#   deep-box.sh verify <id>            every file of the copy against the blobs of the tree it was made from
#   deep-box.sh serve <id> [port]      the game from that copy on 127.0.0.1, on a free port (5450 upward)
#   deep-box.sh stop <id>              stop that server (its own process id, checked to be it)
#   deep-box.sh run <id> <command …>   a command in that copy, in the box's environment (AMD card only)
#   deep-box.sh toolset [ref …]        tools/ and packages/ of HEAD (merged with each ref) as a small new directory; then
#                                      DEEP_TOOLS=<its id> deep-box.sh run <id> …   runs from it against <id>'s server
#   deep-box.sh fetch <name>           out/<name> to .local/evidence/r20/<name> here (never over a folder that exists;
#                                      samples.json, player.json and videos stay on the box)
#   deep-box.sh status                 trees, servers, slots, disk
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BOX="${TW_BOX:-box}"
AREA="tidewater-store/work/19-underwater-r20"        # relative to the box's home
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 "$BOX")

read -r -d '' ENVIRONMENT <<EOF || true
set -uo pipefail
export PATH="\$(ls -d \$HOME/.nvm/versions/node/v22*/bin | tail -1):\$PATH"
W="\$HOME/$AREA"
export TIDEWATER_COORDINATION="\$HOME/tidewater-store/work/COORDINATION"   # the play slots of every session playing on the box
export TW_MAC_VOLUME="\$HOME/tidewater-store"
export PLAYTEST_CHANNEL=chrome
export PLAYTEST_CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface"
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/radeon_icd.x86_64.json       # the AMD card only
export VK_DRIVER_FILES=\$VK_ICD_FILENAMES
export CUDA_VISIBLE_DEVICES=
export FLY_MIRROR=1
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
    label="${1:?usage: deep-box.sh tree <label> [ref …]}"; shift
    cd "$ROOT"
    [ -z "$(git status --short)" ] || { echo "commit first: a copy is made from a commit ($(git status --short | wc -l | tr -d ' ') files are not committed)" >&2; exit 2; }
    head="$(git rev-parse HEAD)"; tree="$(git rev-parse 'HEAD^{tree}')"; base="$head"; made="HEAD $(git rev-parse --short HEAD)"; kept=""
    for ref in "$@"; do
      merged="$(git merge-tree --write-tree --name-only "$base" "$ref")" || true        # exit 1 = conflicts, listed after the tree
      tree="$(printf '%s\n' "$merged" | sed -n 1p)"
      conflicts="$(printf '%s\n' "$merged" | sed -n '2,/^$/p' | sed '/^$/d')"
      git cat-file -e "$tree^{tree}" || { echo "no merged tree with $ref: $merged" >&2; exit 1; }
      if [ -n "$conflicts" ]; then
        # a file both sides changed: this branch's version (index edited in a throwaway index file, never the worktree's)
        idx="$(mktemp -d -t deep-box)/index"; GIT_INDEX_FILE="$idx" git read-tree "$tree"
        for f in $conflicts; do GIT_INDEX_FILE="$idx" git update-index --add --cacheinfo "$(git ls-tree "$head" -- "$f" | awk '{print $1","$3}'),$f"; done
        tree="$(GIT_INDEX_FILE="$idx" git write-tree)"; kept="$kept $conflicts"
      fi
      base="$(git commit-tree "$tree" -p "$base" -p "$(git rev-parse "$ref")" -m "trial: $made + $ref (deep-box.sh; on no branch)")"
      made="$made + $ref $(git rev-parse --short "$ref")"
    done
    id="$label-$(git rev-parse --short HEAD)-$(date +%H%M%S)"
    "${SSH[@]}" "mkdir -p $AREA/trees && mkdir $AREA/trees/$id"                          # fails if it exists: never over a copy
    git archive "$tree" | "${SSH[@]}" "tar -x -C $AREA/trees/$id"
    printf '{ "id": "%s", "made": "%s", "head": "%s", "tree": "%s", "keptFromThisBranch": "%s", "at": "%s" }\n' "$id" "$made" "$head" "$tree" "${kept# }" "$(date -u +%FT%TZ)" \
      | "${SSH[@]}" "tee $AREA/trees/$id/apps/tidewater-dolphin/public/deep-build.json > $AREA/trees/$id.json"
    box '
cd "$W/trees/'"$id"'"
want="$(cat package-lock.json apps/tidewater-dolphin/package-lock.json 2>/dev/null | sha1sum | cut -c1-12)"
if [ -f "$W/deps-$want.path" ] && [ -d "$(cat "$W/deps-$want.path")/node_modules" ]; then
  d="$(cat "$W/deps-$want.path")"; ln -s "$d/node_modules" node_modules; ln -s "$d/apps/tidewater-dolphin/node_modules" apps/tidewater-dolphin/node_modules
  echo "node_modules: those of $(basename "$d") (the same lock files, $want)"
else
  nice -n 19 npm ci > "$W/trees/'"$id"'.npm-ci.log" 2>&1 && (cd apps/tidewater-dolphin && nice -n 19 npm ci >> "$W/trees/'"$id"'.npm-ci.log" 2>&1) \
    && { [ -f "$W/deps-$want.path" ] || pwd > "$W/deps-$want.path"; echo "installed (lock files $want)"; } || { echo "npm ci failed: $W/trees/'"$id"'.npm-ci.log"; exit 1; }
fi
echo "'"$id"' · $(du -sh --exclude node_modules . | cut -f1) · '"$made"'"'
    [ -z "$kept" ] || echo "kept from this branch where both sides changed:$kept"
    echo "$id" ;;
  toolset)
    # the harness, the policies and the packages they read, from HEAD (merged with each ref given, as `tree` merges:
    # `toolset game/09-lab` has 09's harness, which presses the keys), as a small new directory (a few MB): a changed
    # policy does not need a new copy of the whole game. Used with: DEEP_TOOLS=<toolset id> deep-box.sh run <tree id> …
    cd "$ROOT"
    [ -z "$(git status --short tools packages)" ] || { echo "commit first: a toolset is made from a commit" >&2; exit 2; }
    tree="$(git rev-parse 'HEAD^{tree}')"; base="$(git rev-parse HEAD)"; made="HEAD $(git rev-parse --short HEAD)"
    for ref in "$@"; do
      merged="$(git merge-tree --write-tree --name-only "$base" "$ref")" || { echo "the merge with $ref has conflicts: make a tree instead" >&2; exit 1; }
      tree="$(printf '%s\n' "$merged" | sed -n 1p)"
      base="$(git commit-tree "$tree" -p "$base" -p "$(git rev-parse "$ref")" -m "trial: $made + $ref (deep-box.sh toolset; on no branch)")"
      made="$made + $ref $(git rev-parse --short "$ref")"
    done
    ts="tools-$(git rev-parse --short HEAD)-$(date +%H%M%S)"
    "${SSH[@]}" "mkdir -p $AREA/toolsets && mkdir $AREA/toolsets/$ts"
    git archive "$tree" tools packages package.json package-lock.json | "${SSH[@]}" "tar -x -C $AREA/toolsets/$ts"
    printf '{ "id": "%s", "made": "%s", "tree": "%s", "at": "%s" }\n' "$ts" "$made" "$tree" "$(date -u +%FT%TZ)" | "${SSH[@]}" "cat > $AREA/toolsets/$ts.json"
    box '
cd "$W/toolsets/'"$ts"'"
want="$(cat package-lock.json | sha1sum | cut -c1-12)"
d=""; for f in "$W"/deps-*.path; do [ -f "$f" ] && [ "$(sha1sum < "$(cat "$f")/package-lock.json" | cut -c1-12)" = "$want" ] && d="$(cat "$f")"; done
[ -n "$d" ] || { echo "no installed copy has this root lock file ($want): make a tree first"; exit 1; }
ln -s "$d/node_modules" node_modules
echo "'"$ts"' · $(du -sh --exclude node_modules . | cut -f1) · '"$made"' · node_modules of $(basename "$d")"'
    echo "$ts" ;;
  verify)
    id="${1:?usage: deep-box.sh verify <id>}"
    cd "$ROOT"
    tree="$("${SSH[@]}" "cat $AREA/trees/$id.json" | sed -n 's/.*"tree": "\([0-9a-f]*\)".*/\1/p')"
    git cat-file -e "$tree^{tree}" || { echo "this repository does not have the tree $tree" >&2; exit 1; }
    git -c core.quotepath=off ls-tree -r "$tree" | awk -F'\t' '{split($1,a," "); if (a[2]=="blob" && a[1]!="120000") print a[3] "  " $2}' | LC_ALL=C sort > "${TMPDIR:-/tmp}/deep-box-want.$$"
    box 'cd "$W/trees/'"$id"'" && find . -type f -not -path "./node_modules/*" -not -path "./apps/tidewater-dolphin/node_modules/*" -not -path "*/.vite/*" -not -name deep-build.json -print0 | xargs -0 git hash-object --no-filters -- 2>/dev/null | paste - <(find . -type f -not -path "./node_modules/*" -not -path "./apps/tidewater-dolphin/node_modules/*" -not -path "*/.vite/*" -not -name deep-build.json | sed "s|^\./||") | awk "{h=\$1; \$1=\"\"; sub(/^ /,\"\"); print h \"  \" \$0}" | LC_ALL=C sort' > "${TMPDIR:-/tmp}/deep-box-have.$$"
    n="$(wc -l < "${TMPDIR:-/tmp}/deep-box-want.$$" | tr -d ' ')"
    # every file of the tree must be there and the same; a file that is only on the box (an install's marker, a cache) is named
    missing="$(LC_ALL=C comm -23 "${TMPDIR:-/tmp}/deep-box-want.$$" "${TMPDIR:-/tmp}/deep-box-have.$$")"
    extra="$(LC_ALL=C comm -13 "${TMPDIR:-/tmp}/deep-box-want.$$" "${TMPDIR:-/tmp}/deep-box-have.$$" | sed 's/^[0-9a-f]*  //')"
    [ -z "$extra" ] || echo "only on the box (not of the tree): $(printf '%s' "$extra" | tr '\n' ' ')"
    if [ -z "$missing" ]; then echo "verified: all $n files of $id are byte for byte the tree $tree"; else echo "DIFFERENT from the tree $tree:"; printf '%s\n' "$missing" | head -20; exit 1; fi ;;
  serve)
    id="${1:?usage: deep-box.sh serve <id> [port]}"; port="${2:-}"
    box '
S="$W/servers/'"$id"'"
if [ -f "$S.pid" ] && kill -0 "$(cat "$S.pid")" 2>/dev/null; then echo "already serving '"$id"' on http://127.0.0.1:$(cat "$S.port")"; exit 0; fi
port="'"$port"'"
if [ -z "$port" ]; then for p in $(seq 5450 5479); do ss -ltn 2>/dev/null | grep -q ":$p " || { port=$p; break; }; done; fi
ss -ltn 2>/dev/null | grep -q ":$port " && { echo "port $port is in use"; exit 1; }
cd "$W/trees/'"$id"'/apps/tidewater-dolphin" || exit 1
log="$S.$(date +%H%M%S).log"
nohup nice -n 10 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort > "$log" 2>&1 &
echo $! > "$S.pid"; echo "$port" > "$S.port"
for _ in $(seq 1 80); do grep -q "ready in" "$log" 2>/dev/null && break; sleep 0.5; done
grep -q "ready in" "$log" || { echo "the server did not start:"; tail -5 "$log"; exit 1; }
served="$(curl -s "http://127.0.0.1:$port/deep-build.json")"
echo "serving on http://127.0.0.1:$port (pid $(cat "$S.pid"), cwd $(readlink /proc/$(cat "$S.pid")/cwd))"
echo "it answers as: $served"' ;;
  stop)
    id="${1:?usage: deep-box.sh stop <id>}"
    box '
S="$W/servers/'"$id"'"
[ -f "$S.pid" ] || { echo "no server was started for '"$id"'"; exit 0; }
p="$(cat "$S.pid")"
if kill -0 "$p" 2>/dev/null && readlink "/proc/$p/cwd" | grep -q "/trees/'"$id"'/"; then kill "$p" && echo "stopped the server of '"$id"' (pid $p)"; date -u +%FT%TZ >> "$S.stopped"; else echo "pid $p is not that server any more: nothing stopped"; fi' ;;
  run)
    id="${1:?usage: deep-box.sh run <id> <command …>}"; shift
    [ $# -gt 0 ] || { echo "usage: deep-box.sh run <id> <command …>" >&2; exit 2; }
    box '
cd "$W/trees/'"$id"'" || exit 1
[ -z "'"${DEEP_TOOLS:-}"'" ] || cd "$W/toolsets/'"${DEEP_TOOLS:-}"'" || exit 1
S="$W/servers/'"$id"'"
[ -f "$S.port" ] && export FLY_URL="http://127.0.0.1:$(cat "$S.port")" TIDEWATER_URL="http://127.0.0.1:$(cat "$S.port")"
export TMPDIR="$W/tmp"   # (one short folder for every run: Chrome keeps a socket in its profile there, and a socket path may be 108 characters at most)
export DEEP_BUILD="'"$id"'"
'"$*" ;;
  fetch)
    name="${1:?usage: deep-box.sh fetch <name>}"
    dest="$ROOT/.local/evidence/r20/$name"
    [ -e "$dest" ] && { echo "$dest exists: not fetched over it" >&2; exit 1; }
    mkdir -p "$dest"
    rsync -a --exclude samples.json --exclude player.json --exclude '*.mp4' "$BOX:$AREA/out/$name/" "$dest/"
    echo "$dest" ;;
  status)
    box '
echo "trees:"; for j in "$W"/trees/*.json; do [ -f "$j" ] && sed "s/^/  /" "$j"; done
echo "servers:"; for p in "$W"/servers/*.pid; do [ -f "$p" ] || continue; n="$(basename "$p" .pid)"; if kill -0 "$(cat "$p")" 2>/dev/null; then echo "  $n: http://127.0.0.1:$(cat "$W/servers/$n.port") (pid $(cat "$p"))"; else echo "  $n: stopped"; fi; done
echo "slots held: $(ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | tr "\n" " ")"
echo "this area: $(du -sh "$W" 2>/dev/null | cut -f1) · disk free: $(df -h --output=avail "$HOME" | tail -1 | tr -d " ")"
echo "load: $(cut -d" " -f1-3 /proc/loadavg) · RTX: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader 2>/dev/null)"
ls "$W/out" 2>/dev/null | tail -8' ;;
  *) sed -n '2,22p' "$0"; exit 2 ;;
esac
