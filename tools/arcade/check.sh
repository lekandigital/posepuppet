#!/usr/bin/env bash
# check.sh — every check that needs no GPU, in one go. Run it before each commit.
#
#   tools/arcade/check.sh             the mechanical checks (about a minute)
#   tools/arcade/check.sh --play      then the body policies (tour, Breach, both rowing boats, the kernel seams) against this worktree's dev server
#                                     (start it first: tools/arcade/dev-server.sh); each takes a play slot
#
# Exit 0 only when every check passed. None of them needs the box.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
ROOT="$(cd "$HERE/../.." && pwd)"
APP="$ROOT/apps/tidewater-dolphin"
PLAY=0; for a in "$@"; do case "$a" in --play) PLAY=1 ;; *) echo "check.sh: unknown argument $a" >&2; exit 2 ;; esac; done
LOG="$(mktemp -d -t tw-check.XXXXXX)"
FAILED=0
row() { printf '%-4s %-34s %s\n' "$1" "$2" "$3"; }
run() { # run <name> <dir> <command...>: one line, the log kept on failure
  local name="$1" dir="$2"; shift 2
  local log="$LOG/${name// /_}.log" t0=$SECONDS
  if ( cd "$dir" && "$@" ) > "$log" 2>&1; then
    local okc; okc=$(grep -c '^ok ' "$log" || true)
    row ok "$name" "$( [ "$okc" -gt 0 ] && echo "$okc checks · " )$(tail -1 "$log" | cut -c1-80) ($(( SECONDS - t0 )) s)"
  else
    FAILED=$(( FAILED + 1 ))
    row FAIL "$name" "see $log"
    grep -E '^(FAIL|Error|error)' "$log" | head -8 | sed 's/^/       /'
  fi
}

run 'typecheck' "$APP" npx tsc --noEmit
run 'unit' "$APP" npx tsx test/unit.ts
run 'controls' "$APP" npx tsx test/controls.ts
run 'arcade (every area)' "$APP" npx tsx test/arcade.ts
run 'golden signals (23 streams)' "$ROOT" node tools/playtest/tests/golden-signals.mjs
run 'kick v2' "$ROOT" node tools/playtest/tests/kick-v2.mjs
run 'local assets only' "$ROOT" node tools/arcade/check-local-assets.mjs
[ -f "$HERE/gen-flags.mjs" ] && run 'flag list is current' "$APP" npx tsx "$HERE/gen-flags.mjs" --check
run 'harness and tools parse' "$ROOT" bash -c 'for f in tools/playtest/*.mjs tools/playtest/lib/*.mjs tools/playtest/games/*.mjs tools/playtest/policies/*.mjs tools/arcade/*.mjs tools/arcade/lib/*.mjs; do node --check "$f" || exit 1; done; for f in tools/arcade/*.sh; do bash -n "$f" || exit 1; done; echo all parse'

# untracked output in the worktree, not counting caches (the limit keeps nine worktrees small)
OUT_MB=$( { [ -d "$ROOT/.local" ] && du -sm "$ROOT/.local" | cut -f1; } || echo 0 )
if [ "${OUT_MB:-0}" -gt "$TW_WORKTREE_OUTPUT_MB" ]; then FAILED=$(( FAILED + 1 )); row FAIL 'worktree output' "${OUT_MB} MB in .local/ (limit ${TW_WORKTREE_OUTPUT_MB}): push kept runs to the store with --remove-local, delete the rest"
else row ok 'worktree output' "${OUT_MB:-0} MB in .local/ (limit ${TW_WORKTREE_OUTPUT_MB})"; fi
[ -d "$APP/dist" ] && { FAILED=$(( FAILED + 1 )); row FAIL 'no kept build' "apps/tidewater-dolphin/dist exists ($(du -sh "$APP/dist" | cut -f1)): delete it"; }

if [ "$PLAY" = 1 ]; then
  NN="$(basename "$ROOT" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
  URL="${TIDEWATER_URL:-http://127.0.0.1:$(( 5200 + 10#${NN:-0} ))}"
  if ! curl -s -o /dev/null --max-time 5 "$URL/"; then FAILED=$(( FAILED + 1 )); row FAIL 'body policies' "no dev server at $URL (tools/arcade/dev-server.sh)"
  else
    for pol in tw-tour tw-breach tw-row tw-row-boat tw-keel-seams; do
      log="$LOG/$pol.log"
      ( cd "$ROOT" && TIDEWATER_URL="$URL" node tools/playtest/play.mjs tidewater --policy="$pol" --inject --out="$LOG/$pol" ) > "$log" 2>&1
      verdict="$(grep -o '"verdict":"[^"]*"\|"goals reached":"[^"]*"' "$log" | tail -1)"
      if grep -q '"verdict":"PASS\|"goals reached":"4 of 4"' "$log"; then row ok "play $pol" "$verdict"; else FAILED=$(( FAILED + 1 )); row FAIL "play $pol" "${verdict:-no result} · $log"; fi
    done
  fi
fi

echo
if [ "$FAILED" = 0 ]; then echo "all checks passed"; rm -rf "$LOG"; exit 0; fi
echo "$FAILED check(s) FAILED · logs in $LOG"; exit 1
