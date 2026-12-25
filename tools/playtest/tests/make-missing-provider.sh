#!/usr/bin/env bash
# make-missing-provider.sh — a disposable copy of a game tree with ONE owner's module file left out (09 Playtest
# Lab, 2026-12-25; P08). The arcade layer finds its modules by their file names at build time, so a module file that
# is not there is a provider that is never installed. Nothing is removed anywhere: the copy is made file by file and
# the one file is simply not copied. The tree copied from is read and never written.
#
#   tools/playtest/tests/make-missing-provider.sh <game tree> <new folder> [<module path under apps/tidewater-dolphin>]
#       default module: src/arcade/audio/module.ts (06 Sound)
# Then: <harness>/tools/playtest/box.sh scenario providers-missing --from=<new folder> --name=<a new name>
set -euo pipefail
TREE="${1:?usage: make-missing-provider.sh <game tree> <new folder> [<module path>]}"; DEST="${2:?a new folder}"
MOD="${3:-src/arcade/audio/module.ts}"
TREE="$(cd "$TREE" && pwd)"
[ -f "$TREE/apps/tidewater-dolphin/$MOD" ] || { echo "make-missing-provider: $TREE has no apps/tidewater-dolphin/$MOD" >&2; exit 2; }
[ ! -e "$DEST" ] || { echo "make-missing-provider: $DEST exists: a fixture is made in a new folder" >&2; exit 2; }
mkdir -p "$DEST"; DEST="$(cd "$DEST" && pwd)"
SKIP="apps/tidewater-dolphin/$MOD"
# the files a runner would read: a git checkout's tracked and new files, or every file of a plain folder
if git -C "$TREE" rev-parse --is-inside-work-tree > /dev/null 2>&1; then LIST() { git -C "$TREE" ls-files -z --cached --others --exclude-standard; }
else LIST() { ( cd "$TREE" && find . -type f -not -path './node_modules/*' -not -path './.git/*' -not -path './.local/*' -not -path '*/node_modules/*' -not -path '*/dist/*' -not -path '*/.vite/*' -print0 | sed -z 's|^\./||' ); }; fi
n=0
# (cp -c: a clone on the Mac's disk, which costs no space; an ordinary copy where clones are not to be had)
CP() { cp -c "$1" "$2" 2> /dev/null || cp "$1" "$2"; }
while IFS= read -r -d '' f; do
  [ "$f" = "$SKIP" ] && continue
  [ -f "$TREE/$f" ] || continue
  mkdir -p "$DEST/$(dirname "$f")"; CP "$TREE/$f" "$DEST/$f"; n=$(( n + 1 ))
done < <(LIST)
for l in node_modules apps/tidewater-dolphin/node_modules; do [ -e "$TREE/$l" ] && ln -s "$(cd "$TREE/$l" && pwd -P)" "$DEST/$l"; done
printf 'a disposable fixture for the providers gate (09 Playtest Lab)\ncopied from: %s%s\nleft out: %s\nfiles copied: %s\nmade: %s\n' "$TREE" "$(git -C "$TREE" rev-parse --short HEAD 2> /dev/null | sed 's/^/ at /')" "$SKIP" "$n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$DEST/.fixture.txt"
cat "$DEST/.fixture.txt"
