#!/usr/bin/env bash
# store.sh — the store on the box: the one place there this work may write (box:~/tidewater-store).
#
# The Mac is where the game is built and run; it holds the working set. The store holds what does
# not have to be on the Mac: a second copy of every backup bundle, kept clips and run videos beyond
# a record folder's 25 MB, masters and candidates that never ship, and conversion work. Nothing the
# game loads at run time ever comes from it.
#
#   store.sh status                         both machines against their limits
#   store.sh preflight [wave|capture|run] [--local]
#                                           exit 0 when the limits allow it; a plain message and exit 1
#                                           when they do not; exit 3 when the box cannot be reached
#                                           (--local checks only the Mac)
#   store.sh push <file|folder> <place> [--owner=<nn-name>] [--remove-local]
#                                           copy, verify by SHA-256 at both ends, record in MANIFEST.tsv.
#                                           <place> is a folder in the store: bundles, evidence/<nn-name>,
#                                           work/<nn-name>, assets/<nn-name>, builds, showreel, recordings.
#                                           --remove-local deletes the local copy after it has verified,
#                                           and only for output you generated (see below)
#   store.sh pull <path in store> <local folder>
#   store.sh ls [<place>]                   what is stored, from the manifest
#   store.sh verify [<place>]               re-hash stored files against the manifest
#   store.sh rm <path in store> --owner=<nn-name>
#                                           delete stored files you own (the manifest's owner must match),
#                                           and anything under work/<nn-name>/
#   store.sh box-run [--owner=<nn-name>] [--timeout=<s>] -- <command ...>
#                                           one command in the store's work/<nn-name>/ at the lowest CPU and
#                                           disk priority, on four cores, never the GPU, refused when the box is busy
#   store.sh init                           create the store's folders and README (Keel ran this once)
#
# Rules it enforces: the store never exceeds its size limit; the box is never taken below its floor
# of writable space; transfers wait while a performance measurement has the Mac; paths have no
# spaces; every command says so plainly and exits 3 when the box cannot be reached. Limits are in
# tools/arcade/limits.env (an environment variable of the same name overrides a line).

set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ---- limits: environment first, then the file
while IFS='=' read -r k v; do
  [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || continue
  if eval "[ -z \"\${$k+x}\" ]"; then printf -v "$k" '%s' "$v"; fi
done < "$HERE/limits.env"

SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=8 -o ServerAliveInterval=15 -o ServerAliveCountMax=4)
RSH="ssh ${SSH_OPTS[*]}"
PLACES='bundles|evidence|work|assets|builds|showreel|recordings'
GIB=1073741824

say() { printf '%s\n' "$*"; }
die() { printf 'store.sh: %s\n' "$*" >&2; exit "${2:-1}"; }
gib() { awk -v b="$1" 'BEGIN { printf "%.1f", b / 1073741824 }'; }
human() { awk -v b="$1" 'BEGIN { if (b >= 1073741824) printf "%.2f GiB", b / 1073741824; else if (b >= 1048576) printf "%.1f MB", b / 1048576; else printf "%.0f KB", b / 1024 }'; }
lt() { awk -v a="$1" -v b="$2" 'BEGIN { exit !(a < b) }'; }

mac_free_bytes() { df -k "$TW_MAC_VOLUME" | awk 'NR == 2 { printf "%.0f", $4 * 1024 }'; }
mac_swap_mb() { sysctl -n vm.swapusage 2>/dev/null | sed -n 's/.*used = \([0-9.]*\)M.*/\1/p'; }
mac_mem_free() { sysctl -n kern.memorystatus_level 2>/dev/null || echo '?'; }

box() { ssh "${SSH_OPTS[@]}" "$TW_BOX_HOST" "$@"; }
box_reachable() { box true >/dev/null 2>&1; }
need_box() {
  box_reachable || die "the box cannot be reached (ssh $TW_BOX_HOST). Nothing was copied or changed; local files are untouched. The game and its checks do not need the box: carry on, and try again later." 3
}
# one line: <writable bytes> <store bytes> <load1> <cores> <files in manifest>
box_facts() {
  box bash -s <<EOF
S="\$HOME/$TW_STORE_DIR"
avail=\$(df --output=avail -B1 "\$HOME" | tail -1 | tr -d ' ')
size=0; n=0
if [ -d "\$S" ]; then size=\$(du -sb "\$S" | cut -f1); [ -f "\$S/MANIFEST.tsv" ] && n=\$(( \$(wc -l < "\$S/MANIFEST.tsv") - 1 )); fi
echo "\$avail \$size \$(cut -d' ' -f1 /proc/loadavg) \$(nproc) \$n"
EOF
}

