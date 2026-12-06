#!/usr/bin/env bash
# dev-server.sh — this worktree's game on its own port (5200 + the worktree's number), 127.0.0.1 only.
#   tools/arcade/dev-server.sh [--port=<n>]        (runs in the foreground; start it in the background yourself)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
ROOT="$(cd "$HERE/../.." && pwd)"
NN="$(basename "$ROOT" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
PORT=$(( 5200 + 10#${NN:-0} ))
for a in "$@"; do case "$a" in --port=*) PORT="${a#--port=}" ;; esac; done
[ -e "$ROOT/apps/tidewater-dolphin/node_modules" ] || { echo "node_modules is not linked in this worktree (tools/arcade/new-worktree.sh does it)" >&2; exit 1; }
cd "$ROOT/apps/tidewater-dolphin"
echo "Tidewater on http://127.0.0.1:$PORT  (worktree $(basename "$ROOT"))"
POSEPUPPET_PUBLIC="$TW_POSE_PUBLIC" exec npx vite --host 127.0.0.1 --port "$PORT" --strictPort
