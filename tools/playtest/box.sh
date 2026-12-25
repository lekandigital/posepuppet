#!/usr/bin/env bash
# box.sh — the harness on the box, driven from the Mac: one command to play there.
#
# (09 Playtest Lab. Second design, 2026-12-20. The first, of 2026-12-09, kept one copy per worktree,
# froze hard-linked snapshots of it, and removed snapshots, "stale" files, its temporary folder and,
# with `clean`, its whole work area. This one removes nothing and overwrites nothing, anywhere.)
#
# THE ONE COMMAND, from any Tidewater worktree, for any owner:
#
#   /Users/lekan/Dev/tidewater-game/09-lab/tools/playtest/box.sh play <policy> --from=<your worktree> [options …]
#
# plays <policy> against the game of <your worktree> on the box's AMD card and brings the report
# back to <this worktree>/.local/box/<name>/. It reads your worktree and never writes into it.
# Its exit status is the result (see "What comes back"). Options are play.mjs's: --persona=…,
# --capture, --seconds=…, --flags=…, --require=takeoff,soft-arrival, --body='{"stillness":"real"}'.
#
# What it does, each time:
#   1. Fingerprints the source (lib/source.mjs): the game layer of --from (default: this worktree),
#      the harness layer of this worktree, and the policies of --from laid over it.
#   2. Copies a layer to the box only if no copy with that fingerprint is there, into a new folder
#      named by the fingerprint. A copy is made of real files (no hard links), is checked against
#      the SHA-256 of every file before it is used, EVERY time it is used, and is never written again.
#   3. Serves the game from that copy on a free loopback port (127.0.0.1 only), or uses the server
#      already serving exactly that copy.
#   4. Runs the command. play.mjs then asks the server for every source file and asset and compares
#      the bytes it is given with the fingerprinted source; a build that is not the meant one is
#      not played (exit 5).
#   5. Brings reports, sheets, clips and stills back (never over a file already here).
#   6. Stops the server if this command started it and no other run is using it; never anything else.
#
# Commands:
#   box.sh play <policy> [play.mjs options …]     a policy by body
#   box.sh scenario <name> [scenario options …]   a scenario (tools/playtest/scenario.mjs) and its table
#   box.sh check [--smoke] [--play]               tools/arcade/check.sh there
#   box.sh run '<command …>' [--serve]            a command in the box's copy and environment (--serve: with the game served)
#   box.sh sync                                   copy and check the layers only; prints the fingerprints
#   box.sh serve                                  serve the game and leave it up (prints the address)
#   box.sh stop [--all]                           stop the server of this source (--all: every server this runner started), by its id
#   box.sh fetch <name> [--raw] [--video]         bring runs/<name> back (raw records and whole videos only when asked)
#   box.sh status                                 what is on the box, what is running, what space is left
#   box.sh trial --as=<name> <branch> [<branch> …]
#       A separate worktree for a cross-branch test: this worktree's HEAD merged with the branches
#       (computed by git, committed nowhere, no branch moved), checked out detached at
#       ../trial-<name>. A file both sides changed is this worktree's when it is the harness's own
#       (tools/playtest/ outside policies/, tools/arcade/) and the branch's otherwise; each is listed.
#       Then: ../trial-<name>/tools/playtest/box.sh play <policy> …
#   Options of this script: --from=<worktree or its name>  --name=<run folder>  --keep (leave the server up)
#       --policies=<worktree>   take the policies laid over the harness from this tree instead of --from's (a branch's
#                               policies of today against an older build of the same branch)
#
# What comes back (the exit status):
#   0 pass · 1 the game failed the policy · 3 refused (a limit, a folder in use) · 4 inconclusive (no
#   verdict, a required fact missing, an unverified build) · 5 the served build is not the meant one ·
#   6 the harness or the policy broke · 7 the box could not be set up · 2 usage.
#   A status of 0 from this script is a gameplay pass only for `play` and `scenario`.
#
# Nothing is deleted: not a run, not a copy, not a log, not a server's record. Space is checked
# before a copy is made (the box keeps ${TW_BOX_FLOOR_GB:-12} GiB free); `box.sh status` lists what
# there is, and removing any of it is Lekan's decision. Throwaway files (the browser's profile,
# transfer pieces) go to the box's memory disk (/dev/shm), which empties itself.
# The RTX 3090 Ti is never asked: the environment below names the AMD card only.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
BOX="${TW_BOX:-box}"
AREA="${TW_LAB_AREA:-tidewater-store/work/09-lab-r2}"      # relative to the box's home; shared by every worktree that runs this script
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=15 "$BOX")
die() { printf 'box.sh: %s\n' "$*" >&2; exit 2; }
quoted() { local q="" a; for a in "$@"; do q="$q $(printf '%q' "$a")"; done; printf '%s' "$q"; }

