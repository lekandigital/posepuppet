#!/usr/bin/env bash
# check.sh — every check that needs no GPU, in one go, and a one-screen answer. Run it before each
# commit; First Light runs it after every merge.
#
#   tools/arcade/check.sh             the mechanical checks (about a minute)
#   tools/arcade/check.sh --smoke     then the short smoke scenario by body (a Regular player swims the tour: about a minute and a half)
#   tools/arcade/check.sh --play      then the body policies (tour, Breach, both rowing boats, the kernel seams); each takes a play slot
#   tools/arcade/check.sh --pipeline  then the harness itself, end to end, against the lab's fixture (a stand-in game, its own
#                                     folder and servers; needs Chrome and ffmpeg, no game server and no play slot; three minutes)
#
# --smoke and --play need the game served: TIDEWATER_URL, or this worktree's dev server
# (tools/arcade/dev-server.sh). Box first: `tools/playtest/box.sh check --smoke` copies the
# worktree to the box, serves it there, runs this script there and stops the server again.
#
# Exit 0 only when every check passed. None of the mechanical checks needs the box or a browser.
# (Extended by 09 Playtest Lab, 2026-12-09: the lab's own tests, the smoke scenario, the summary.
# 2026-12-20: the logs are kept, always, and their folder is printed; a body policy passes on
# play.mjs's own result, never on a line found in its output.)
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
while IFS='=' read -r k v; do [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue; if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi; done < "$HERE/limits.env"
ROOT="$(cd "$HERE/../.." && pwd)"
APP="$ROOT/apps/tidewater-dolphin"
PLAY=0; SMOKE=0; PIPE=0; for a in "$@"; do case "$a" in --play) PLAY=1 ;; --smoke) SMOKE=1 ;; --pipeline) PIPE=1 ;; *) echo "check.sh: unknown argument $a" >&2; exit 2 ;; esac; done
LOG="$(mktemp -d "${TMPDIR:-/tmp}/tw-check.XXXXXX")"
FAILED=0; RAN=0; CHECKS=0; T_START=$SECONDS; BODY="not asked for (--smoke, --play)"; NOTES=""
row() { printf '%-4s %-34s %s\n' "$1" "$2" "$3"; }
run() { # run <name> <dir> <command...>: one line, the log kept on failure
  local name="$1" dir="$2"; shift 2
  local log="$LOG/${name// /_}.log" t0=$SECONDS
  RAN=$(( RAN + 1 ))
  if ( cd "$dir" && "$@" ) > "$log" 2>&1; then
    local okc; okc=$(grep -c '^ok ' "$log" || true)
    CHECKS=$(( CHECKS + okc ))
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
# the lab's own (09): the synthetic body and the personas are what they claim; the reports catch planted faults;
# real footage against every detector (skipped, and said so, where the private tapes are not on the machine)
[ -f "$ROOT/tools/playtest/tests/lab-performer.mjs" ] && run 'lab: body and personas' "$ROOT" node tools/playtest/tests/lab-performer.mjs
[ -f "$ROOT/tools/playtest/tests/lab-judge.mjs" ] && run 'lab: reports catch faults' "$ROOT" node tools/playtest/tests/lab-judge.mjs
[ -f "$ROOT/tools/playtest/tests/lab-facts.mjs" ] && run 'lab: required facts read a run rightly' "$ROOT" node tools/playtest/tests/lab-facts.mjs
if [ -f "$ROOT/tools/playtest/tests/lab-tapes.mjs" ]; then
  run 'lab: real tapes' "$ROOT" node tools/playtest/tests/lab-tapes.mjs
  KNOWN="$(sed -n 's/.* \([0-9][0-9]*\) known misses.*/\1/p' "$LOG/lab:_real_tapes.log" | tail -1)"
  [ -n "${KNOWN:-}" ] && [ "$KNOWN" != 0 ] && NOTES="${NOTES}  real tapes  $KNOWN known misses of today's detectors on real footage (node tools/playtest/tests/lab-tapes.mjs lists them)
"
  grep -q 'lab-tapes: skip' "$LOG/lab:_real_tapes.log" && NOTES="${NOTES}  real tapes  not on this machine (they are on the Mac only): run this check there too
"
fi
run 'harness and tools parse' "$ROOT" bash -c 'for f in tools/playtest/*.mjs tools/playtest/lib/*.mjs tools/playtest/games/*.mjs tools/playtest/policies/*.mjs tools/playtest/scenarios/*.mjs tools/playtest/tests/*.mjs tools/arcade/*.mjs tools/arcade/lib/*.mjs; do [ -f "$f" ] || continue; node --check "$f" || exit 1; done; for f in tools/arcade/*.sh tools/playtest/*.sh tools/playtest/policies/*.sh; do [ -f "$f" ] || continue; bash -n "$f" || exit 1; done; echo all parse'

# untracked output in the worktree, not counting caches (the limit keeps nine worktrees small)
OUT_MB=$( { [ -d "$ROOT/.local" ] && du -sm "$ROOT/.local" | cut -f1; } || echo 0 )
if [ "${OUT_MB:-0}" -gt "$TW_WORKTREE_OUTPUT_MB" ]; then FAILED=$(( FAILED + 1 )); row FAIL 'worktree output' "${OUT_MB} MB in .local/ (limit ${TW_WORKTREE_OUTPUT_MB}): node tools/playtest/clean.mjs lists it; what may be moved or removed is Lekan's decision"
else row ok 'worktree output' "${OUT_MB:-0} MB in .local/ (limit ${TW_WORKTREE_OUTPUT_MB})"; fi
[ -d "$APP/dist" ] && { FAILED=$(( FAILED + 1 )); row FAIL 'no kept build' "apps/tidewater-dolphin/dist exists ($(du -sh "$APP/dist" | cut -f1)): delete it"; }

MECH_RAN=$RAN; MECH_FAILED=$FAILED; T_MECH=$(( SECONDS - T_START ))
# the harness against its own fixture (09): nothing of the game is touched; everything it makes is kept in a folder of its own
if [ "$PIPE" = 1 ] && [ -f "$ROOT/tools/playtest/tests/lab-pipeline.mjs" ]; then run 'lab: the harness end to end' "$ROOT" node tools/playtest/tests/lab-pipeline.mjs "--dir=$LOG/pipeline"; fi
NN="$(basename "$ROOT" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
URL="${TIDEWATER_URL:-http://127.0.0.1:$(( 5200 + 10#${NN:-0} ))}"
if [ "$SMOKE" = 1 ]; then
  # the smoke scenario (tools/playtest/scenarios/smoke.mjs): the game loads, takes the standing start, and is swum by body
  if [ ! -f "$ROOT/tools/playtest/scenario.mjs" ]; then FAILED=$(( FAILED + 1 )); row FAIL 'smoke by body' "tools/playtest/scenario.mjs is not in this tree (09 Playtest Lab is not merged here)"; BODY="smoke: not in this tree"
  elif ! curl -s -o /dev/null --max-time 5 "$URL/"; then FAILED=$(( FAILED + 1 )); row FAIL 'smoke by body' "no game served at $URL: tools/playtest/box.sh check --smoke plays it on the box"; BODY="smoke: no game served at $URL"
  else
    t0=$SECONDS
    ( cd "$ROOT" && TIDEWATER_URL="$URL" node tools/playtest/scenario.mjs smoke --fresh --out="$LOG/smoke" ) > "$LOG/smoke.log" 2>&1; code=$?
    said="$(node -e 'try { const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const s = j.steps[0]; const w = s.warnings.length; console.log(`${s.verdict ?? "no verdict"} as ${s.persona ?? "?"} · ${s.playedS ?? "?"} s · on ${j.where}${j.where !== "mac" ? " (its frame rate is not the game'"'"'s)" : ""}${w ? ` · ${w} warning sign${w > 1 ? "s" : ""}: ${s.warnings[0]}` : ""}`); } catch (e) { console.log("no result"); }' "$LOG/smoke/scenario.json" 2>/dev/null | cut -c1-200)"
    if [ "$code" = 0 ]; then row ok 'smoke by body' "$said ($(( SECONDS - t0 )) s)"; else FAILED=$(( FAILED + 1 )); row FAIL 'smoke by body' "$said · $LOG/smoke.log"; fi
    BODY="smoke: $said"
  fi
fi
if [ "$PLAY" = 1 ]; then
  if ! curl -s -o /dev/null --max-time 5 "$URL/"; then FAILED=$(( FAILED + 1 )); row FAIL 'body policies' "no game served at $URL (tools/arcade/dev-server.sh, or tools/playtest/box.sh check --play)"; BODY="${BODY/not asked for (--smoke, --play)/}body policies: no game served"
  else
    PASSED_PLAY=0
    for pol in tw-tour tw-breach tw-row tw-row-boat tw-keel-seams; do
      log="$LOG/$pol.log"
      ( cd "$ROOT" && TIDEWATER_URL="$URL" node tools/playtest/play.mjs tidewater --policy="$pol" --inject --out="$LOG/$pol" ) > "$log" 2>&1; pcode=$?
      # play.mjs's exit status is the result: 0 a pass, 1 a failure, anything else neither (and so not a pass)
      verdict="$(grep '^\[play\] [A-Z]*: ' "$log" | tail -1 | cut -c8-150)"
      if [ "$pcode" = 0 ]; then row ok "play $pol" "$verdict"; PASSED_PLAY=$(( PASSED_PLAY + 1 )); else FAILED=$(( FAILED + 1 )); row FAIL "play $pol" "${verdict:-no result} (exit $pcode) · $log"; fi
    done
    if [ "$SMOKE" = 1 ]; then BODY="$BODY; body policies: $PASSED_PLAY of 5 passed"; else BODY="body policies: $PASSED_PLAY of 5 passed"; fi
  fi
fi

# ---- the one-screen answer
WHERE="${PLAYTEST_WHERE:-$( [ "$(uname)" = Darwin ] && echo mac || hostname )}"
TREE="$( [ -n "${PLAYTEST_SOURCE_LABEL:-}" ] && printf '%s' "$PLAYTEST_SOURCE_LABEL" || { cd "$ROOT" && printf '%s %s%s' "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)" "$(git rev-parse --short HEAD 2>/dev/null)" "$( n=$(git status --short 2>/dev/null | wc -l | tr -d ' '); [ "$n" != 0 ] && printf ' (+%s uncommitted)' "$n" )"; })"
echo
echo "Tidewater check · $(printf '%s' "$TREE" | cut -c1-170) · on $( [ "$WHERE" = mac ] && echo 'the Mac' || echo "$WHERE" ) · $(date '+%Y-%m-%d %H:%M')"
echo "  mechanical  $(( MECH_RAN - MECH_FAILED )) of $MECH_RAN passed · $CHECKS checks counted · $T_MECH s"
echo "  by body     $BODY"
[ -n "$NOTES" ] && printf '%s' "$NOTES"
echo "  not shown   whether the game is enjoyable (a person); its frame rate (the Mac, alone: play.mjs --measure)"
if [ "$FAILED" = 0 ]; then echo "all checks passed · logs kept in $LOG"; exit 0; fi
echo "$FAILED check(s) FAILED · logs in $LOG"; exit 1
