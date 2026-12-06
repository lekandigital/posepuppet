#!/usr/bin/env bash
# new-worktree.sh — make a prompt's branch and worktree, ready to run.
#
#   tools/arcade/new-worktree.sh <nn> <name> [--from=<tag or commit>] [--source=<checkout to clone>]
#   e.g. tools/arcade/new-worktree.sh 01 verb     → branch game/01-verb in ~/Dev/tidewater-game/01-verb, port 5201
#
# The worktree is made as a copy-on-write clone of a clean checkout that sits at the same commit
# (Keel's, by default), so it costs almost no disk until files change. If no such checkout is clean,
# it is an ordinary checkout (about 260 MB). node_modules is linked, never installed; the worktree
# gets its own Vite cache (apps/tidewater-dolphin/.vite). Nothing is pushed.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
die() { printf 'new-worktree.sh: %s\n' "$*" >&2; exit 1; }

NN="" NAME="" FROM="$TW_KEEL_TAG" SOURCE=""
for a in "$@"; do
  case "$a" in
    --from=*) FROM="${a#--from=}" ;;
    --source=*) SOURCE="${a#--source=}" ;;
    -*) die "unknown option $a" ;;
    *) if [ -z "$NN" ]; then NN="$a"; elif [ -z "$NAME" ]; then NAME="$a"; else die "too many arguments"; fi ;;
  esac
done
[[ "$NN" =~ ^[0-9][0-9]$ ]] && [[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "usage: new-worktree.sh <nn> <name> [--from=<ref>]   (nn = two digits, name = lowercase letters, digits, dashes)"
BR="game/$NN-$NAME"
DIR="$TW_GAME_ROOT/$NN-$NAME"
PORT=$(( 5200 + 10#$NN ))
GIT=(git -C "$TW_MAIN_REPO")

"${GIT[@]}" rev-parse --verify --quiet "$FROM^{commit}" >/dev/null || die "'$FROM' is not a commit here. Has prompt 00 Keel tagged $TW_KEEL_TAG yet?"
[ ! -e "$DIR" ] || die "$DIR already exists"
"${GIT[@]}" show-ref --verify --quiet "refs/heads/$BR" && die "branch $BR already exists (git worktree add $DIR $BR, if you mean to continue it)"
"$HERE/store.sh" preflight run --local >/dev/null || die "the Mac is under its disk limit for game runs: $("$HERE/store.sh" preflight run --local 2>&1 | tail -1)"
WANT="$("${GIT[@]}" rev-parse "$FROM^{commit}")"
free_kb() { df -k "$TW_MAC_VOLUME" | awk 'NR == 2 { print $4 }'; }
BEFORE=$(free_kb)

# a clean checkout at the same commit to clone from
if [ -z "$SOURCE" ]; then
  while IFS= read -r wt; do
    [ -d "$wt" ] || continue
    [ "$(git -C "$wt" rev-parse HEAD 2>/dev/null)" = "$WANT" ] || continue
    [ -z "$(git -C "$wt" status --porcelain 2>/dev/null)" ] || continue
    SOURCE="$wt"; break
  done < <("${GIT[@]}" worktree list --porcelain | sed -n 's/^worktree //p' | grep "^$TW_GAME_ROOT/" || true)
fi

HOW="an ordinary checkout"
if [ -n "$SOURCE" ] && [ "$(git -C "$SOURCE" rev-parse HEAD)" = "$WANT" ] && [ -z "$(git -C "$SOURCE" status --porcelain)" ]; then
  "${GIT[@]}" worktree add --quiet --no-checkout -b "$BR" "$DIR" "$FROM"
  git -C "$SOURCE" ls-files -z | node "$HERE/lib/clone-tree.mjs" "$SOURCE" "$DIR" >/dev/null
  git -C "$DIR" read-tree HEAD
  git -C "$DIR" update-index -q --refresh || true
  if [ -n "$(git -C "$DIR" status --porcelain)" ]; then
    # the clone did not come out identical to the commit: fill in from git itself
    git -C "$DIR" checkout --quiet -- .
  fi
  HOW="a copy-on-write clone of $SOURCE"
else
  "${GIT[@]}" worktree add --quiet -b "$BR" "$DIR" "$FROM"
fi
ln -s "$TW_MAIN_REPO/node_modules" "$DIR/node_modules"
ln -s "$TW_MAIN_REPO/apps/tidewater-dolphin/node_modules" "$DIR/apps/tidewater-dolphin/node_modules"
[ -z "$(git -C "$DIR" status --porcelain)" ] || die "the new worktree is not clean; look at: git -C $DIR status"
AFTER=$(free_kb)

cat <<MSG
worktree   $DIR
branch     $BR  (from $FROM, $(git -C "$DIR" rev-parse --short HEAD))
made as    $HOW · disk used: $(( (BEFORE - AFTER) / 1024 )) MB
port       $PORT (127.0.0.1 only)
dev server cd $DIR && tools/arcade/dev-server.sh
           (= cd apps/tidewater-dolphin && POSEPUPPET_PUBLIC=$TW_POSE_PUBLIC npx vite --host 127.0.0.1 --port $PORT --strictPort)
checks     tools/arcade/check.sh            play: TIDEWATER_URL=http://127.0.0.1:$PORT node tools/playtest/play.mjs tidewater --policy=<name> --inject
read first docs/arcade/CONTRACT.md, then $TW_GAME_ROOT/COORDINATION/README.md
MSG