cmd="${1:-}"; shift || true
FROM="$ROOT"; KEEP=0; OUTNAME=""; ALL=0; AS=""; RAW=0; VIDEO=0; SERVE=0; POLICIES=""
REST=()
for a in "$@"; do
  case "$a" in
    --from=*) FROM="${a#--from=}" ;;
    --policies=*) POLICIES="${a#--policies=}" ;;
    --keep) KEEP=1 ;;
    --name=*) OUTNAME="${a#--name=}" ;;
    --as=*) AS="${a#--as=}" ;;
    --all) if [ "$cmd" = stop ]; then ALL=1; else REST+=("$a"); fi ;;
    --raw) if [ "$cmd" = fetch ]; then RAW=1; else REST+=("$a"); fi ;;
    --video) if [ "$cmd" = fetch ]; then VIDEO=1; else REST+=("$a"); fi ;;
    --serve) if [ "$cmd" = run ]; then SERVE=1; else REST+=("$a"); fi ;;
    *) REST+=("$a") ;;
  esac
done
[[ -z "$OUTNAME" || "$OUTNAME" =~ ^[A-Za-z0-9][A-Za-z0-9._~+-]*$ ]] || die "a run's name takes letters, digits, dot, dash, underscore, plus, tilde: '$OUTNAME'"
# --from: a path, or the name of a worktree beside this one
if [ ! -d "$FROM" ]; then if [ -d "$(dirname "$ROOT")/$FROM" ]; then FROM="$(dirname "$ROOT")/$FROM"; else die "--from: no such worktree: $FROM"; fi; fi
FROM="$(cd "$FROM" && pwd)"
case "$cmd" in fetch|status|"") ;; stop) [ "$ALL" = 1 ] || [ -d "$FROM/apps/tidewater-dolphin" ] || die "--from: $FROM holds no apps/tidewater-dolphin (stop --from=<the game> or stop --all)" ;; *) [ -d "$FROM/apps/tidewater-dolphin" ] || die "--from: $FROM holds no apps/tidewater-dolphin" ;; esac
if [ "$(dirname "$FROM")" = "$(dirname "$ROOT")" ]; then FROM_LABEL="$(basename "$FROM")"; else FROM_LABEL="$FROM"; fi
if [ -n "$POLICIES" ]; then if [ ! -d "$POLICIES" ] && [ -d "$(dirname "$ROOT")/$POLICIES" ]; then POLICIES="$(dirname "$ROOT")/$POLICIES"; fi; [ -d "$POLICIES/tools/playtest/policies" ] || die "--policies: $POLICIES holds no tools/playtest/policies"; POLICIES="$(cd "$POLICIES" && pwd)"; fi
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-$$"
GFP=""; HFP=""; DFP=""; GN=0; HN=0; LABEL=""; SHIP=""