valid_place() { [[ "$1" =~ ^($PLACES)(/[A-Za-z0-9._-]+)*$ ]]; }
valid_store_path() { [[ "$1" =~ ^($PLACES)(/[A-Za-z0-9._-]+)+$ ]]; }

# hold a transfer lock for the life of this script (waits while a measurement has the machine)
take_transfer_lock() {
  LOCK_FILE="$(node "$HERE/lib/locks.mjs" transfer --pid=$$ --label="$1")" || die "could not take a transfer lock"
  trap 'rm -f "$LOCK_FILE"' EXIT
}

# ------------------------------------------------------------------ status / preflight

cmd_status() {
  local free; free=$(mac_free_bytes)
  say "Mac    $(gib "$free") GiB free on $TW_MAC_VOLUME (start a wave at $TW_MAC_WAVE_GB, capture at $TW_MAC_CAPTURE_GB, run at $TW_MAC_RUN_GB) · swap in use $(mac_swap_mb) MB · memory free $(mac_mem_free)%"
  node "$HERE/lib/locks.mjs" status | sed 's/^/       /'
  if ! box_reachable; then say "Box    cannot be reached (ssh $TW_BOX_HOST). The game and its checks do not need it."; return 3; fi
  local avail size load cores n
  read -r avail size load cores n <<<"$(box_facts)"
  say "Box    $(gib "$avail") GiB writable (floor $TW_BOX_FLOOR_GB) · load $load on $cores cores (box-run refused above $TW_BOX_MAX_LOAD)"
  say "Store  $(gib "$size") GiB of $TW_STORE_MAX_GB GiB · $n files · $TW_BOX_HOST:~/$TW_STORE_DIR"
}

cmd_preflight() {
  local tier=wave local_only=0 a
  for a in "$@"; do case "$a" in --local) local_only=1 ;; wave|capture|run) tier=$a ;; *) die "preflight: unknown argument $a" 2 ;; esac; done
  local need; case "$tier" in wave) need=$TW_MAC_WAVE_GB ;; capture) need=$TW_MAC_CAPTURE_GB ;; run) need=$TW_MAC_RUN_GB ;; esac
  local free; free=$(gib "$(mac_free_bytes)")
  if lt "$free" "$need"; then
    case "$tier" in
      wave) die "REFUSED: the Mac has $free GiB free and a wave needs $need. Restart the Mac (swap usually holds the missing space), close Chrome, then check again." ;;
      capture) die "REFUSED: the Mac has $free GiB free and a captured run needs $need. Push kept videos to the store with --remove-local, delete frames and builds you generated, or run uncaptured." ;;
      run) die "REFUSED: the Mac has $free GiB free and any game run needs $need. Free what you generated; if that is not enough, write to COORDINATION/LEKAN.md and wait." ;;
    esac
  fi
  say "ok  Mac: $free GiB free (needs $need to $([ "$tier" = wave ] && echo 'start a wave' || echo "$tier"))"
  [ "$local_only" = 1 ] && return 0
  need_box
  local avail size load cores n
  read -r avail size load cores n <<<"$(box_facts)"
  if lt "$(gib "$avail")" "$TW_BOX_FLOOR_GB"; then die "REFUSED: the box has $(gib "$avail") GiB writable, under its floor of $TW_BOX_FLOOR_GB. The store takes nothing until space returns; kept files wait on the Mac."; fi
  if lt "$TW_STORE_MAX_GB" "$(gib "$size")"; then die "REFUSED: the store holds $(gib "$size") GiB, over its limit of $TW_STORE_MAX_GB."; fi
  say "ok  box: $(gib "$avail") GiB writable (floor $TW_BOX_FLOOR_GB) · store $(gib "$size") of $TW_STORE_MAX_GB GiB"
}

# ------------------------------------------------------------------ push

