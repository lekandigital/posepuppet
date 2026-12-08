#!/usr/bin/env bash
# fly-evidence.sh — every browser run the seaplanes' record needs, in order, one game at a time.
# (04 Seaplanes.) Run it when the Mac has room: it stops at once if the harness would refuse.
#
#   tools/playtest/policies/fly-evidence.sh            the playtests, then the stills, then the captured runs
#   tools/playtest/policies/fly-evidence.sh play       only the playtests (about an hour and a quarter)
#   tools/playtest/policies/fly-evidence.sh look       only the stills (two minutes)
#   tools/playtest/policies/fly-evidence.sh capture    only the three captured runs (contact sheets and clips; needs 12 GiB free)
#
# It serves a frozen copy of this worktree on port 5300 + the worktree's number (so nothing you edit
# meanwhile can kill a run), and stops that server at the end if it started it. Results go to
# .local/evidence/<time>/: SUMMARY.md (one line per run and the policy's own log), each run's
# report.md, the stills, and for captured runs the contact sheet and clips. Samples are deleted.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
cd "$ROOT"
WHAT="${1:-all}"
NN="$(basename "$ROOT" | sed -n 's/^\([0-9][0-9]\)-.*/\1/p')"
PORT=$(( 5300 + 10#${NN:-0} ))
URL="http://127.0.0.1:$PORT"
OUT="$ROOT/.local/evidence/$(date +%Y%m%dT%H%M%S)"
mkdir -p "$OUT"
SUM="$OUT/SUMMARY.md"
say() { printf '%s\n' "$*" | tee -a "$SUM"; }

tools/arcade/store.sh preflight run --local > "$OUT/preflight.txt" 2>&1 || { cat "$OUT/preflight.txt"; echo "fly-evidence.sh: the Mac is under its limit for game runs; nothing was run."; exit 3; }

"$HERE/fly-snapshot-server.sh" sync > "$OUT/snapshot.txt" 2>&1 || { cat "$OUT/snapshot.txt"; exit 1; }
STARTED=""
if ! lsof -nP -iTCP:"$PORT" -sTCP:LISTEN > /dev/null 2>&1; then
  "$HERE/fly-snapshot-server.sh" serve "$PORT" > "$OUT/server.log" 2>&1 &
  STARTED=$!
  for _ in $(seq 1 40); do grep -q 'ready in' "$OUT/server.log" 2>/dev/null && break; /bin/sleep 0.5; done
fi
stop_server() { if [ -n "$STARTED" ]; then kill "$STARTED" 2>/dev/null; fi; }   # only the server this script started, by its id
trap stop_server EXIT

say "# Seaplanes: browser evidence, $(date '+%Y-%m-%d %H:%M %Z')"
say ""
say "Branch $(git rev-parse --abbrev-ref HEAD) at $(git rev-parse --short HEAD) ($(git status --short | wc -l | tr -d ' ') uncommitted files), served from a snapshot on $URL. $(cat "$OUT/preflight.txt" | tail -2 | tr '\n' ' ')"
say ""

run() { # run <policy> <plane> <persona> [extra play.mjs args…]
  local policy="$1" plane="$2" persona="$3"; shift 3
  local log="$OUT/$policy-$plane-$persona.log"
  FLY_PLANE="$plane" FLY_PERSONA="$persona" TIDEWATER_URL="$URL" node tools/playtest/play.mjs tidewater --policy="$policy" --inject "$@" > "$log" 2>&1
  local code=$? verdict dir
  verdict="$(grep -o '"verdict":"[^"]*"' "$log" | tail -1 | sed 's/"verdict":"//; s/"$//')"
  dir="$(grep -o 'report /[^ ]*report.md' "$log" | tail -1 | sed 's/report //; s/\/report.md//')"
  say "## $policy · $plane · $persona${*:+ · $*}"
  say ""
  say "- **${verdict:-NO VERDICT (exit $code)}**"
  say "- $(grep -o 'pressure: .*' "$log" | tail -1)"
  grep -E '^   [0-9.]+ s ' "$log" | sed 's/^   /- /' | tee -a "$SUM" > /dev/null
  grep -o '"laps":"[^"]*"' "$log" | tail -1 | sed 's/^/- /' | tee -a "$SUM" > /dev/null
  say ""
  if [ -n "$dir" ] && [ -d "$dir" ]; then
    rm -f "$dir/samples.json" "$dir/player.json"
    mkdir -p "$OUT/runs"; mv "$dir" "$OUT/runs/$policy-$plane-$persona$( [ $# -gt 0 ] && echo -captured )"
  fi
}

if [ "$WHAT" = all ] || [ "$WHAT" = play ]; then
  for plane in m33 s6b mc72; do run fly-sortie "$plane" regular; done
  for plane in m33 s6b mc72; do run fly-sortie "$plane" newcomer; done
  for plane in m33 s6b mc72; do run fly-sortie "$plane" erratic; done
  for plane in m33 s6b mc72; do run fly-lap "$plane" regular; done
  # Keel's five body policies still pass with the seaplanes changed (boarding the rowing boats past moored aircraft)
  TIDEWATER_URL="$URL" tools/arcade/check.sh --play > "$OUT/check-play.log" 2>&1
  say "## tools/arcade/check.sh --play"; say ""; tail -8 "$OUT/check-play.log" | sed 's/^/    /' | tee -a "$SUM" > /dev/null; say ""
fi
if [ "$WHAT" = all ] || [ "$WHAT" = look ]; then
  node "$HERE/fly-look.mjs" "$OUT/look" "$URL" > "$OUT/look.log" 2>&1
  node "$HERE/fly-look.mjs" "$OUT/look-wet-hull" "$URL" flyWetHull > "$OUT/look-wet.log" 2>&1
  say "## Stills"; say ""; say "- $(ls "$OUT/look" 2>/dev/null | wc -l | tr -d ' ') stills in look/, and the same without the M.33's dry hull in look-wet-hull/ (compare m33-hull-from-above.jpg)"; say "- $(grep -i 'page errors' "$OUT/look.log" | head -1)"; say ""
fi
if [ "$WHAT" = all ] || [ "$WHAT" = capture ]; then
  if tools/arcade/store.sh preflight capture --local > /dev/null 2>&1; then
    run fly-sortie m33 regular --capture
    run fly-lap s6b regular --capture
    run fly-sortie mc72 regular --capture
  else
    say "## Captured runs"; say ""; say "- not run: the Mac is under the 12 GiB a captured run needs"; say ""
  fi
fi
say "Done $(date '+%H:%M %Z'). Everything is in $OUT"