# ---------------------------------------------------------------- what runs on the box
# (read by bash there after a header of variables; it deletes nothing and overwrites nothing)
read -r -d '' REMOTE_LIB <<'EOF' || true
set -uo pipefail
export PATH="$(ls -d $HOME/.nvm/versions/node/v22*/bin | tail -1):$PATH"
R="$HOME/$AREA"
G="$R/game/$GFP"; T="$R/tree/$GFP-$HFP"; D="$R/deps/$DFP"
SHM="/dev/shm/tw-lab-09"
export TIDEWATER_COORDINATION="$HOME/tidewater-store/work/COORDINATION"   # the play slots of every session playing on the box
export TW_MAC_VOLUME="$HOME/tidewater-store"                                # the disk the harness's limits are read against
export TMPDIR="$SHM/tmp"                                                    # the browser's throwaway profile: memory disk, never the ordinary profile
export PLAYTEST_CHANNEL=chrome
export PLAYTEST_CHROME_ARGS="--use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface"
export VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/radeon_icd.x86_64.json       # the AMD card only
export VK_DRIVER_FILES=$VK_ICD_FILENAMES
export CUDA_VISIBLE_DEVICES=
export PLAYTEST_WHERE=box                                                    # every run's record says where it ran
export PLAYTEST_MIRROR=1 FLY_MIRROR=1                                        # the picture: tools/playtest/lib/mirror.mjs
export PLAYTEST_GAME_DIR="$G" PLAYTEST_SOURCE_TREE="$FROM_LABEL" PLAYTEST_SOURCE_LABEL="$LABEL"
[ -n "${MAN:-}" ] && export PLAYTEST_SOURCE_MANIFEST="$R/manifests/$MAN"
[ -d "$HOME/Dev/posepuppet/public/mediapipe-wasm" ] && export POSEPUPPET_PUBLIC="$HOME/Dev/posepuppet/public"   # read only
mkdir -p "$R"/game "$R"/tree "$R"/deps "$R"/runs "$R"/servers "$R"/manifests "$R"/logs "$SHM/tmp" "$SHM/rsync" "$TIDEWATER_COORDINATION/locks"
avail_gb() { df -BG --output=avail "$HOME" | tail -1 | tr -dc 0-9; }
say() { printf '%s\n' "$*"; }

# a copy is what its list of SHA-256 says, has no file the list does not name, and shares no file with anything (no hard link)
check_copy() { # <folder> <sha list> <count> <what>
  local dir="$1" list="$2" n="$3" what="$4" have links
  ( cd "$dir" && sha256sum --quiet -c "$list" > "$SHM/tmp/check.$$.txt" 2>&1 ) || { say "the $what copy at $dir does NOT match its source: $(grep -c FAILED "$SHM/tmp/check.$$.txt") files differ or are missing; first: $(grep -m3 FAILED "$SHM/tmp/check.$$.txt" | tr '\n' ' ')"; return 1; }
  links="$(cd "$dir" && cut -c67- "$list" | tr '\n' '\0' | xargs -0 stat -c '%h' 2>/dev/null | grep -vc '^1$')"
  [ "$links" = 0 ] || { say "the $what copy at $dir has $links files that are hard links: a copy must share no file"; return 1; }
  return 0
}
count_files() { ( cd "$1" && find . -type f -not -path './apps/tidewater-dolphin/.vite/*' | wc -l | tr -d ' ' ); }

