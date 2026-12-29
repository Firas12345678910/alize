#!/bin/sh
# usage : G=chop,mine sh dev/main-go.sh [measure]
TMPDIR=${TMPDIR:-/tmp}
cp src/hand.js "$TMPDIR"/main-check.mjs && node --check "$TMPDIR"/main-check.mjs || exit 1
[ -n "$G" ] && node tools/run.mjs dev/main.html dev/main-sheets.mjs 2>&1 | tail -40 | cut -c1-400
[ -n "$1" ] && node tools/run.mjs dev/main.html dev/main-measure.mjs 2>&1 | tail -40 | cut -c1-400
[ -n "$R" ] && node tools/run.mjs dev/main.html dev/main-rolls.mjs 2>&1 | tail -40 | cut -c1-600
true
