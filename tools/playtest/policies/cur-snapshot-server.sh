#!/usr/bin/env bash
# cur-snapshot-server.sh — a frozen copy of this worktree's game, served on its own port, so that a
# playtest is not killed by an edit. (A copy of 04 Seaplanes' fly-snapshot-server.sh, which finds its
# worktree from where it lies; kept beside 02's policies because tools/arcade is frozen. First Light
# may want one of them there.)
#
# Why: the dev server (tools/arcade/dev-server.sh) is Vite, which reloads the page whenever a source
# file changes. A harness run lasts four or five minutes; an edit made in that time navigates the
# page away and the run dies with "Execution context was destroyed" (2026-12-06, and very likely
# the November flight that "died at 20 seconds when the browser closed").
#
#   tools/playtest/policies/cur-snapshot-server.sh sync            copy the worktree's source into the snapshot
#   tools/playtest/policies/cur-snapshot-server.sh serve [port]    serve it (foreground; default port 5300 + the worktree's number)
#   tools/playtest/policies/cur-snapshot-server.sh where           print the snapshot folder
#   tools/playtest/policies/cur-snapshot-server.sh remove          delete the snapshot
#
# Then: TIDEWATER_URL=http://127.0.0.1:5302 node tools/playtest/play.mjs tidewater --policy=… --inject
# Run `sync` between playtests, never during one. The snapshot is a copy-on-write clone (a few MB of
# real disk) in ~/.local/state/posepuppet/snapshots/<worktree>, outside the worktree, bound to 127.0.0.1.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
NAME="$(basename "$ROOT")"
NN="$(printf '%s' "$NAME" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
SNAP="${TW_SNAPSHOT_DIR:-$HOME/.local/state/posepuppet/snapshots/$NAME}"
POSE_PUBLIC="${TW_POSE_PUBLIC:-/Users/lekan/Dev/posepuppet/public}"
cmd="${1:-}"
case "$cmd" in
  where) echo "$SNAP" ;;
  remove)
    case "$SNAP" in */.local/state/posepuppet/snapshots/*) rm -rf "$SNAP"; echo "removed $SNAP" ;; *) echo "refusing to remove $SNAP" >&2; exit 1 ;; esac ;;
  sync)
    mkdir -p "$SNAP/apps"
    if [ ! -d "$SNAP/apps/tidewater-dolphin" ]; then
      # first time: clone the two trees the app is built from (copy-on-write: no real disk until a file changes)
      cp -cRp "$ROOT/packages" "$SNAP/packages"
      mkdir -p "$SNAP/apps/tidewater-dolphin"
      for d in src public vendor; do cp -cRp "$ROOT/apps/tidewater-dolphin/$d" "$SNAP/apps/tidewater-dolphin/$d"; done
      ln -s "$(readlink "$ROOT/node_modules")" "$SNAP/node_modules"
      ln -s "$(readlink "$ROOT/apps/tidewater-dolphin/node_modules")" "$SNAP/apps/tidewater-dolphin/node_modules"
    fi
    for f in package.json package-lock.json tsconfig.json tsconfig.base.json; do [ -f "$ROOT/$f" ] && cp -c "$ROOT/$f" "$SNAP/$f"; done
    for f in index.html vite.config.js package.json tsconfig.json; do cp -c "$ROOT/apps/tidewater-dolphin/$f" "$SNAP/apps/tidewater-dolphin/$f"; done
    # the source that changes: only what differs is rewritten, so a running server sees one reload at most
    rsync -a --delete --exclude node_modules "$ROOT/packages/" "$SNAP/packages/"
    rsync -a --delete "$ROOT/apps/tidewater-dolphin/src/" "$SNAP/apps/tidewater-dolphin/src/"
    rsync -a --delete "$ROOT/apps/tidewater-dolphin/public/" "$SNAP/apps/tidewater-dolphin/public/"
    git -C "$ROOT" rev-parse --short HEAD > "$SNAP/SNAPSHOT_OF"
    git -C "$ROOT" status --short | wc -l | tr -d ' ' >> "$SNAP/SNAPSHOT_OF"
    echo "snapshot of $NAME at $(head -1 "$SNAP/SNAPSHOT_OF") (+$(tail -1 "$SNAP/SNAPSHOT_OF") uncommitted files) in $SNAP" ;;
  serve)
    PORT="${2:-$(( 5300 + 10#${NN:-0} ))}"
    [ -d "$SNAP/apps/tidewater-dolphin" ] || { echo "no snapshot yet: run '$0 sync' first" >&2; exit 1; }
    cd "$SNAP/apps/tidewater-dolphin"
    echo "Tidewater snapshot of $NAME on http://127.0.0.1:$PORT"
    POSEPUPPET_PUBLIC="$POSE_PUBLIC" exec npx vite --host 127.0.0.1 --port "$PORT" --strictPort ;;
  *) sed -n '2,20p' "$0"; exit 2 ;;
esac