finalize() { # make the copies that have just arrived into their folders, install what they need, and check every layer
  local P
  if [ ! -d "$G" ]; then
    P="$G.part"; [ -d "$P" ] || { say "no game copy arrived at $P"; return 1; }
    check_copy "$P" "$R/manifests/$GFP.game.sha256" "$GN" game || return 1
    [ "$(count_files "$P")" = "$GN" ] || { say "the game copy at $P holds $(count_files "$P") files, its source $GN: not used"; return 1; }
    [ -L "$P/node_modules" ] || ln -s "../../deps/$DFP/node_modules" "$P/node_modules"
    [ -L "$P/apps/tidewater-dolphin/node_modules" ] || ln -s "../../../../deps/$DFP/apps/tidewater-dolphin/node_modules" "$P/apps/tidewater-dolphin/node_modules"
    mv -T "$P" "$G" 2>/dev/null || [ -d "$G" ] || { say "could not name the game copy $G"; return 1; }
    say "game $GFP: copied ($GN files, $(du -sh "$G" | cut -f1))"
  fi
  check_copy "$G" "$R/manifests/$GFP.game.sha256" "$GN" game || return 1
  if [ ! -f "$D/.installed" ]; then
    P="$D.part-$STAMP"; mkdir -p "$P/apps/tidewater-dolphin"
    cp "$G/package.json" "$G/package-lock.json" "$P/" && cp "$G/apps/tidewater-dolphin/package.json" "$G/apps/tidewater-dolphin/package-lock.json" "$P/apps/tidewater-dolphin/" || return 1
    say "installing the packages of lock files $DFP (once; log: $R/logs/npm-ci-$DFP-$STAMP.log) …"
    # the install scripts are not run: the root one fetches the pose model into a folder this copy does not have (the box serves it from POSEPUPPET_PUBLIC)
    ( cd "$P" && nice -n 19 npm ci --ignore-scripts --no-audit --no-fund ) > "$R/logs/npm-ci-$DFP-$STAMP.log" 2>&1 \
      && ( cd "$P/apps/tidewater-dolphin" && nice -n 19 npm ci --ignore-scripts --no-audit --no-fund ) >> "$R/logs/npm-ci-$DFP-$STAMP.log" 2>&1 \
      || { say "npm ci failed: $R/logs/npm-ci-$DFP-$STAMP.log (the unfinished install stays at $P)"; return 1; }
    date -u +%Y-%m-%dT%H:%M:%SZ > "$P/.installed"
    mv -T "$P" "$D" 2>/dev/null || [ -f "$D/.installed" ] || { say "could not name the install $D"; return 1; }
    say "packages $DFP: installed ($(du -sh "$D" | cut -f1))"
  fi
  if [ ! -d "$T" ]; then
    P="$T.part"; [ -d "$P" ] || { say "no harness copy arrived at $P"; return 1; }
    check_copy "$P" "$R/manifests/$HFP.harness.sha256" "$HN" harness || return 1
    [ "$(count_files "$P")" = "$HN" ] || { say "the harness copy at $P holds $(count_files "$P") files, its source $HN: not used"; return 1; }
    local x; for x in apps packages docs node_modules package.json package-lock.json tsconfig.json; do [ -e "$G/$x" ] || [ -L "$G/$x" ] || continue; [ -L "$P/$x" ] || ln -s "../../game/$GFP/$x" "$P/$x"; done
    mv -T "$P" "$T" 2>/dev/null || [ -d "$T" ] || { say "could not name the harness copy $T"; return 1; }
    say "harness $HFP: copied ($HN files, $(du -sh "$T/tools" | cut -f1)) beside game $GFP"
  fi
  check_copy "$T" "$R/manifests/$HFP.harness.sha256" "$HN" harness || return 1
  [ "$(readlink -f "$T/apps")" = "$G/apps" ] || { say "the harness copy $T does not point at game $GFP"; return 1; }
  say "checked on the box: game $GFP ($GN files) and harness $HFP ($HN files) match their source byte for byte; no hard links"
}

