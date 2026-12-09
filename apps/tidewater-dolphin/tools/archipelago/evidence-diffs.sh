#!/usr/bin/env bash
# Evidence for the derived copies: what each archipelago module changes against the vendored file it
# was derived from (the app keeps the same record for DolphinApp against App.js under eval/evidence).
# Run from apps/tidewater-dolphin: tools/archipelago/evidence-diffs.sh
set -u
V=vendor/tidewater/src/world
A=src/archipelago
E=eval/evidence
d() { diff -u "$1" "$2" > "$E/$3"; echo "$3: $(grep -c '^[-+][^-+]' "$E/$3") changed lines"; }
d $V/TerrainData.js              $A/ArchipelagoTerrainData.js  ArchipelagoTerrainData-vs-TerrainData.diff
d $V/vegetation/Scatter.js       $A/ArchipelagoScatter.js      ArchipelagoScatter-vs-Scatter.diff
d $V/Vegetation.js               $A/ArchipelagoVegetation.js   ArchipelagoVegetation-vs-Vegetation.diff
d $V/terrain/IslandShape.js      $A/MoanaraShape.js            MoanaraShape-vs-IslandShape.diff
# ArchipelagoRocks holds one method, Rocks._place: compare it with that method alone
awk '/^\t_place\( rand \) \{/{p=1} p{print} /^\t\/\/ -+ material/{exit}' $V/Rocks.js | sed '$d' > /tmp/rocks-place-vendor.js
awk '/^\t_place\( rand \) \{/{p=1} p{print}' $A/ArchipelagoRocks.js | sed '$d' > /tmp/rocks-place-moanara.js
diff -u /tmp/rocks-place-vendor.js /tmp/rocks-place-moanara.js | sed "1s#.*#--- $V/Rocks.js (Rocks._place)#; 2s#.*#+++ $A/ArchipelagoRocks.js (_place)#" > $E/ArchipelagoRocks-place-vs-Rocks-place.diff
echo "ArchipelagoRocks-place-vs-Rocks-place.diff: $(grep -c '^[-+][^-+]' $E/ArchipelagoRocks-place-vs-Rocks-place.diff) changed lines"
# the vendored tree itself is untouched
git diff --quiet 4679ca5 -- vendor/ && echo "vendor/: no change since 4679ca5" || echo "vendor/: CHANGED"
