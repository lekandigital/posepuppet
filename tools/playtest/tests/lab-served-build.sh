#!/usr/bin/env bash
# lab-served-build.sh — with the REAL game on the box: is a deliberately changed build the one that is
# served, and is a server that serves something else refused? (09 Playtest Lab, 2026-12-20)
#
# On 2026-12-09 a runner served a stale snapshot for six runs, because the marker that said what was
# served was a hard link to the file it was compared with. Nothing here reads a marker FILE:
#   1. a scratch copy of this worktree's game gets one line in its compiled entry (src/main.ts): a random
#      number put on the page (a number and nothing else: no machine, no user, no path);
#   2. box.sh copies it under its own fingerprint, serves it, and play.mjs (a) hashes every served file
#      against the fingerprinted source and (b) reads the number back out of the RUNNING page: required: both;
#   3. independently of the harness, the box asks the server for the compiled module with curl and looks
#      for the number in what comes back: required: found once;
#   4. the same policy is then pointed at THAT server with the fingerprint of the UNCHANGED game (a stale
#      server, by construction): required: refused before anything is played (exit 5), naming src/main.ts;
#   5. the unchanged game, served from its own copy, has no number on its page: required: "none".
#
# What it costs and leaves (nothing is removed, here or on the box): a scratch copy of the game in a new
# folder of the Mac's temporary directory (about 110 MB) and a copy on the box under its fingerprint
# (about 110 MB, for good); four short runs; the server it started is stopped by its own id.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BOXSH="$ROOT/tools/playtest/box.sh"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NONCE="$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/lab-served-build.XXXXXX")"
OUT="${TW_LAB_FETCH:-$ROOT/.local/box}"
FAILED=0
ok() { if [ "$1" = 0 ]; then echo "ok   $2"; else FAILED=$(( FAILED + 1 )); echo "FAIL $2${3:+ — $3}"; fi; }
field() { node -e 'try { const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const v = process.argv[2].split(".").reduce((o, k) => (o == null ? o : o[k]), j); console.log(typeof v === "object" ? JSON.stringify(v) : String(v)); } catch { console.log("no record"); }' "$1" "$2"; }

# 1. the scratch copy, with the number in its compiled entry
cd "$ROOT"
SCRATCH="$WORK/changed-game"; mkdir -p "$SCRATCH"
git archive HEAD apps/tidewater-dolphin packages docs/arcade/FLAGS.md package.json package-lock.json tsconfig.json | tar -x -C "$SCRATCH" || { echo "could not make the scratch copy"; exit 2; }
printf '\n// lab-served-build.sh: a random number for one test of which build is served (nothing else is in it)\n( window as unknown as Record<string, unknown> ).__LAB_BUILD_MARKER = %s;\n' "'$NONCE'" >> "$SCRATCH/apps/tidewater-dolphin/src/main.ts"
echo "the changed build's number: $NONCE (scratch copy: $SCRATCH)"

# 2. the changed build is copied, served, checked byte for byte, and its number read from the running page
A="served-changed-$STAMP"
LAB_MARKER="$NONCE" "$BOXSH" play lab-build-marker --from="$SCRATCH" --name="$A" --keep > "$WORK/a.log" 2>&1; code=$?
ok "$( [ "$code" = 0 ] && echo 0 || echo 1 )" "the changed build was served and played (exit $code)" "$(tail -2 "$WORK/a.log" | tr '\n' ' ' | cut -c1-200)"
ok "$( [ "$(field "$OUT/$A/run.json" served.verified)" = true ] && echo 0 || echo 1 )" "  every served file matched the changed source ($(field "$OUT/$A/run.json" served.checked) files, served $(field "$OUT/$A/run.json" served.sha))"
ok "$( [ "$(field "$OUT/$A/run.json" analysis.score.'marker in the running page')" = "$NONCE" ] && echo 0 || echo 1 )" "  the number read from the RUNNING page is the changed build's ($(field "$OUT/$A/run.json" analysis.score.'marker in the running page'))"
GAME_CHANGED="$(field "$OUT/$A/run.json" source.game)"

# 3. independently of the harness: the compiled module, asked for with curl on the box
"$BOXSH" run 'curl -s "$TIDEWATER_URL/src/main.ts" | grep -c "__LAB_BUILD_MARKER = .'"$NONCE"'" ; echo "url $TIDEWATER_URL"' --serve --from="$SCRATCH" > "$WORK/c.log" 2>&1
ok "$( grep -qx 1 "$WORK/c.log" && echo 0 || echo 1 )" "  curl on the box finds the number once in the compiled module the server gives ($(grep '^url ' "$WORK/c.log" | cut -c5-))" "$(tail -3 "$WORK/c.log" | tr '\n' ' ' | cut -c1-200)"
URL_CHANGED="$(grep '^url ' "$WORK/c.log" | cut -c5-)"

# 4. a stale server by construction: the UNCHANGED game is meant, the changed game's server is what answers
B="served-stale-$STAMP"
"$BOXSH" run 'TIDEWATER_URL='"$URL_CHANGED"' node tools/playtest/play.mjs tidewater --policy=lab-build-marker --inject --out="$HOME/'"${TW_LAB_AREA:-tidewater-store/work/09-lab-r2}"'/runs/'"$B"'"; echo "play exit $?"' > "$WORK/b.log" 2>&1
"$BOXSH" fetch "$B" > /dev/null 2>&1
ok "$( grep -q 'play exit 5' "$WORK/b.log" && echo 0 || echo 1 )" "a server that serves another build than the one meant is refused before anything is played (exit 5)" "$(grep -E 'play exit|refused' "$WORK/b.log" | tr '\n' ' ' | cut -c1-240)"
ok "$( field "$OUT/$B/run.json" served.different | grep -q 'apps/tidewater-dolphin/src/main.ts' && echo 0 || echo 1 )" "  and the file that differs is named: $(field "$OUT/$B/run.json" served.different)"
ok "$( [ ! -e "$OUT/$B/report.md" ] && echo 0 || echo 1 )" "  nothing was played: there is a record of the refusal and no report"

# 5. the unchanged game, from its own copy, has no number
C="served-unchanged-$STAMP"
LAB_MARKER=none "$BOXSH" play lab-build-marker --name="$C" > "$WORK/d.log" 2>&1; code=$?
ok "$( [ "$code" = 0 ] && [ "$(field "$OUT/$C/run.json" analysis.score.'marker in the running page')" = none ] && echo 0 || echo 1 )" "the unchanged game, served from its own copy, has no number on its page (exit $code)" "$(tail -2 "$WORK/d.log" | tr '\n' ' ' | cut -c1-200)"
ok "$( [ "$(field "$OUT/$C/run.json" source.game)" != "$GAME_CHANGED" ] && echo 0 || echo 1 )" "  the two games have different fingerprints ($(field "$OUT/$C/run.json" source.game) unchanged, $GAME_CHANGED changed)"

# the server this script asked to be kept is stopped again, by the id it was started with (nothing else is touched)
"$BOXSH" stop --from="$SCRATCH" 2>&1 | tail -2
echo
echo "(logs and the scratch copy: $WORK · runs: $A, $B, $C · nothing was removed here or on the box)"
if [ "$FAILED" = 0 ]; then echo "lab-served-build: the changed build was served, proven three ways; a stale server was refused"; exit 0; fi
echo "lab-served-build: $FAILED check(s) FAILED"; exit 1