SRV=""; SPID=""; PORT=""; STARTED=0
live_server() { # the newest live server of this game copy: sets SRV SPID PORT
  local f pid port g
  for f in $(ls -t "$R/servers/$GFP".*.srv 2>/dev/null); do
    read -r pid port g < "$f" || continue
    kill -0 "$pid" 2>/dev/null || continue
    [ "$(readlink "/proc/$pid/cwd" 2>/dev/null)" = "$G/apps/tidewater-dolphin" ] || continue      # that id is some other process now
    curl -s -o /dev/null --max-time 5 "http://127.0.0.1:$port/" || continue
    SRV="$f"; SPID="$pid"; PORT="$port"; return 0
  done
  return 1
}
ensure_server() {
  if live_server; then say "already serving game $GFP on http://127.0.0.1:$PORT (pid $SPID)"
  else
    local p log pid ok
    for p in $(seq 5500 5599); do
      ss -ltnH "sport = :$p" 2>/dev/null | grep -q . && continue                                   # a free loopback port: never one in use
      log="$R/logs/server-$GFP-$STAMP-$p.log"
      ( cd "$G/apps/tidewater-dolphin" && exec nohup nice -n 10 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$p" --strictPort > "$log" 2>&1 < /dev/null ) &
      pid=$!; ok=0
      for _ in $(seq 1 120); do grep -q "ready in" "$log" 2>/dev/null && { ok=1; break; }; kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
      if [ "$ok" = 1 ]; then SRV="$R/servers/$GFP.$STAMP-$p.srv"; printf '%s %s %s\n' "$pid" "$p" "$GFP" > "$SRV"; SPID="$pid"; PORT="$p"; STARTED=1; break; fi
      grep -qi "already in use" "$log" 2>/dev/null && continue
      say "the server did not start (log: $log): $(tail -3 "$log" | tr '\n' ' ')"; kill -0 "$pid" 2>/dev/null && kill "$pid"; return 1
    done
    [ -n "$PORT" ] || { say "no free port from 5500 to 5599"; return 1; }
    say "serving game $GFP on http://127.0.0.1:$PORT (pid $SPID; log $R/logs/server-$GFP-$STAMP-$PORT.log)"
  fi
  export TIDEWATER_URL="http://127.0.0.1:$PORT" FLY_URL="http://127.0.0.1:$PORT"
}
# a run holds its game's server (a shared lock, let go when the run's processes end); a server is stopped only when nobody holds it
held() { exec 9>>"$R/servers/$GFP.lock"; flock -s 9; ( cd "$T" && nice -n 5 "$@" ); local c=$?; exec 9>&-; return $c; }
stop_server() { # <record>: by its id, only a server this runner started, only when no run holds it
  local pid port g
  read -r pid port g < "$1" || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  [ "$(readlink "/proc/$pid/cwd" 2>/dev/null)" = "$R/game/$g/apps/tidewater-dolphin" ] || return 0
  exec 8>>"$R/servers/$g.lock"
  if flock -xn 8; then kill "$pid" && say "stopped the server of game $g (pid $pid, port $port)"; else say "a run is using the server of game $g (pid $pid, port $port): left running"; fi
  exec 8>&-
}
release_server() { if [ "$STARTED" = 1 ] && [ "${KEEP:-0}" != 1 ]; then stop_server "$SRV"; elif [ -n "$SRV" ]; then say "(the server stays up on port $PORT: box.sh stop --from=$FROM_LABEL when you are done)"; fi; }
EOF

# an experiment's own variables (the prefixes play.mjs writes into a record's "again" line) go to the box with the command
forwarded() { local k; for k in $(compgen -e); do case "$k" in FLY_URL|FLY_MIRROR|FLY_MIRROR_FPS) ;; FLY_*|LAB_*|CUR_*|ROW_*|VERB_*|BIRD_*|UI_*|BAY_*|WT_*|DEEP_*) printf 'export %s=%q\n' "$k" "${!k}" ;; esac; done; }
header() { forwarded; printf 'AREA=%q; GFP=%q; HFP=%q; DFP=%q; GN=%q; HN=%q; STAMP=%q; MAN=%q; FROM_LABEL=%q; LABEL=%q; KEEP=%q\n' "$AREA" "$GFP" "$HFP" "$DFP" "$GN" "$HN" "$STAMP" "${MAN:-}" "$FROM_LABEL" "$LABEL" "$KEEP"; }
remote() { "${SSH[@]}" "bash -s" <<EOF
$(header)
$REMOTE_LIB
$1
EOF
}

