#!/usr/bin/env bash
# cur-scenarios.sh — 02 The Current's playtests, one after another, each through the body layer.
# (Kept beside the policies: tools/arcade is frozen. Not a policy: play.mjs never loads it.)
#
#   tools/playtest/policies/cur-scenarios.sh <set> [out dir]
#
#   standard   the standard outing: a Regular player through a swim on three dates, a dip and a voyage
#   personas   Newcomer and Tired through whole outings
#   contrary   decline (swims past every other gate), wander (leaves, loses tracking, presses Finish)
#   week       six dips over a simulated fortnight (about 35 minutes)
#   handover   a swim with a row in it: to the float, both arms up, the crossing, home, both arms up
#   rivals     three runs of the colonnade passage at rising strength, then the rival data file
#   all        everything above, in that order
#
# Runs go one at a time (each takes a play slot and waits for one) against the frozen snapshot on
# port 5302 (tools/playtest/policies/cur-snapshot-server.sh sync, then serve), so that an edit made
# meanwhile cannot kill a run. Nothing is captured: these are for the numbers. Each run leaves
# run.json, report.md and player.json in <out dir>/<name>; the 30-a-second samples are deleted (they
# are large and the report has already been made from them). One line per run goes to <out dir>/RESULTS.txt.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
SET="${1:-}"
OUT="${2:-$ROOT/.local/playtest/scenarios}"
URL="${TIDEWATER_URL:-http://127.0.0.1:5302}"
[ -n "$SET" ] || { sed -n '2,22p' "$0"; exit 2; }
mkdir -p "$OUT"
DOLPHIN="events=pod-run,narrows,against-the-tide,escort,breach-line,deep-hold,porpoise-sprint"

run() { # name policy seconds flags [date]
  local name="$1" policy="$2" seconds="$3" flags="$4" date="${5:-}"
  local dir="$OUT/$name"
  rm -rf "$dir"
  local args=(tidewater "--policy=$policy" --inject "--seconds=$seconds" "--out=$dir")
  [ -n "$flags" ] && args+=("--flags=$flags")
  [ -n "$date" ] && args+=("--date=$date")
  echo "[$(date +%H:%M:%S)] $name: $policy ${flags:+($flags)} ${date:+on $date}"
  TIDEWATER_URL="$URL" node "$ROOT/tools/playtest/play.mjs" "${args[@]}" > "$dir.log" 2>&1
  local code=$?
  rm -f "$dir/samples.json"
  local verdict
  verdict="$(grep -o '"verdict":"[^"]*"' "$dir.log" | tail -1 | sed 's/"verdict":"//; s/"$//')"
  local fps
  fps="$(grep -o '[0-9.]* fps' "$dir.log" | tail -1)"
  printf '%s\t%s\t%s\t%s\texit %s\t%s\n' "$(date +%H:%M:%S)" "$name" "${fps:-?}" "${verdict:-NO VERDICT (see $dir.log)}" "$code" "$(grep -o 'pressure: [a-z, ]*' "$dir.log" | tail -1)" | tee -a "$OUT/RESULTS.txt"
}

standard() {
  run swim-regular-1220 cur-outing 900 "length=swim&$DOLPHIN" 2026-12-20
  run swim-regular-1221 cur-outing 900 "length=swim&$DOLPHIN&allout" 2026-12-21
  run swim-regular-1222 cur-outing 900 "length=swim&$DOLPHIN" 2026-12-22
  run dip-regular-1221 cur-outing 420 "length=dip&$DOLPHIN" 2026-12-21
  run voyage-regular-1222 cur-outing 1500 "length=voyage&$DOLPHIN&allout" 2026-12-22
}
personas() {
  run swim-newcomer-1220 cur-outing 1000 "length=swim&persona=newcomer&$DOLPHIN" 2026-12-20
  run dip-newcomer-1222 cur-outing 480 "length=dip&persona=newcomer&$DOLPHIN" 2026-12-22
  run voyage-tired-1221 cur-outing 1500 "length=voyage&persona=tired&$DOLPHIN&allout" 2026-12-21
  run dip-tired-1220 cur-outing 420 "length=dip&persona=tired&$DOLPHIN" 2026-12-20
}
contrary() {
  run decline-swim-1221 cur-decline 900 "length=swim&$DOLPHIN" 2026-12-21
  run wander-swim-1220 cur-wander 600 "length=swim&$DOLPHIN" 2026-12-20
}
week() { run week cur-week 2700 "" ""; }
handover() { run handover-swim-1222 cur-outing 1100 "length=swim&events=crossing,narrows,pod-run" 2026-12-22; }
rivals() {
  for p in newcomer regular chaser; do run "rival-$p" cur-rival 170 "persona=$p" 2026-12-20; done
  node "$HERE/cur-rivals-export.mjs" "$OUT/rival-newcomer" "$OUT/rival-regular" "$OUT/rival-chaser" 2>&1 | tee -a "$OUT/RESULTS.txt"
}

case "$SET" in
  standard|personas|contrary|week|handover|rivals) "$SET" ;;
  all) standard; personas; contrary; week; handover; rivals ;;
  *) echo "unknown set: $SET" >&2; exit 2 ;;
esac
echo "[$(date +%H:%M:%S)] done: $SET"
