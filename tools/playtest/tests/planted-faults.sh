#!/usr/bin/env bash
# planted-faults.sh — break the real game on purpose, in scratch copies, and require the reports to say so.
# (09 Playtest Lab: "Prove the reports catch faults: break something on purpose in a scratch copy and show
# the warning fires." tests/lab-judge.mjs does the same against made-up records in a second; this does it
# against the game itself, in a browser on the box, in about five minutes.)
#
#   tools/playtest/tests/planted-faults.sh [gate] [cue]
#
#   gate   at this worktree's HEAD: the body's signals never reach the dolphin (the gate never opens).
#          A Regular player swims the tour. Required: "working and going nowhere", and a kick that was
#          never counted.
#   cue    on game/01-verb: the verb no longer publishes `dive:start` (the cue of a recognised squat).
#          01's own Regular policy plays. Required: "squat moves had no the cue".
#
# Nothing is merged, committed to a branch or left behind: each fault is a commit object that no
# branch points at (git will collect it), unpacked on the box as a trial tree that is removed again.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BOXSH="$ROOT/tools/playtest/box.sh"
cd "$ROOT"
WANT="${*:-gate cue}"
FAILED=0

# plant <base ref> <file> <perl substitution> <message> → prints the commit
plant() {
  local base="$1" file="$2" sub="$3" msg="$4" idx blob tree
  idx="${TMPDIR:-/tmp}/planted-index.$$"; rm -f "$idx"
  blob="$(git show "$base:$file" | perl -pe "$sub" | git hash-object -w --stdin)" || return 1
  [ "$blob" != "$(git rev-parse "$base:$file")" ] || { echo "the fault did not apply to $file (the line has changed)" >&2; return 1; }
  GIT_INDEX_FILE="$idx" git read-tree "$base" && GIT_INDEX_FILE="$idx" git update-index --cacheinfo "100644,$blob,$file" && tree="$(GIT_INDEX_FILE="$idx" git write-tree)"
  rm -f "$idx"
  git commit-tree "$tree" -p "$(git rev-parse "$base")" -m "PLANTED FAULT (scratch; never merge): $msg"
}
# expect <run folder> <pattern> <what>: the report must carry a warning that matches
expect() {
  local dir="$ROOT/.local/box/$1" pat="$2" what="$3"
  if grep -A 30 'Warning signs' "$dir/report.md" 2>/dev/null | grep -qE "$pat"; then echo "ok   $what: $(grep -A 30 'Warning signs' "$dir/report.md" | grep -E "$pat" | head -1 | cut -c3-150)"
  else FAILED=$(( FAILED + 1 )); echo "FAIL $what: no such warning in $dir/report.md"; fi
}

for f in $WANT; do
  case "$f" in
    gate)
      c="$(plant HEAD apps/tidewater-dolphin/src/arcade/index.ts 's/setBodyGate\(\(\) => !this\.body\.gateClosed\(\)\)/setBodyGate(() => false)/' 'the body gate never opens: nothing the body does reaches the dolphin')" || { FAILED=$(( FAILED + 1 )); continue; }
      "$BOXSH" trial --as=fault-gate "$c" | tail -1
      "$BOXSH" play tw-tour --tree=fault-gate --persona=regular --seconds=70 --name=fault-gate > "$ROOT/.local/fault-gate.log" 2>&1
      expect fault-gate 'working and going nowhere' 'the gate never opens → stuck'
      expect fault-gate 'kick moves had no' 'the gate never opens → a kick with no answer'
      ;;
    cue)
      git rev-parse --verify --quiet game/01-verb > /dev/null || { echo "skip cue: no branch game/01-verb here"; continue; }
      c="$(plant game/01-verb apps/tidewater-dolphin/src/arcade/verb/core.ts "s/this\\.emit\\('dive:start', /void (/" 'the verb no longer publishes dive:start')" || { FAILED=$(( FAILED + 1 )); continue; }
      "$BOXSH" trial --as=fault-cue "$c" | tail -1
      "$BOXSH" play verb-regular --tree=fault-cue --seconds=120 --name=fault-cue > "$ROOT/.local/fault-cue.log" 2>&1
      expect fault-cue 'squat moves had no the cue|squat → the cue' 'no dive:start → a squat with no cue'
      ;;
    *) echo "unknown fault: $f (have: gate, cue)"; FAILED=$(( FAILED + 1 )) ;;
  esac
done
# the scratch trees are removed from the box (their snapshots first)
for t in fault-gate fault-cue; do "$BOXSH" stop --tree="$t" > /dev/null 2>&1; ssh -o BatchMode=yes "${TW_BOX:-box}" "rm -rf tidewater-store/work/$(basename "$ROOT")/trees/$t" 2> /dev/null; done
echo
if [ "$FAILED" = 0 ]; then echo "planted-faults: every planted fault was flagged"; exit 0; fi
echo "planted-faults: $FAILED planted fault(s) were NOT flagged"; exit 1