# ---------------------------------------------------------------- the source, and its copies on the box
prepare() { # fingerprint the source here; copy to the box whatever layer is not there yet; check every layer there
  SHIP="$(mktemp -d "${TMPDIR:-/tmp}/box-sh.XXXXXX")/ship"            # a few small lists (left where the system keeps its throwaway files)
  node "$HERE/lib/source.mjs" "$FROM" --harness="$ROOT" ${POLICIES:+--policies="$POLICIES"} --ship="$SHIP" > /dev/null || { echo "box.sh: the source could not be fingerprinted" >&2; exit 7; }
  GFP="$(cat "$SHIP/game.fp")"; HFP="$(cat "$SHIP/harness.fp")"; DFP="$(cat "$SHIP/deps.fp")"; GN="$(cat "$SHIP/game.n")"; HN="$(cat "$SHIP/harness.n")"; LABEL="$(cat "$SHIP/line.txt")"
  MAN="$GFP-$HFP.$STAMP.json"
  echo "source: $LABEL"
  local have; have="$(remote 'say "game=$([ -d "$G" ] && echo yes || echo no) tree=$([ -d "$T" ] && echo yes || echo no) avail=$(avail_gb)"')" || { echo "box.sh: the box did not answer" >&2; exit 7; }
  local avail; avail="$(printf '%s' "$have" | sed -n 's/.*avail=\([0-9]*\).*/\1/p')"
  local floor="${TW_BOX_FLOOR_GB:-12}"
  # the lists the box checks its copies against (named by fingerprint: the same name is always the same content), and this command's manifest
  rsync -a --ignore-existing "$SHIP/game.sha256" "$BOX:$AREA/manifests/$GFP.game.sha256"
  rsync -a --ignore-existing "$SHIP/harness.sha256" "$BOX:$AREA/manifests/$HFP.harness.sha256"
  rsync -a --ignore-existing "$SHIP/manifest.json" "$BOX:$AREA/manifests/$MAN"
  case "$have" in *game=no*)
    [ "${avail:-0}" -ge $(( floor + 2 )) ] || { echo "box.sh: refused: $avail GiB free on the box; a new copy of a game wants $(( floor + 2 )) (the box keeps $floor free). Nothing was copied. Ask Lekan what may be moved." >&2; exit 3; }
    rsync -a --files-from="$SHIP/game.list" --temp-dir=/dev/shm/tw-lab-09/rsync "$FROM/" "$BOX:$AREA/game/$GFP.part/" ;;
  esac
  case "$have" in *tree=no*)
    [ "${avail:-0}" -ge "$floor" ] || { echo "box.sh: refused: $avail GiB free on the box (it keeps $floor free). Nothing was copied." >&2; exit 3; }
    rsync -a --files-from="$SHIP/harness.list" --temp-dir=/dev/shm/tw-lab-09/rsync "$ROOT/" "$BOX:$AREA/tree/$GFP-$HFP.part/"
    [ ! -s "$SHIP/overlay.list" ] || rsync -a --files-from="$SHIP/overlay.list" --temp-dir=/dev/shm/tw-lab-09/rsync "$(cat "$SHIP/policies.root")/" "$BOX:$AREA/tree/$GFP-$HFP.part/" ;;
  esac
  remote 'finalize' || { echo "box.sh: the box's copies could not be made or do not match the source: nothing was run" >&2; exit 7; }
}

