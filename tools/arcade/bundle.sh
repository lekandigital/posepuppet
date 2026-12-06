#!/usr/bin/env bash
# bundle.sh — back up this worktree's branch as a git bundle.
#
#   tools/arcade/bundle.sh [--no-store]
#
# Writes an incremental bundle of the current game/* branch (everything since the newest baseline
# tag it descends from), verifies it, keeps the latest per branch on the Mac in
# ~/.local/state/posepuppet/bundles/, and copies every bundle to the store's bundles/ on the box
# (the history lives there). A copy on Lekan's own box is a backup, not a push: nothing here goes to
# GitHub. If the box cannot be reached the bundle stays on the Mac and is sent by the next run.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
die() { printf 'bundle.sh: %s\n' "$*" >&2; exit 1; }
STORE=1; for a in "$@"; do case "$a" in --no-store) STORE=0 ;; *) die "unknown argument $a" ;; esac; done

ROOT="$(git -C "$HERE" rev-parse --show-toplevel)"
BR="$(git -C "$ROOT" rev-parse --abbrev-ref HEAD)"
[[ "$BR" == game/* ]] || die "this is branch '$BR'; bundles are made for game/* branches"
HEAD_C="$(git -C "$ROOT" rev-parse HEAD)"
[ -z "$(git -C "$ROOT" status --porcelain)" ] || echo "note: uncommitted changes are NOT in the bundle (commit first to back them up)"

# the newest baseline this branch descends from (and is not itself): the bundle holds what came after it
BASE=""
for ref in game-second-light game-first-light "$TW_KEEL_TAG" "$TW_BASE_COMMIT"; do
  c="$(git -C "$ROOT" rev-parse --verify --quiet "$ref^{commit}" || true)"
  [ -n "$c" ] && [ "$c" != "$HEAD_C" ] && git -C "$ROOT" merge-base --is-ancestor "$c" "$HEAD_C" && { BASE="$ref"; break; }
done
[ -n "$BASE" ] || die "nothing to bundle: $BR has no commits after a baseline"
# tags that point into the range travel with it
TAGS=()
while IFS= read -r t; do [ -n "$t" ] && TAGS+=("$t"); done < <(git -C "$ROOT" tag --list 'game-*' --merged "$HEAD_C" --no-merged "$BASE" 2>/dev/null || true)

mkdir -p "$TW_BUNDLE_DIR"
SAFE="${BR//\//-}"
FILE="$TW_BUNDLE_DIR/tidewater-$SAFE-$(date -u +%Y%m%dT%H%M%SZ)-$(git -C "$ROOT" rev-parse --short HEAD).bundle"
git -C "$ROOT" bundle create "$FILE" "$BASE..$BR" ${TAGS[@]+"${TAGS[@]}"} 2>/dev/null
git -C "$ROOT" bundle verify "$FILE" >/dev/null 2>&1 || die "the bundle did not verify: $FILE"
echo "bundle   $FILE ($(du -h "$FILE" | cut -f1 | tr -d ' '))"
echo "holds    $BASE..$BR ($(git -C "$ROOT" rev-list --count "$BASE..$BR") commits)${TAGS[*]:+, tags ${TAGS[*]}} · needs $BASE to apply"

OWNER="$(printf '%s' "$BR" | sed 's#^game/##')"
SENT=1
if [ "$STORE" = 1 ]; then
  # every local bundle of this branch goes to the store (earlier ones that never got there included)
  for f in "$TW_BUNDLE_DIR"/tidewater-"$SAFE"-*.bundle; do
    set +e; out="$("$HERE/store.sh" push "$f" bundles --owner="$OWNER" 2>&1)"; rc=$?; set -e
    if [ $rc -ne 0 ]; then SENT=0; echo "store    NOT copied ($(printf '%s' "$out" | tail -1))"; break; fi
  done
  [ "$SENT" = 1 ] && echo "store    copied and verified: $TW_BOX_HOST:~/$TW_STORE_DIR/bundles/"
else
  SENT=0; echo "store    skipped (--no-store)"
fi
# on the Mac only the latest of this branch is kept, and only once the others are safely in the store
if [ "$SENT" = 1 ]; then
  for f in "$TW_BUNDLE_DIR"/tidewater-"$SAFE"-*.bundle; do [ "$f" = "$FILE" ] || rm -f "$f"; done
else
  echo "local    earlier bundles of this branch are kept until the store has them"
fi