generated_location() {
  # may a local copy here be deleted by --remove-local? Only output locations, never tracked files.
  local p="$1" top
  case "$p" in
    "$TW_GAME_ROOT"/*|/tmp/*|/private/tmp/*|"${TMPDIR:-/nonexistent}"*) ;;
    "$TW_BUNDLE_DIR"/tidewater-*.bundle) return 0 ;;
    *) return 1 ;;
  esac
  top="$(git -C "$(dirname "$p")" rev-parse --show-toplevel 2>/dev/null || true)"
  if [ -n "$top" ] && [ -n "$(git -C "$top" ls-files -- "$p" | head -1)" ]; then return 1; fi
  return 0
}

cmd_push() {
  local src="" place="" owner="" remove=0 a
  for a in "$@"; do
    case "$a" in
      --remove-local) remove=1 ;;
      --owner=*) owner="${a#--owner=}" ;;
      -*) die "push: unknown option $a" 2 ;;
      *) if [ -z "$src" ]; then src="$a"; elif [ -z "$place" ]; then place="${a%/}"; else die "push: too many arguments" 2; fi ;;
    esac
  done
  [ -n "$src" ] && [ -n "$place" ] || die "usage: store.sh push <file|folder> <place> [--owner=<nn-name>] [--remove-local]" 2
  [ -e "$src" ] || die "push: $src does not exist"
  valid_place "$place" || die "push: '$place' is not a place in the store. Use one of: bundles, evidence/<nn-name>, work/<nn-name>, assets/<nn-name>, builds, showreel, recordings (letters, digits, dot, dash, underscore; no spaces)"
  src="$(cd "$(dirname "$src")" && pwd -P)/$(basename "$src")"
  local parent base; parent="$(dirname "$src")"; base="$(basename "$src")"
  if [ -z "$owner" ]; then
    case "$place" in evidence/*|work/*|assets/*) owner="$(printf '%s' "$place" | cut -d/ -f2)" ;; esac
    [ -n "$owner" ] || owner="$(basename "$(git -C "$parent" rev-parse --show-toplevel 2>/dev/null || echo unknown)")"
  fi
  [[ "$owner" =~ ^[A-Za-z0-9._-]+$ ]] || die "push: owner '$owner' has characters the manifest does not take"

  # the files, relative to the parent, with sizes and checksums
  local list; list="$(mktemp -t tw-store.XXXXXX)"
  ( cd "$parent" && find "$base" -type f ! -name .DS_Store | LC_ALL=C sort ) > "$list.names"
  [ -s "$list.names" ] || { rm -f "$list" "$list.names"; die "push: nothing to copy in $src"; }
  if grep -q '[^A-Za-z0-9._/-]' "$list.names"; then
    local bad; bad="$(grep '[^A-Za-z0-9._/-]' "$list.names" | head -3)"
    rm -f "$list" "$list.names"
    die "push: names in the store take letters, digits, dot, dash and underscore only. Rename first: $bad"
  fi
  local total=0 f sz sum
  while IFS= read -r f; do
    sz=$(stat -f %z "$parent/$f"); sum=$(shasum -a 256 "$parent/$f" | cut -d' ' -f1)
    printf '%s\t%s\t%s\n' "$place/$f" "$sz" "$sum" >> "$list"
    total=$(( total + sz ))
  done < "$list.names"

  need_box
  local avail size load cores n
  read -r avail size load cores n <<<"$(box_facts)"
  if [ $(( size + total )) -gt $(( TW_STORE_MAX_GB * GIB )) ]; then rm -f "$list" "$list.names"; die "REFUSED: the store holds $(gib "$size") GiB and this would add $(human "$total"), over its limit of $TW_STORE_MAX_GB GiB. Nothing was copied."; fi
  if [ $(( avail - total )) -lt $(( TW_BOX_FLOOR_GB * GIB )) ]; then rm -f "$list" "$list.names"; die "REFUSED: the box has $(gib "$avail") GiB writable and this copy of $(human "$total") would take it under its floor of $TW_BOX_FLOOR_GB GiB. Nothing was copied; the file waits on the Mac."; fi

  take_transfer_lock "push $place/$base"
  box "mkdir -p \"\$HOME/$TW_STORE_DIR/$place\""
  # options the Mac's openrsync accepts; ownership and permissions are left to the box
  rsync -rt -e "$RSH" "$src" "$TW_BOX_HOST:$TW_STORE_DIR/$place/" || { rm -f "$list" "$list.names"; die "push: the copy failed (rsync). The local file is untouched."; }

  # verify at the far end against the checksums taken here, then record
  local stamp; stamp="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  {
    cat <<'EOS'
set -euo pipefail
cd "$STORE"
tmp=$(mktemp)
cat > "$tmp" <<'LIST'
EOS
    cat "$list"
    cat <<'EOS'
LIST
bad=0
while IFS=$'\t' read -r path size sum; do
  [ -f "$path" ] || { echo "missing on the box: $path" >&2; bad=1; continue; }
  got=$(sha256sum "$path" | cut -d' ' -f1)
  [ "$got" = "$sum" ] || { echo "checksum differs on the box: $path" >&2; bad=1; }
done < "$tmp"
[ "$bad" = 0 ] || { rm -f "$tmp"; exit 9; }
(
  flock 9
  [ -f MANIFEST.tsv ] || printf 'path\tsize\tsha256\tdate\towner\n' > MANIFEST.tsv
  keep=$(mktemp)
  awk -F'\t' 'NR == FNR { drop[$1] = 1; next } !($1 in drop)' "$tmp" MANIFEST.tsv > "$keep"
  awk -F'\t' -v d="$STAMP" -v o="$OWNER" '{ printf "%s\t%s\t%s\t%s\t%s\n", $1, $2, $3, d, o }' "$tmp" >> "$keep"
  cat "$keep" > MANIFEST.tsv
  rm -f "$keep"
) 9> .manifest.lock
rm -f "$tmp"
EOS
  } > "$list.remote"
  if ! box "STORE=\"\$HOME/$TW_STORE_DIR\" STAMP=$stamp OWNER=$owner bash -s" < "$list.remote"; then
    rm -f "$list" "$list.names" "$list.remote"
    die "push: the copy on the box did NOT verify. The local file is untouched and nothing was recorded. Run the push again."
  fi
  rm -f "$list.remote"

  say "stored and verified (SHA-256 at both ends), owner $owner:"
  awk -F'\t' '{ printf "  %-64s %10.1f KB  %s\n", $1, $2 / 1024, substr($3, 1, 12) }' "$list"
  say "  total $(human "$total") · on the box: ~/$TW_STORE_DIR/$place/ · in Finder: /Volumes/Server/home/o/$TW_STORE_DIR/$place/"

  if [ "$remove" = 1 ]; then
    if generated_location "$src"; then
      while IFS= read -r f; do rm -f "$parent/$f"; done < "$list.names"
      [ -d "$src" ] && find "$src" -depth -type d -empty -delete 2>/dev/null || true
      say "local copy removed: $src"
    else
      say "local copy KEPT: --remove-local only deletes generated output under $TW_GAME_ROOT, a temporary folder or a tidewater-*.bundle, and never a file tracked by git. For anything of Lekan's, write the delete command for him in COORDINATION/LEKAN.md."
    fi
  fi
  rm -f "$list" "$list.names"
}

# ------------------------------------------------------------------ pull / ls / verify

cmd_pull() {
  local path="${1:-}" dest="${2:-}"
  [ -n "$path" ] && [ -n "$dest" ] || die "usage: store.sh pull <path in store> <local folder>" 2
  path="${path%/}"
  valid_store_path "$path" || die "pull: '$path' is not a path in the store"
  need_box
  local want; want="$(box "cd \"\$HOME/$TW_STORE_DIR\" && awk -F'\t' -v p='$path' 'NR > 1 && (\$1 == p || index(\$1, p \"/\") == 1)' MANIFEST.tsv" || true)"
  [ -n "$want" ] || die "pull: nothing recorded under $path (see: store.sh ls)"
  local total; total=$(printf '%s\n' "$want" | awk -F'\t' '{ s += $2 } END { printf "%.0f", s }')
  if [ $(( $(mac_free_bytes) - total )) -lt $(( TW_MAC_RUN_GB * GIB )) ]; then die "REFUSED: pulling $(human "$total") would take the Mac under $TW_MAC_RUN_GB GiB free."; fi
  mkdir -p "$dest"
  dest="$(cd "$dest" && pwd -P)"
  take_transfer_lock "pull $path"
  rsync -rt -e "$RSH" "$TW_BOX_HOST:$TW_STORE_DIR/$path" "$dest/" || die "pull: the copy failed (rsync)."
  local parent_in_store; parent_in_store="$(dirname "$path")"
  local bad=0 p sz sum rest got
  while IFS=$'\t' read -r p sz sum rest; do
    local rel="${p#"$parent_in_store"/}"
    got="$(shasum -a 256 "$dest/$rel" 2>/dev/null | cut -d' ' -f1)"
    if [ "$got" != "$sum" ]; then say "checksum differs: $dest/$rel"; bad=1; fi
  done <<<"$want"
  [ "$bad" = 0 ] || die "pull: what arrived does NOT match the manifest. Do not use it; pull again."
  say "pulled and verified against the manifest: $(printf '%s\n' "$want" | wc -l | tr -d ' ') files, $(human "$total") → $dest/$(basename "$path")"
}

cmd_ls() {
  local place="${1:-}"; place="${place%/}"
  [ -z "$place" ] || valid_place "$place" || die "ls: '$place' is not a place in the store"
  need_box
  box "cd \"\$HOME/$TW_STORE_DIR\" 2>/dev/null && [ -f MANIFEST.tsv ] && awk -F'\t' -v p='$place' 'NR > 1 && (p == \"\" || \$1 == p || index(\$1, p \"/\") == 1) { printf \"%10.1f KB  %s  %-14s %s\n\", \$2 / 1024, \$4, \$5, \$1; n++; s += \$2 } END { printf \"%d files, %.1f MB\n\", n, s / 1048576 }' MANIFEST.tsv" || say "the store is empty (or was never initialised: store.sh init)"
}

cmd_verify() {
  local place="${1:-}"; place="${place%/}"
  [ -z "$place" ] || valid_place "$place" || die "verify: '$place' is not a place in the store"
  need_box
  box "cd \"\$HOME/$TW_STORE_DIR\" && awk -F'\t' -v p='$place' 'NR > 1 && (p == \"\" || \$1 == p || index(\$1, p \"/\") == 1) { print \$3 \"  \" \$1 }' MANIFEST.tsv | nice -n 19 ionice -c3 sha256sum -c --quiet && echo 'every stored file matches the manifest'" || die "verify: some stored files do not match the manifest (listed above)"
}

cmd_rm() {
  local path="" owner="" a
  for a in "$@"; do case "$a" in --owner=*) owner="${a#--owner=}" ;; -*) die "rm: unknown option $a" 2 ;; *) path="${a%/}" ;; esac; done
  [ -n "$path" ] && [ -n "$owner" ] || die "usage: store.sh rm <path in store> --owner=<nn-name>" 2
  valid_store_path "$path" || die "rm: '$path' is not a path in the store"
  [[ "$owner" =~ ^[A-Za-z0-9._-]+$ ]] || die "rm: bad owner"
  need_box
  box "STORE=\"\$HOME/$TW_STORE_DIR\" P=$path OWNER=$owner bash -s" <<'EOS'
set -euo pipefail
cd "$STORE"
(
  flock 9
  # recorded files under the path: every one must be the caller's
  other=$(awk -F'\t' -v p="$P" -v o="$OWNER" 'NR > 1 && ($1 == p || index($1, p "/") == 1) && $5 != o' MANIFEST.tsv | wc -l)
  if [ "$other" -gt 0 ]; then echo "REFUSED: $other file(s) under $P belong to another owner. Delete only what you stored." >&2; exit 8; fi
  mine=$(awk -F'\t' -v p="$P" 'NR > 1 && ($1 == p || index($1, p "/") == 1) { print $1 }' MANIFEST.tsv)
  n=0
  if [ -n "$mine" ]; then while IFS= read -r f; do rm -f -- "$f"; n=$(( n + 1 )); done <<<"$mine"; fi
  keep=$(mktemp)
  awk -F'\t' -v p="$P" 'NR == 1 || !($1 == p || index($1, p "/") == 1)' MANIFEST.tsv > "$keep"
  cat "$keep" > MANIFEST.tsv; rm -f "$keep"
  # unrecorded scratch: only inside the caller's own work folder
  case "$P" in work/"$OWNER"|work/"$OWNER"/*) [ -e "$P" ] && rm -rf -- "$P" ;; esac
  [ -d "$P" ] && find "$P" -depth -type d -empty -delete 2>/dev/null || true
  echo "removed $n recorded file(s) under $P"
) 9> .manifest.lock
EOS
}

# ------------------------------------------------------------------ box-run

cmd_box_run() {
  local owner="" timeout_s="$TW_BOX_RUN_TIMEOUT_S" a
  while [ $# -gt 0 ]; do
    a="$1"; shift
    case "$a" in
      --owner=*) owner="${a#--owner=}" ;;
      --timeout=*) timeout_s="${a#--timeout=}" ;;
      --) break ;;
      *) die "usage: store.sh box-run [--owner=<nn-name>] [--timeout=<s>] -- <command ...>" 2 ;;
    esac
  done
  [ $# -gt 0 ] || die "usage: store.sh box-run [--owner=<nn-name>] [--timeout=<s>] -- <command ...>" 2
  [ -n "$owner" ] || owner="$(basename "$(git rev-parse --show-toplevel 2>/dev/null || echo scratch)")"
  [[ "$owner" =~ ^[A-Za-z0-9._-]+$ ]] || die "box-run: owner '$owner' has characters a folder name here does not take"
  [[ "$timeout_s" =~ ^[0-9]+$ ]] && [ "$timeout_s" -le 21600 ] || die "box-run: --timeout is seconds, at most 21600 (nothing is left running on the box)"
  need_box
  local avail size load cores n
  read -r avail size load cores n <<<"$(box_facts)"
  if lt "$TW_BOX_MAX_LOAD" "$load"; then die "REFUSED: the box is busy (load $load, limit $TW_BOX_MAX_LOAD). Its other work comes first; try later, or do the conversion on the Mac."; fi
  if lt "$(gib "$avail")" "$TW_BOX_FLOOR_GB"; then die "REFUSED: the box has $(gib "$avail") GiB writable, under its floor of $TW_BOX_FLOOR_GB."; fi
  local cmd="" q
  for a in "$@"; do printf -v q '%q' "$a"; cmd="$cmd $q"; done
  local first=$(( cores - TW_BOX_THREADS )); [ "$first" -ge 0 ] || first=0
  # lowest CPU and disk priority, four cores, no GPU, a time limit, and nothing left behind
  box "mkdir -p \"\$HOME/$TW_STORE_DIR/work/$owner\" && cd \"\$HOME/$TW_STORE_DIR/work/$owner\" && env CUDA_VISIBLE_DEVICES= NVIDIA_VISIBLE_DEVICES=void OMP_NUM_THREADS=$TW_BOX_THREADS MKL_NUM_THREADS=$TW_BOX_THREADS OPENBLAS_NUM_THREADS=$TW_BOX_THREADS NUMEXPR_NUM_THREADS=$TW_BOX_THREADS RAYON_NUM_THREADS=$TW_BOX_THREADS UV_THREADPOOL_SIZE=$TW_BOX_THREADS timeout --kill-after=10 $timeout_s nice -n 19 ionice -c3 taskset -c $first-$(( cores - 1 )) $cmd"
}

# ------------------------------------------------------------------ init

cmd_init() {
  need_box
  box "STORE=\"\$HOME/$TW_STORE_DIR\" MAXGB=$TW_STORE_MAX_GB FLOOR=$TW_BOX_FLOOR_GB bash -s" <<'EOF'
set -euo pipefail
mkdir -p "$STORE"/{bundles,evidence,work,assets,builds,showreel,recordings}
cd "$STORE"
[ -f MANIFEST.tsv ] || printf 'path\tsize\tsha256\tdate\towner\n' > MANIFEST.tsv
if [ ! -f README.md ]; then cat > README.md <<README
# tidewater-store

The store for the BodyArcade Tidewater game build. It is the ONLY place on this machine that the
game's agents may write. They run on Lekan's MacBook; nothing runs from here, and the finished game
does not need this folder.

Everything arrives through \`tools/arcade/store.sh\` in the game repository (branch \`game/main\`),
which copies over SSH, verifies each file by SHA-256 at both ends and records it in \`MANIFEST.tsv\`
(path, size, sha256, date, owner).

| Folder | Holds |
|---|---|
| bundles/ | git bundles of every game branch (the history; the Mac keeps only the latest of each) |
| evidence/<nn-name>/ | clips and run videos beyond a record folder's 25 MB |
| work/<nn-name>/ | scratch for CPU-only asset conversion (\`store.sh box-run\`) |
| assets/<nn-name>/ | masters and candidates that are not shipped |
| builds/ | archives of public builds |
| showreel/ | showreel masters |
| recordings/ | Lekan's test-pass recordings, once processed |

Limits: ${MAXGB} GiB at most, and never so much that this machine has less than ${FLOOR} GiB writable.
No GPU, no services, no sudo, nothing left running. Created by prompt 00 Keel.
README
fi
ls -1
EOF
}

case "${1:-}" in
  status) shift; cmd_status "$@" ;;
  preflight) shift; cmd_preflight "$@" ;;
  push) shift; cmd_push "$@" ;;
  pull) shift; cmd_pull "$@" ;;
  ls) shift; cmd_ls "$@" ;;
  verify) shift; cmd_verify "$@" ;;
  rm) shift; cmd_rm "$@" ;;
  box-run) shift; cmd_box_run "$@" ;;
  init) shift; cmd_init "$@" ;;
  *) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; exit 2 ;;
esac
