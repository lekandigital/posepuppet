#!/usr/bin/env bash
# cur-scenarios.sh — 02 The Current's playtests, one after another, each through the body layer.
# (Kept beside the policies: tools/arcade is frozen. Not a policy: play.mjs never loads it.)
#
#   tools/playtest/policies/cur-scenarios.sh <set> [out dir]      (CUR_ONLY=<name> plays one run of the set)
#
#   standard   the standard outing: a Regular player through a swim on three dates, a dip and a voyage
#   personas   Newcomer and Tired through whole outings
#   contrary   decline (swims past every other gate), wander (leaves, loses tracking, presses Finish)
#   week       six dips over a simulated fortnight (about 35 minutes)
#   handover   a swim with a row in it: to the float, both arms up, the crossing, home, both arms up
#   rivals     three runs of the colonnade passage at rising strength, then the rival data file
#   freeflight a body of chapter 0 (a stand-in for 05's flying animals) chosen at chapter one, before
#              setting off and again mid-outing: nothing locked, nothing asked, the current waits
#   all        everything above, in that order
#
# Runs go one at a time (each takes a play slot and waits for one) against the frozen snapshot on
# port 5302 (tools/playtest/policies/cur-snapshot-server.sh sync, then serve), so that an edit made
# meanwhile cannot kill a run.
#
# On the box (the package's "Box first"; 04's fly-box.sh, DECISIONS.md 2026-12-09 05:05):
#   tools/playtest/policies/fly-box.sh sync && tools/playtest/policies/fly-box.sh serve
#   tools/playtest/policies/fly-box.sh run 'tools/playtest/policies/cur-scenarios.sh <set> "$W/out/scenarios"'
#   tools/playtest/policies/fly-box.sh run 'node tools/playtest/policies/cur-report.mjs "$W/out/scenarios"'
#   tools/playtest/policies/fly-box.sh fetch scenarios       (reports, run.json, SUMMARY.md, TIMELINES.md)
# TIDEWATER_URL and the disk the limits are read against come from fly-box.sh's environment. Nothing is captured: these are for the numbers. Each run leaves
# run.json, report.md and player.json in <out dir>/<name>; the 30-a-second samples are deleted (they
# are large and the report has already been made from them). One line per run goes to <out dir>/RESULTS.txt.
#
# A run that already has a verdict in <out dir> is not played again (delete its folder to replay it),
# so the same command picks a set up where it stopped. Before each run the script waits, up to
# CUR_WAIT_MIN minutes (default 45), for the disk to have the room every game run needs
# (TW_MAC_RUN_GB in tools/arcade/limits.env); it never lowers that limit, it only waits for it.
# While a long set is playing: `touch <out dir>/SYNC` takes the worktree's latest source into the
# snapshot before the next run starts (never during one); `touch <out dir>/STOP` ends the set after
# the run in hand.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
SET="${1:-}"
OUT="${2:-$ROOT/.local/playtest/scenarios}"
URL="${TIDEWATER_URL:-http://127.0.0.1:5302}"
[ -n "$SET" ] || { sed -n '2,22p' "$0"; exit 2; }
mkdir -p "$OUT"
DOLPHIN="events=pod-run,narrows,against-the-tide,escort,breach-line,deep-hold,porpoise-sprint"

NEED_GB="$(sed -n 's/^TW_MAC_RUN_GB=//p' "$ROOT/tools/arcade/limits.env")"; NEED_GB="${TW_MAC_RUN_GB:-${NEED_GB:-8}}"
VOLUME="$(sed -n 's/^TW_MAC_VOLUME=//p' "$ROOT/tools/arcade/limits.env")"; VOLUME="${TW_MAC_VOLUME:-${VOLUME:-/}}"
WAIT_MIN="${CUR_WAIT_MIN:-45}"
# (whole GiB free; `df -k` and POSIX output, so that it reads the same on the Mac and on the box)
free_gb() { df -Pk "$VOLUME" | awk 'END { printf "%d", $4 / 1048576 }'; }
room() { # wait for the disk to have room for a game run; 1 if it never did
  local waited=0
  while [ "$(free_gb)" -lt "$NEED_GB" ]; do
    [ "$waited" -ge $(( WAIT_MIN * 60 )) ] && return 1
    [ $(( waited % 300 )) = 0 ] && echo "[$(date +%H:%M:%S)] waiting for room: $(free_gb) GiB free on $VOLUME, a game run needs $NEED_GB"
    sleep 30; waited=$(( waited + 30 ))
  done
  return 0
}

run() { # name policy seconds flags [date]
  local name="$1" policy="$2" seconds="$3" flags="$4" date="${5:-}"
  local dir="$OUT/$name"
  [ -n "${CUR_ONLY:-}" ] && [ "$CUR_ONLY" != "$name" ] && return 0
  if [ -f "$dir/run.json" ] && grep -q '"verdict"' "$dir/run.json"; then echo "[$(date +%H:%M:%S)] $name: already played, kept"; return 0; fi
  # between runs, never during one: stop here if asked (touch <out dir>/STOP), or take the worktree's
  # latest source into the snapshot first (touch <out dir>/SYNC)
  [ -e "$OUT/STOP" ] && { echo "[$(date +%H:%M:%S)] $name: not played, $OUT/STOP is there"; return 1; }
  if [ -e "$OUT/SYNC" ]; then "$HERE/cur-snapshot-server.sh" sync | tail -1; rm -f "$OUT/SYNC"; fi
  room || { printf '%s\t%s\tNOT RUN: under %s GiB free for %s minutes\n' "$(date +%H:%M:%S)" "$name" "$NEED_GB" "$WAIT_MIN" | tee -a "$OUT/RESULTS.txt"; return 1; }
  rm -rf "$dir"
  local args=(tidewater "--policy=$policy" --inject "--seconds=$seconds" "--out=$dir")
  # (CUR_FLAGS adds to every run's flags: CUR_FLAGS=world=legacy plays the original island in a build whose default world is the Moanara Isles)
  [ -n "${CUR_FLAGS:-}" ] && flags="${flags:+$flags&}$CUR_FLAGS"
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

freeflight() { run freeflight-dip-1221 cur-freeflight 900 "" 2026-12-21; }

case "$SET" in
  standard|personas|contrary|week|handover|rivals|freeflight) "$SET" ;;
  all) standard; personas; contrary; week; handover; rivals; freeflight ;;
  *) echo "unknown set: $SET" >&2; exit 2 ;;
esac
echo "[$(date +%H:%M:%S)] done: $SET"
