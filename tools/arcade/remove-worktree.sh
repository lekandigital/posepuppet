#!/usr/bin/env bash
# remove-worktree.sh — take a worktree made by new-worktree.sh away again.
#
#   tools/arcade/remove-worktree.sh <nn>-<name> [--delete-branch] [--discard-output]
#
# Refuses when the worktree has uncommitted changes or untracked files. Removes only what the tools
# made (the node_modules links, the Vite cache, the harness build); harness output in .local/ is
# deleted only with --discard-output. --delete-branch deletes the branch only when it holds no
# commits of its own (its tip is on another branch or under a tag). Run it from another worktree.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
die() { printf 'remove-worktree.sh: %s\n' "$*" >&2; exit 1; }
ID="" DELBR=0 DISCARD=0
for a in "$@"; do case "$a" in --delete-branch) DELBR=1 ;; --discard-output) DISCARD=1 ;; -*) die "unknown option $a" ;; *) ID="$a" ;; esac; done
[[ "$ID" =~ ^[0-9][0-9]-[a-z0-9][a-z0-9-]*$ ]] || die "usage: remove-worktree.sh <nn>-<name> [--delete-branch] [--discard-output]"
DIR="$TW_GAME_ROOT/$ID"; BR="game/$ID"
[ -d "$DIR" ] || die "$DIR does not exist"
[ "$(pwd -P)" != "$(cd "$DIR" && pwd -P)" ] || die "run this from another worktree"
git -C "$TW_MAIN_REPO" worktree list --porcelain | grep -qx "worktree $DIR" || die "$DIR is not a worktree of $TW_MAIN_REPO"
[ -z "$(git -C "$DIR" status --porcelain)" ] || die "$DIR has uncommitted changes or untracked files. Commit them (and run tools/arcade/bundle.sh) first."
if [ -d "$DIR/.local" ] && [ -n "$(find "$DIR/.local" -type f | head -1)" ]; then
  [ "$DISCARD" = 1 ] || die "$DIR/.local holds harness output ($(du -sh "$DIR/.local" | cut -f1)). Push what you want kept to the store, then pass --discard-output."
  rm -rf "$DIR/.local"
fi
rm -f "$DIR/node_modules" "$DIR/apps/tidewater-dolphin/node_modules"
rm -rf "$DIR/apps/tidewater-dolphin/.vite" "$DIR/tools/playtest/.build"
git -C "$TW_MAIN_REPO" worktree remove "$DIR"
echo "removed worktree $DIR"
if [ "$DELBR" = 1 ]; then
  # only a branch with nothing of its own: its tip must be reachable from another branch or a tag
  TIP="$(git -C "$TW_MAIN_REPO" rev-parse "$BR")"
  ELSEWHERE="$(git -C "$TW_MAIN_REPO" for-each-ref --contains "$TIP" --format='%(refname)' refs/heads refs/tags | grep -v "^refs/heads/$BR\$" | head -1 || true)"
  if [ -n "$ELSEWHERE" ]; then
    git -C "$TW_MAIN_REPO" branch -D "$BR" >/dev/null && echo "deleted branch $BR (its commits are all in ${ELSEWHERE#refs/*/})"
  else
    echo "branch $BR kept: it has commits of its own (bundle them: tools/arcade/bundle.sh)"
  fi
fi