do_fetch() { # <name>: reports, sheets, clips and stills come back; never over a file already here
  [ $# -gt 0 ] && [ -n "$1" ] || die "usage: box.sh fetch <name> [--raw] [--video]"
  "${SSH[@]}" "test -d $AREA/runs/$1" || { echo "(no run folder $1 on the box: nothing to bring back)"; return 0; }
  local to="${TW_LAB_FETCH:-$ROOT/.local/box}"            # (TW_LAB_FETCH: bring results to another worktree's .local/box, for a frozen copy of the harness)
  mkdir -p "$to/$1"
  # (build-tree: production.mjs's copy of the source and its dist, about 340 MB a run. It stays on the box; its record,
  # build log and dist fingerprints come back. Until 2026-12-25 three of them were fetched to a Mac short of disk.)
  local ex=(--exclude sheet-frames --exclude 'resheet-*' --exclude pieces --exclude build-tree)
  [ "$RAW" = 1 ] || ex+=(--exclude samples.json --exclude player.json --exclude events.json)
  [ "$VIDEO" = 1 ] || ex+=(--exclude 'video.mp4' --exclude 'video-*.mp4' --exclude '*.webm')
  rsync -a --ignore-existing "${ex[@]}" "$BOX:$AREA/runs/$1/" "$to/$1/"
  echo "$to/$1"
}

case "$cmd" in
  sync) prepare ;;
  serve) prepare; KEEP=1; remote 'ensure_server || exit 7; say "it stays up: box.sh stop --from=$FROM_LABEL when you are done"' ;;
  stop)
    if [ "$ALL" = 1 ]; then remote 'n=0; for f in $(ls "$R"/servers/*.srv 2>/dev/null); do stop_server "$f"; n=$(( n + 1 )); done; say "($n server records looked at)"'
    else
      SHIP="$(mktemp -d "${TMPDIR:-/tmp}/box-sh.XXXXXX")/ship"; node "$HERE/lib/source.mjs" "$FROM" --harness="$ROOT" --ship="$SHIP" > /dev/null; GFP="$(cat "$SHIP/game.fp")"; HFP="$(cat "$SHIP/harness.fp")"; DFP="$(cat "$SHIP/deps.fp")"
      remote 'n=0; for f in $(ls "$R/servers/$GFP".*.srv 2>/dev/null); do stop_server "$f"; n=$(( n + 1 )); done; say "($n server records of game $GFP looked at)"'
    fi ;;
  fetch) do_fetch "${REST[@]:-}" ;;
  run)
    [ ${#REST[@]} -gt 0 ] || die "usage: box.sh run '<command …>' [--serve]"
    prepare
    if [ "$SERVE" = 1 ]; then remote 'ensure_server || exit 7
held bash -c '"$(printf '%q' "${REST[*]}")"'; code=$?; release_server; exit $code'
    else remote 'cd "$T" && bash -c '"$(printf '%q' "${REST[*]}")"; fi ;;
  play|scenario|check)
    [ "$cmd" = check ] || [ ${#REST[@]} -gt 0 ] || die "usage: box.sh $cmd <name> [options …]"
    stamp="$(date +%m%dT%H%M%S)"
    code=0; out=""
    prepare
    case "$cmd" in
      play)
        policy="${REST[0]}"; args=("${REST[@]:1}")
        persona=""; for a in ${args[@]+"${args[@]}"}; do case "$a" in --persona=*) persona="-$(printf '%s' "${a#--persona=}" | tr -c 'A-Za-z0-9._\n-' '_')" ;; esac; done
        out="${OUTNAME:-$policy$persona-$stamp}"
        inject="--inject"; for a in ${args[@]+"${args[@]}"}; do [ "$a" = "--no-inject" ] && inject=""; done
        remote '[ -e "$R/runs/'"$out"'" ] && { say "runs/'"$out"' exists: a run never writes into another run'"'"'s folder (give another --name=)"; exit 3; }
ensure_server || exit 7
held node tools/playtest/play.mjs tidewater --policy='"$(printf '%q' "$policy")"' '"$inject"' --out="$R/runs/'"$out"'"'"$(quoted ${args[@]+"${args[@]}"})"'; code=$?
release_server; exit $code' || code=$? ;;
      scenario)
        scen="${REST[0]}"; args=("${REST[@]:1}")
        out="${OUTNAME:-scenario-$scen-$stamp}"
        remote 'ensure_server || exit 7
held node tools/playtest/scenario.mjs '"$(printf '%q' "$scen")"' --out="$R/runs/'"$out"'"'"$(quoted ${args[@]+"${args[@]}"})"'; code=$?
release_server; exit $code' || code=$? ;;
      check)
        need=0; for a in ${REST[@]+"${REST[@]}"}; do case "$a" in --smoke|--play) need=1 ;; esac; done
        if [ "$need" = 1 ]; then remote 'ensure_server || exit 7
