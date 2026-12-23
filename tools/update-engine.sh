#!/bin/sh
# Refresh the vendored rules engine from the web character creator, then rebuild the compendium item map.
#   sh tools/update-engine.sh <path to runequest-glorantha-character-creator> <path to runequestcompendiumfoundry/packs/_source>
# Needs: TypeScript (tsc), Node and Python 3.
set -e
CREATOR="$1"; SOURCE="$2"; HERE="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
mkdir -p "$TMP/src/engine" "$TMP/src/data"
cp "$CREATOR"/src/engine/calc.ts "$CREATOR"/src/engine/rules.ts "$CREATOR"/src/engine/types.ts "$CREATOR"/src/engine/validate.ts "$CREATOR"/src/engine/breakdown.ts "$TMP/src/engine/"
for f in "$CREATOR"/src/data/*.ts; do case "$f" in *.test.ts) ;; *) cp "$f" "$TMP/src/data/";; esac; done
tsc --target es2022 --module esnext --moduleResolution bundler --noCheck --skipLibCheck --outDir "$TMP/out" --rootDir "$TMP/src" "$TMP"/src/engine/*.ts "$TMP"/src/data/*.ts
python3 "$HERE/tools/fix_imports.py" "$TMP/out"
rm -rf "$HERE/scripts/vendor/rqgcc"
cp -r "$TMP/out" "$HERE/scripts/vendor/rqgcc"
cp "$CREATOR/LICENSE" "$HERE/scripts/vendor/rqgcc/LICENSE"
node "$HERE/tools/dump_creator.mjs" > "$TMP/creator.json"
python3 "$HERE/tools/build_map.py" "$TMP/creator.json" "$SOURCE" "$HERE/scripts/data/compendium-map.js"
rm -rf "$TMP"
