#!/usr/bin/env bash
# planted-faults.sh — break the REAL game on purpose, in scratch copies, and require the reports to say so.
#
# (09 Playtest Lab. The everyday proof that the reports catch faults needs no game and no box:
# tests/lab-judge.mjs plants them in made-up records, and tests/lab-pipeline.mjs plants them in a
# small fixture game played through the whole harness. THIS script is the occasional, costly one:
# the same faults in the engine itself, on the box. It is not part of check.sh.)
#
#   tools/playtest/tests/planted-faults.sh [gate] [cue]
#   PLANT_BASE=<commit> tools/playtest/tests/planted-faults.sh [gate] [cue]      both faults planted on THAT commit (an
#          integration candidate: "recovery on real code" is the same commit unplanted, which its acceptance table plays)
#
#   gate   at this worktree's HEAD: the body's signals never reach the dolphin (the gate never opens).
#          A Regular player swims the tour. Required: "working and going nowhere", and a kick that was
#          never counted.
#   cue    on game/01-verb: the verb no longer publishes `dive:start` (the cue of a recognised squat).
#          01's own Regular policy plays. Required: "squat moves had no the cue".
#
# WHAT IT COSTS, AND WHAT IT LEAVES (nothing is removed, here or on the box; since 2026-12-20):
#   - each fault is a commit object no branch points at, written out as a scratch copy of the game
#     (about 110 MB) in a new folder of the Mac's temporary directory;
#   - the box gets a copy of that game under its fingerprint (about 110 MB more, for good), a run
#     folder, and a server that is stopped again by the id it was started with.
# So run it when the judge or the adapter has changed, not on every commit.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BOXSH="$ROOT/tools/playtest/box.sh"
cd "$ROOT"
WANT="${*:-gate cue}"
FAILED=0
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
[ -z "${PLANT_BASE:-}" ] || { git rev-parse --verify --quiet "${PLANT_BASE}^{commit}" > /dev/null || { echo "planted-faults: PLANT_BASE=$PLANT_BASE is not a commit here" >&2; exit 2; }; echo "(both faults are planted on $(git rev-parse --short=8 "$PLANT_BASE"), as commits no branch points at)"; }
WORK="$(mktemp -d "${TMPDIR:-/tmp}/planted-faults.XXXXXX")"     # the scratch copies and logs of this call (left for the system to clear)
mkdir -p "$ROOT/.local/planted"

# plant <base ref> <file> <perl substitution> <message> → prints the commit
plant() {
  local base="$1" file="$2" sub="$3" msg="$4" idx blob tree
  idx="$WORK/index.$RANDOM"
  blob="$(git show "$base:$file" | perl -pe "$sub" | git hash-object -w --stdin)" || return 1
  [ "$blob" != "$(git rev-parse "$base:$file")" ] || { echo "the fault did not apply to $file (the line has changed)" >&2; return 1; }
  GIT_INDEX_FILE="$idx" git read-tree "$base" && GIT_INDEX_FILE="$idx" git update-index --cacheinfo "100644,$blob,$file" && tree="$(GIT_INDEX_FILE="$idx" git write-tree)" || return 1
  git commit-tree "$tree" -p "$(git rev-parse "$base")" -m "PLANTED FAULT (scratch; never merge): $msg"
}
# scratch <commit> <name> → prints the folder holding that commit's game (and its own policies)
scratch() {
  local dir="$WORK/$2"; mkdir -p "$dir"
  git archive "$1" apps/tidewater-dolphin packages docs/arcade/FLAGS.md package.json package-lock.json tsconfig.json tools/playtest/policies | tar -x -C "$dir" || return 1
  printf '%s' "$dir"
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
      c="$(plant "${PLANT_BASE:-HEAD}" apps/tidewater-dolphin/src/arcade/index.ts 's/setBodyGate\(\(\) => !this\.body\.gateClosed\(\)\)/setBodyGate(() => false)/' 'the body gate never opens: nothing the body does reaches the dolphin')" || { FAILED=$(( FAILED + 1 )); continue; }
      d="$(scratch "$c" fault-gate)" || { FAILED=$(( FAILED + 1 )); continue; }
      n="fault-gate-$STAMP"
      "$BOXSH" play tw-tour --from="$d" --persona=regular --seconds=70 --name="$n" > "$ROOT/.local/planted/$n.log" 2>&1; echo "   (fault gate: box.sh exit $?; log .local/planted/$n.log)"
      expect "$n" 'working and going nowhere' 'the gate never opens → stuck'
      expect "$n" 'kick moves had no' 'the gate never opens → a kick with no answer'
      ;;
    cue)
      git rev-parse --verify --quiet "${PLANT_BASE:-game/01-verb}^{commit}" > /dev/null || { echo "skip cue: no commit ${PLANT_BASE:-game/01-verb} here"; FAILED=$(( FAILED + 1 )); continue; }
      c="$(plant "${PLANT_BASE:-game/01-verb}" apps/tidewater-dolphin/src/arcade/verb/core.ts "s/this\\.emit\\('dive:start', /void (/" 'the verb no longer publishes dive:start')" || { FAILED=$(( FAILED + 1 )); continue; }
      d="$(scratch "$c" fault-cue)" || { FAILED=$(( FAILED + 1 )); continue; }
      n="fault-cue-$STAMP"
      "$BOXSH" play verb-regular --from="$d" --seconds=120 --name="$n" > "$ROOT/.local/planted/$n.log" 2>&1; echo "   (fault cue: box.sh exit $?; log .local/planted/$n.log)"
      expect "$n" 'squat moves had no the cue|squat → the cue' 'no dive:start → a squat with no cue'
      ;;
    *) echo "unknown fault: $f (have: gate, cue)"; FAILED=$(( FAILED + 1 )) ;;
  esac
done
echo
echo "(scratch copies of this call: $WORK · nothing was removed here or on the box)"
if [ "$FAILED" = 0 ]; then echo "planted-faults: every planted fault was flagged"; exit 0; fi
echo "planted-faults: $FAILED planted fault(s) were NOT flagged"; exit 1