held tools/arcade/check.sh'"$(quoted ${REST[@]+"${REST[@]}"})"'; code=$?
release_server; exit $code' || code=$?
        else remote 'cd "$T" && nice -n 5 tools/arcade/check.sh'"$(quoted ${REST[@]+"${REST[@]}"})" || code=$?; fi ;;
    esac
    [ -z "$out" ] || [ "$code" = 7 ] || do_fetch "$out" || true
    exit "$code" ;;
  trial)
    [ ${#REST[@]} -gt 0 ] && [ -n "$AS" ] || die "usage: box.sh trial --as=<name> <branch> [<branch> …]"
    [[ "$AS" =~ ^[a-z0-9][a-z0-9._-]*$ ]] || die "a trial's name takes lowercase letters, digits, dot, dash, underscore: '$AS'"
    dest="$(dirname "$ROOT")/trial-$AS"
    [ ! -e "$dest" ] || die "$dest exists: a trial worktree is never remade in place (choose another --as=)"
    cd "$ROOT"
    [ -z "$(git status --short)" ] || echo "note: the trial is of HEAD ($(git rev-parse --short HEAD)); $(git status --short | wc -l | tr -d ' ') uncommitted files are not in it"
    cur="$(git rev-parse HEAD)"; kept=""; said="$(git rev-parse --abbrev-ref HEAD) ($(git rev-parse --short HEAD))"
    idxdir="$(mktemp -d "${TMPDIR:-/tmp}/box-sh-index.XXXXXX")"; k=0
    for ref in "${REST[@]}"; do
      git rev-parse --verify --quiet "$ref^{commit}" > /dev/null || die "'$ref' is not a commit here"
      merged="$(git merge-tree --write-tree --name-only "$cur" "$ref")" || true      # exit 1 = conflicts: listed after the tree
      tree="$(printf '%s\n' "$merged" | sed -n 1p)"
      conflicts="$(printf '%s\n' "$merged" | sed -n '2,/^$/p' | sed '/^$/d')"
      git cat-file -e "$tree^{tree}" 2> /dev/null || die "no merged tree for $ref: $merged"
      if [ -n "$conflicts" ]; then
        # a file both sides changed: the harness's own from what is in hand (this worktree), anything else from the branch
        k=$(( k + 1 )); idx="$idxdir/index.$k"; GIT_INDEX_FILE="$idx" git read-tree "$tree"
        while IFS= read -r f; do
          [ -n "$f" ] || continue
          case "$f" in tools/playtest/policies/*) side="$ref" ;; tools/playtest/*|tools/arcade/*) side="$cur" ;; *) side="$ref" ;; esac
          if entry="$(git ls-tree "$side" -- "$f" | sed -n 1p)" && [ -n "$entry" ]; then
            mode="$(printf '%s' "$entry" | awk '{print $1}')"; blob="$(printf '%s' "$entry" | awk '{print $3}')"
            GIT_INDEX_FILE="$idx" git update-index --add --cacheinfo "$mode,$blob,$f"
          else GIT_INDEX_FILE="$idx" git update-index --force-remove -- "$f"; fi
          kept="$kept $f<=$( [ "$side" = "$cur" ] && echo lab || echo "$ref" )"
        done <<< "$conflicts"
        tree="$(GIT_INDEX_FILE="$idx" git write-tree)"
      fi
      cur="$(git commit-tree "$tree" -p "$cur" -p "$(git rev-parse "$ref")" -m "trial merge with $ref (for a test; on no branch; made by tools/playtest/box.sh)")"
      said="$said + $ref ($(git rev-parse --short "$ref"))"
    done
    git worktree add --detach "$dest" "$cur" > /dev/null
    printf 'trial merge: %s%s\ncommit %s (on no branch)\n' "$said" "${kept:+; files both sides changed, taken from:$kept}" "$cur" > "$dest/.trial.txt"
    echo "trial worktree: $dest"
    cat "$dest/.trial.txt"
    echo "play it:  $dest/tools/playtest/box.sh play <policy> …   (it is a worktree like any other; removing it is Lekan's decision)" ;;
  status)
    remote '
say "area: $R"
for g in "$R"/game/*; do [ -d "$g" ] || continue; say "game $(basename "$g"): $(du -sh "$g" 2>/dev/null | cut -f1)"; done
say "harness copies: $(ls "$R/tree" 2>/dev/null | wc -l | tr -d " ") · installs: $(ls "$R/deps" 2>/dev/null | tr "\n" " ")"
for f in $(ls "$R"/servers/*.srv 2>/dev/null); do read -r pid port g < "$f"; kill -0 "$pid" 2>/dev/null && [ "$(readlink "/proc/$pid/cwd" 2>/dev/null)" = "$R/game/$g/apps/tidewater-dolphin" ] && say "serving game $g on http://127.0.0.1:$port (pid $pid)"; done
say "slots held: $(ls "$TIDEWATER_COORDINATION/locks" 2>/dev/null | tr "\n" " ")"
say "lab area: $(du -sh "$R" 2>/dev/null | cut -f1) · store: $(du -sh "$HOME/tidewater-store" | cut -f1) · disk free: $(avail_gb) GiB · memory disk used by the lab: $(du -sh "$SHM" 2>/dev/null | cut -f1)"
say "load: $(cut -d" " -f1-3 /proc/loadavg) · RTX: $(nvidia-smi --query-gpu=utilization.gpu,memory.used --format=csv,noheader 2>/dev/null)"
say "newest runs:"; ls -t "$R/runs" 2>/dev/null | head -12' ;;
  *) sed -n '2,56p' "$0"; exit 2 ;;
esac
