#!/usr/bin/env bash
# The nine mechanical steps of tools/arcade/check.sh, run directly (18 Flight, 2026-12-20).
# check.sh removes its own log folder on success; this keeps every log, in a folder that must not exist yet, and
# removes nothing. Usage: tools/playtest/policies/wt-checks.sh <new log dir>      (from the worktree's root)
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; LOG="$1"; APP="$ROOT/apps/tidewater-dolphin"
[ -n "$LOG" ] || { echo "usage: wt-checks.sh <new log dir>"; exit 2; }
[ -e "$LOG" ] && { echo "$LOG exists: name a new folder"; exit 2; }
mkdir -p "$LOG"; FAILED=0
run() { name="$1"; dir="$2"; shift 2; log="$LOG/${name// /_}.log"; t0=$SECONDS
  if ( cd "$dir" && "$@" ) > "$log" 2>&1; then okc=$(grep -c '^ok ' "$log" || true); printf 'ok   %-30s %s%s (%s s)\n' "$name" "$( [ "$okc" -gt 0 ] && echo "$okc checks · " )" "$(tail -1 "$log" | cut -c1-90)" $(( SECONDS - t0 ))
  else FAILED=$(( FAILED + 1 )); printf 'FAIL %-30s see %s\n' "$name" "$log"; grep -E '^(FAIL|Error|error)' "$log" | head -8 | sed 's/^/       /'; fi; }
echo "tree: $(git -C "$ROOT" rev-parse --abbrev-ref HEAD) $(git -C "$ROOT" rev-parse --short HEAD) · $(git -C "$ROOT" status --short | wc -l | tr -d ' ') uncommitted · $(date '+%Y-%m-%d %H:%M:%S %Z')"
run 'typecheck' "$APP" npx tsc --noEmit
run 'unit' "$APP" npx tsx test/unit.ts
run 'controls' "$APP" npx tsx test/controls.ts
run 'arcade (every area)' "$APP" npx tsx test/arcade.ts
run 'golden signals (23 streams)' "$ROOT" node tools/playtest/tests/golden-signals.mjs
run 'kick v2' "$ROOT" node tools/playtest/tests/kick-v2.mjs
run 'local assets only' "$ROOT" node tools/arcade/check-local-assets.mjs
run 'flag list is current' "$APP" npx tsx "$ROOT/tools/arcade/gen-flags.mjs" --check
run 'harness and tools parse' "$ROOT" bash -c 'for f in tools/playtest/*.mjs tools/playtest/lib/*.mjs tools/playtest/games/*.mjs tools/playtest/policies/*.mjs tools/arcade/*.mjs tools/arcade/lib/*.mjs; do node --check "$f" || exit 1; done; for f in tools/arcade/*.sh tools/playtest/policies/*.sh; do bash -n "$f" || exit 1; done'
echo "worktree output: $(du -sm "$ROOT/.local" 2>/dev/null | cut -f1) MB in .local/ (limit 300) · dist: $([ -d "$APP/dist" ] && echo EXISTS || echo none)"
echo "failed: $FAILED"
[ "$FAILED" = 0 ]
